-- Financial sources remain private. One source row can cover several units.
create table if not exists public.external_control_quotes (
  edition_id uuid not null references public.editions(id),
  source_sha256 text not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  source_name text not null, sheet text not null, source_row integer not null check(source_row>0),
  source_code text not null, lot_numbers integer[] not null check(cardinality(lot_numbers)>0),
  space_ids uuid[] not null check(cardinality(space_ids)=cardinality(lot_numbers)),
  area_m2 numeric not null check(area_m2>0), closed_m2 numeric check(closed_m2>0),
  rate_cents bigint check(rate_cents>=0), quoted_cents bigint not null check(quoted_cents>=0),
  formula text, recorded_at timestamptz not null default now(),
  primary key(edition_id,source_sha256,sheet,source_row)
);
create table if not exists public.external_measurements (
  edition_id uuid not null, space_id uuid not null, revision integer not null check(revision>0),
  axis text not null check(axis in ('frontage','side','area')), part integer not null default 1 check(part>0),
  value numeric check(value>0), status text not null check(status in ('confirmed','conflicting','pending','block_reference')),
  source text not null check(length(trim(source))>0), locator text not null, evidence text not null,
  verified_by uuid not null, verified_at timestamptz not null default now(),
  primary key(edition_id,space_id,axis,part,revision),
  foreign key(edition_id,space_id) references public.commercial_external_space_links(edition_id,space_id),
  check(status <> 'confirmed' or (value is not null and length(trim(evidence))>0))
);
-- Explicit alternatives to a policy, never inferred from a worksheet or an earlier sale.
create table if not exists public.commercial_price_options (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null, space_id uuid not null, policy_version integer not null,
  label text not null check(length(trim(label))>0), source text not null check(length(trim(source))>0),
  evidence text not null check(length(trim(evidence))>0), valid_from date, valid_until date,
  fixed_cents bigint check(fixed_cents>0), rate_cents bigint check(rate_cents>0),
  approved_by uuid, approved_at timestamptz, retired_at timestamptz,
  check(num_nonnulls(fixed_cents,rate_cents)=1), check(valid_until>=valid_from),
  foreign key(edition_id,policy_version) references public.commercial_pricing_policies,
  foreign key(edition_id,space_id) references public.commercial_external_space_links(edition_id,space_id)
);
create index if not exists commercial_options_unit on public.commercial_price_options(edition_id,space_id,policy_version);
alter table public.external_control_quotes enable row level security;
alter table public.external_measurements enable row level security;
alter table public.commercial_price_options enable row level security;
revoke all on public.external_control_quotes,public.external_measurements,public.commercial_price_options from public,anon,authenticated;
--> statement-breakpoint
create or replace function public.external_price_choices(ed uuid, unit_id uuid, policy integer, m2 numeric)
returns jsonb language sql stable set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',o.id,'label',o.label,'source',o.source,'evidence',o.evidence,
    'validFrom',o.valid_from,'validUntil',o.valid_until,'rateCents',o.rate_cents,
    'amountCents',coalesce(o.fixed_cents,round(o.rate_cents*m2)::bigint)
  ) order by o.label,o.id),'[]'::jsonb)
  from public.commercial_price_options o join public.editions e on e.id=o.edition_id
  where o.edition_id=ed and o.space_id=unit_id and o.policy_version=policy
    and o.approved_by is not null and o.approved_at<=statement_timestamp() and o.retired_at is null
    and o.valid_from<=(statement_timestamp() at time zone e.timezone)::date
    and (o.valid_until is null or o.valid_until>=(statement_timestamp() at time zone e.timezone)::date)
$$;
revoke all on function public.external_price_choices(uuid,uuid,integer,numeric) from public,anon,authenticated;
--> statement-breakpoint
create or replace function public.get_reconciled_lots(p_edition_id uuid,p_segment text default null,p_map boolean default true)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  inventory jsonb := case when p_map then public.get_map_lots(p_edition_id,p_segment)
    else public.get_commercial_lots(p_edition_id,p_segment) end;
  financial boolean := public.has_role(auth.uid(),'admin') and public.can_read('financeiro');
begin
  return (
    with controls as (
      select n,sid,case when count(*)=1 then (jsonb_agg(jsonb_build_object(
        'row',q.source_row,'codes',q.lot_numbers,'area',q.area_m2,'rateCents',q.rate_cents,
        'quotedCents',q.quoted_cents,'source',q.source_name,'sheet',q.sheet,'sha256',q.source_sha256,
        'formula',q.formula)))->0 else '{"conflict":true}'::jsonb end as data
      from public.external_control_quotes q cross join lateral unnest(q.lot_numbers,q.space_ids) k(n,sid)
      where financial and q.edition_id=p_edition_id group by n,sid
    ), measures as (
      select space_id,jsonb_agg(jsonb_build_object('axis',axis,'value',value,'status',status,'part',part,
        'source',source,'locator',locator,'evidence',evidence,'revision',revision,'verifiedAt',verified_at)
        order by axis,part) as data
      from (select distinct on (space_id,axis,part) * from public.external_measurements
        where edition_id=p_edition_id order by space_id,axis,part,revision desc) latest group by space_id
    )
    select coalesce(jsonb_agg(case when g.geometry_id is null then a.lot else
      a.lot || jsonb_build_object('physical',jsonb_build_object('number',g.lot_number,
        'plan',g.evidence->>'document','sha256',g.source_sha256,'page',g.evidence->'page',
        'areaEvidence',g.evidence->>'area_basis','street',g.evidence->>'frontage','measurements',m.data))
      || case when financial and a.lot ? 'grossCents' then jsonb_build_object(
        'control',c.data,'regularCents',r.regular_cents,'cornerCents',r.corner_cents,
        'cornerReviewed',exists(select from public.commercial_corner_reviews cr
          where cr.edition_id=g.edition_id and cr.lot_number=g.lot_number),
        'priceOptions',public.external_price_choices(p_edition_id,l.space_id,(a.lot->>'policyVersion')::integer,(a.lot->>'areaM2')::numeric)
      ) else '{}'::jsonb end end order by a.pos),'[]'::jsonb)
    from jsonb_array_elements(inventory) with ordinality a(lot,pos)
    left join public.commercial_external_space_links l on l.edition_id=p_edition_id and l.space_id=(a.lot->>'id')::uuid
    left join public.commercial_external_geometry g on g.edition_id=l.edition_id and g.lot_number=l.lot_number
      and g.geometry_id=a.lot->>'geometryId'
    left join measures m on m.space_id=l.space_id
    left join controls c on c.n=l.lot_number and c.sid=l.space_id
    left join lateral (select min(regular_cents) regular_cents,min(corner_cents) corner_cents
      from public.commercial_pricing_rules where edition_id=l.edition_id and policy_version=(a.lot->>'policyVersion')::integer
        and l.lot_number <@ lot_range having count(*)=1) r on financial
  );
end $$;
revoke all on function public.get_reconciled_lots(uuid,text,boolean) from public,anon;
grant execute on function public.get_reconciled_lots(uuid,text,boolean) to authenticated;
--> statement-breakpoint
create or replace function public.get_reconciled_sale(p_edition_id uuid,p_deal_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb:=public.get_commercial_sale(p_edition_id,p_deal_id);
begin
  if result is null or not public.can_read('financeiro') or not (result ? 'spaceCents') then return result; end if;
  return result || coalesce((
    select jsonb_build_object(
      'priceChoices',case when s.origin='guided' then (
        select jsonb_agg(jsonb_build_object('code',x->>'code','choice',x->'choice','agreedCents',x->'agreedCents'))
        from jsonb_array_elements(s.quote->'lots') x where x ? 'choice') end,
      'discount',case when t.discount_modality is not null and nullif(trim(t.discount_evidence),'') is not null
        and public.can_read('contratos') then jsonb_build_object(
          'modality',t.discount_modality,'evidence',t.discount_evidence,'basisPoints',t.discount_basis_points,
          'condition',t.discount_application_condition,'version',t.version,
          'application',case when s.quote->'discountApplication'->>'evidence'=t.discount_evidence
            and s.quote->'discountApplication'->>'modality'=t.discount_modality then s.quote->'discountApplication' end)
        end)
    from public.commercial_sale_records_v s left join public.commercial_contract_terms t
      on t.edition_id=s.edition_id and t.contract_id=s.contract_id
    where s.id=p_deal_id and s.edition_id=p_edition_id
  ),'{}'::jsonb);
end $$;
revoke all on function public.get_reconciled_sale(uuid,uuid) from public,anon;
grant execute on function public.get_reconciled_sale(uuid,uuid) to authenticated;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.preview_guided_sale(p_edition_id uuid, p_space_ids uuid[], p_agreed_overrides jsonb DEFAULT '{}'::jsonb, p_payment jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  lot record;
  choices jsonb;
  choice jsonb;
  choice_id text;
  reviewed boolean;
  application jsonb;
  benefit_base bigint;
  bps integer;
  item jsonb;
  lots jsonb := '[]'::jsonb;
  overrides jsonb := coalesce(p_agreed_overrides, '{}'::jsonb);
  segment text;
  version integer;
  area numeric := 0;
  gross bigint := 0;
  amount bigint;
  total bigint := 0;
  reason text;
  payment jsonb;
  result jsonb;
begin
  perform public.require_guided_sales_admin();
  if not exists (select from public.editions where id = p_edition_id and is_active and not is_historical) then
    raise exception 'Selecione a edição ativa para comercializar os lotes.' using errcode = '22023';
  end if;
  if array_ndims(p_space_ids) is distinct from 1 or cardinality(p_space_ids) not between 1 and 500
    or cardinality(p_space_ids) <> (select count(distinct id) from unnest(p_space_ids) as ids(id))
  then raise exception 'Selecione entre 1 e 500 lotes distintos.' using errcode = '22023'; end if;
  if jsonb_typeof(overrides) <> 'object' or exists (
    select from jsonb_object_keys(overrides) k
    where not exists (select from unnest(p_space_ids) as ids(id) where id::text = k)
  ) then raise exception 'Os valores acordados devem corresponder aos lotes selecionados.' using errcode = '22023'; end if;

  for lot in
    select * from public.commercial_lot_facts_v
    where edition_id = p_edition_id and space_id = any(p_space_ids)
    order by space_id
  loop
    if lot.commercial_status <> 'disponivel' then
      raise exception 'O lote % não está mais disponível.', lot.lot_code using errcode = '23505';
    end if;
    if lot.area_pending or lot.area_m2 is null or lot.corner_state = 'pending'
      or lot.pricing_state in ('area_pending', 'corner_pending') then
      raise exception 'O lote % ainda precisa de revisão de área ou de esquina.', lot.lot_code
        using errcode = '22023';
    end if;
    if lot.pricing_state <> 'priced'
      and not (lot.pricing_state = 'no_tariff' and lot.segment_key = 'automobile')
    then raise exception 'A política comercial ainda não permite a venda do lote %.', lot.lot_code
      using errcode = '22023'; end if;
    if segment is null then
      segment := lot.segment_key;
      version := lot.policy_version;
    end if;
    if segment is distinct from lot.segment_key or version is distinct from lot.policy_version then
      raise exception 'Selecione os lotes do mesmo pavilhão ou segmento externo.' using errcode = '22023';
    end if;

    item := overrides->(lot.space_id::text);
    reason := null;
    choice := null;
    choice_id := item->>'choiceId';
    if lot.segment_key in ('external','automobile') then
      choices := public.external_price_choices(p_edition_id,lot.space_id,version,lot.area_m2);
      reviewed := lot.corner_state is distinct from 'corner' or exists (
        select from public.commercial_corner_reviews r join public.commercial_external_space_links l
          using(edition_id,lot_number) where l.space_id=lot.space_id and r.edition_id=p_edition_id);
      if choice_id is not null and choice_id <> 'policy' then
        select x into choice from jsonb_array_elements(choices) x where x->>'id'=choice_id;
        if choice is null then raise exception 'Versão indisponível. Revise a cotação.' using errcode='40001'; end if;
      elsif reviewed and lot.gross_cents is not null then
        if jsonb_array_length(choices)>0 and choice_id is null then
          raise exception 'Escolha a versão para a unidade %.',lot.lot_code using errcode='22023';
        end if;
        choice := jsonb_build_object('id','policy','label','Política '||version,
          'source',lot.policy_source,'amountCents',lot.gross_cents,'rateCents',lot.tariff_cents);
      elsif choice_id is not null or item is null or jsonb_array_length(choices)>0 then
        raise exception 'É necessária uma base comprovada para a unidade %.',lot.lot_code using errcode='22023';
      end if;
      if choice is not null and item is not null and not (item ? 'amountCents') then
        if choice_id is null then raise exception 'Escolha a versão autorizada.'; end if;
        item := null;
      end if;
    elsif choice_id is not null then
      raise exception 'Opção inválida para o segmento.';
    end if;
    if item is not null then
      reason := nullif(btrim(item->>'reason'), '');
      if jsonb_typeof(item) <> 'object' or jsonb_typeof(item->'amountCents') is distinct from 'number'
        or coalesce(item->>'amountCents', '') !~ '^[1-9][0-9]{0,11}$'
        or reason is null or length(reason) > 500
      then raise exception 'Informe um valor acordado e a justificativa para o lote %.', lot.lot_code
        using errcode = '22023'; end if;
      amount := (item->>'amountCents')::bigint;
    else
      amount := coalesce((choice->>'amountCents')::bigint,lot.gross_cents);
    end if;
    if amount is null or amount <= 0 then
      raise exception 'Informe o valor acordado e a justificativa para o lote %.', lot.lot_code
        using errcode = '22023';
    end if;
    area := area + lot.area_m2;
    gross := gross + lot.gross_cents;
    total := total + amount;
    lots := lots || jsonb_build_array(jsonb_build_object(
      'id', lot.space_id, 'code', lot.lot_code, 'areaM2', lot.area_m2,
      'tariffCents', lot.tariff_cents, 'tableCents', lot.gross_cents, 'grossCents', lot.gross_cents,
      'pricingBasis', lot.pricing_basis, 'priceSource', lot.price_source,
      'agreedCents', amount,
      'priceReason', reason, 'planRevisionId', lot.plan_revision_id, 'pricingState', lot.pricing_state,
      'cornerState', lot.corner_state
    ) || case when lot.segment_key in ('external','automobile') then jsonb_build_object('choice',
      coalesce(choice,jsonb_build_object('id','agreement','label','Acordo documentado','source',reason,'amountCents',amount)))
      else '{}'::jsonb end);
  end loop;
  if jsonb_array_length(lots) <> cardinality(p_space_ids) then
    raise exception 'Há um lote sem vínculo comercial nesta edição.' using errcode = '22023';
  end if;

  payment := public.guided_sale_payment(p_edition_id, version, segment, total, p_payment);
  result := jsonb_build_object(
    'editionId', p_edition_id, 'segmentKey', segment, 'lots', lots,
    'areaM2', area, 'grossCents', gross, 'totalCents', total
  ) || payment;
  -- Declared application is a receipt for a net price, never a second deduction.
  if nullif(payment->'payment'->>'discountModality','') is not null and segment in ('external','automobile') then
    select basis_points into strict bps from public.commercial_discount_rules
      where edition_id=p_edition_id and policy_version=version and modality=payment->'payment'->>'discountModality';
    application:=jsonb_build_object('modality',payment->'payment'->>'discountModality',
      'evidence',payment->'payment'->>'discountEvidence','basisPoints',bps,'state',
      case when payment->'payment'->>'discountModality'='installments_on_time' then 'conditional' else 'agreed' end);
    if p_payment ? 'appliedBaseCents' then
      if coalesce(p_payment->>'appliedBaseCents','') !~ '^[1-9][0-9]{0,14}$'
        or nullif(trim(p_payment->>'applicationEvidence'),'') is null
        or length(p_payment->>'applicationEvidence')>1000 then raise exception 'Comprove a aplicação sobre os espaços.'; end if;
      benefit_base:=(p_payment->>'appliedBaseCents')::bigint;
      if benefit_base-round(benefit_base::numeric*bps/10000)<>total then
        raise exception 'A base deve reconciliar com o valor líquido dos espaços, sem taxas.'; end if;
      application:=application||jsonb_build_object('state','applied','baseCents',benefit_base,
        'amountCents',benefit_base-total,'proof',trim(p_payment->>'applicationEvidence'));
    end if;
    result:=result||jsonb_build_object('discountApplication',application);
  elsif p_payment ? 'appliedBaseCents' then
    raise exception 'Informe uma única condição documentada.';
  end if;
  return result || jsonb_build_object(
    'quoteFingerprint', encode(extensions.digest(result::text, 'sha256'), 'hex')
  );
end $function$;
revoke all on function public.preview_guided_sale(uuid,uuid[],jsonb,jsonb) from public,anon;
grant execute on function public.preview_guided_sale(uuid,uuid[],jsonb,jsonb) to authenticated;
