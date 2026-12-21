-- Regularização da Área Externa 2027, encargos no pagamento e retirada comercial do P8-08.
-- Estrutura e funções valem para qualquer ambiente. Os registros da edição 2027 ficam no bloco final,
-- idempotente, com conferência linha a linha contra o controle já registrado e trilha de auditoria.

-- Unidade retirada da comercialização: permanece no histórico, sai do estoque e não aceita vínculos.
create table if not exists public.commercial_space_retirements (
  edition_id uuid not null,
  space_id uuid not null,
  code text not null,
  reason text not null check (length(btrim(reason)) > 0),
  evidence text not null check (length(btrim(evidence)) > 0),
  plan_revision_id uuid,
  retired_at timestamptz not null default now(),
  recorded_by name not null default session_user,
  primary key (space_id),
  foreign key (space_id, edition_id) references public.spaces(id, edition_id),
  foreign key (plan_revision_id, edition_id) references public.pavilion_plan_revisions(id, edition_id)
);
create index if not exists commercial_space_retirements_edition on public.commercial_space_retirements(edition_id);
create index if not exists commercial_space_retirements_revision on public.commercial_space_retirements(plan_revision_id, edition_id);
alter table public.commercial_space_retirements enable row level security;
revoke all on public.commercial_space_retirements from public, anon, authenticated;
grant select on public.commercial_space_retirements to authenticated;
grant all on public.commercial_space_retirements to service_role;
drop policy if exists "read retirements" on public.commercial_space_retirements;
create policy "read retirements" on public.commercial_space_retirements
  for select to authenticated using ((select public.can_read('mapa')));

-- Origem de cada preço oficial por espaço importado do controle (uma linha por unidade e política).
create table if not exists public.commercial_fixed_price_imports (
  edition_id uuid not null,
  policy_version integer not null,
  space_id uuid not null,
  code text not null,
  lot_number integer not null,
  sheet text not null,
  source_row integer not null check (source_row > 0),
  import_reference text not null check (length(btrim(import_reference)) > 0),
  control_name text not null,
  control_sha256 text not null check (control_sha256 ~ '^[0-9a-f]{64}$'),
  area_m2 numeric not null check (area_m2 > 0),
  amount_cents bigint not null check (amount_cents > 0),
  recorded_at timestamptz not null default now(),
  recorded_by name not null default session_user,
  primary key (edition_id, policy_version, space_id),
  foreign key (edition_id, policy_version, space_id) references public.commercial_fixed_prices(edition_id, policy_version, space_id)
);
alter table public.commercial_fixed_price_imports enable row level security;
revoke all on public.commercial_fixed_price_imports from public, anon, authenticated, service_role;
--> statement-breakpoint
create or replace function public.commercial_fee_label(fee text)
returns text language sql immutable set search_path = pg_catalog as $$
  select case fee
    when 'internal_cleaning' then 'Administração e limpeza interna'
    when 'external_cleaning' then 'Administração e limpeza externa'
    when 'external_ppci' then 'PPCI externo'
    when 'provisional_license' then 'Alvará provisório'
    else fee end
$$;
revoke all on function public.commercial_fee_label(text) from public, anon, authenticated;

-- Soma dos encargos da última condição registrada no contrato.
create or replace function public.contract_fee_total(p_contract_id uuid)
returns bigint language sql stable set search_path = pg_catalog, public as $$
  select coalesce((
    select sum((f->>'amount_cents')::bigint)
    from public.commercial_contract_terms t cross join lateral jsonb_array_elements(t.fees) f
    where t.contract_id = p_contract_id and t.version = (
      select max(version) from public.commercial_contract_terms where contract_id = p_contract_id)
  ), 0)::bigint
$$;
revoke all on function public.contract_fee_total(uuid) from public, anon, authenticated;
--> statement-breakpoint
-- Preço oficial por espaço confirmado: a classificação de esquina só escolheria a tarifa por m²,
-- portanto não bloqueia. Área em conflito, alcance pendente e ausência de valor continuam bloqueando.
create or replace function public.commercial_sale_block(ed uuid,sid uuid,classification text,state text,gross bigint)
returns text language sql stable set search_path=pg_catalog,public as $$
  select case
    when state is distinct from 'priced' or gross is null or gross<=0 then coalesce(state,'no_tariff')
    when exists(select from public.commercial_fixed_prices f
      where f.edition_id=ed and f.space_id=sid and f.amount_cents=gross and f.policy_version=(
        select max(version) from public.commercial_pricing_policies where edition_id=ed)) then null
    when classification='corner' and exists(select from public.commercial_price_gates_v
      where edition_id=ed and space_id=sid and charge_issue) then 'charge_pending'
    when classification='corner' and not exists(select from public.commercial_corner_reviews r
      join public.commercial_external_space_links l using(edition_id,lot_number)
      where l.edition_id=ed and l.space_id=sid) then 'review_pending'
  end
$$;
--> statement-breakpoint
create or replace view public.space_status_v with (security_invoker = true) as
 select s.id, s.edition_id, s.code, s.sector, s.area_m2, s.list_price_cents, s.blocked, s.floor_plan_id,
    s.pos_x, s.pos_y, s.pos_w, s.pos_h, s.notes, s.is_demo, s.created_at,
    a.commercial_status, a.active_deal_id
   from public.spaces s
     cross join lateral public.get_space_availability(s.id) a(commercial_status, active_deal_id)
  where not exists (select from public.commercial_space_retirements r where r.space_id = s.id);
--> statement-breakpoint
create or replace function public.guard_retired_space()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if exists (select from public.commercial_space_retirements r where r.space_id = new.space_id) then
    raise exception 'A unidade % foi retirada da comercialização e não aceita novos vínculos.',
      (select code from public.spaces where id = new.space_id) using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.guard_retired_space() from public, anon, authenticated;
drop trigger if exists guard_retired_space on public.deal_spaces;
create trigger guard_retired_space before insert or update of space_id on public.deal_spaces
  for each row execute function public.guard_retired_space();
drop trigger if exists guard_retired_space on public.contract_spaces;
create trigger guard_retired_space before insert or update of space_id on public.contract_spaces
  for each row execute function public.guard_retired_space();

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
  fixed boolean;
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
  if exists (select from public.commercial_space_retirements r where r.space_id = any(p_space_ids)) then
    raise exception 'A unidade % foi retirada da comercialização e não aceita novas vendas.',
      (select string_agg(s.code, ', ' order by s.code) from public.commercial_space_retirements r
        join public.spaces s on s.id = r.space_id where r.space_id = any(p_space_ids))
      using errcode = '22023';
  end if;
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
    -- Um preço oficial por espaço dispensa a revisão que só serviria para escolher a tarifa por m².
    fixed := lot.pricing_basis = 'fixed' and lot.pricing_state = 'priced' and coalesce(lot.gross_cents, 0) > 0;
    if lot.area_pending or lot.area_m2 is null or (not fixed and (lot.corner_state = 'pending'
      or lot.pricing_state in ('area_pending', 'corner_pending'))) then
      raise exception 'O lote % ainda precisa de revisão de área ou de esquina.', lot.lot_code
        using errcode = '22023';
    end if;
    if public.commercial_sale_block(p_edition_id,lot.space_id,lot.corner_state,lot.pricing_state,lot.gross_cents) is not null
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
      reviewed := fixed or lot.corner_state is distinct from 'corner' or exists (
        select from public.commercial_corner_reviews r join public.commercial_external_space_links l
          using(edition_id,lot_number) where l.space_id=lot.space_id and r.edition_id=p_edition_id);
      if choice_id is not null and choice_id <> 'policy' then
        select x into choice from jsonb_array_elements(choices) x where x->>'id'=choice_id;
        if choice is null then raise exception 'Versão indisponível. Revise a cotação.' using errcode='40001'; end if;
      elsif reviewed and lot.gross_cents is not null then
        if jsonb_array_length(choices)>0 and choice_id is null then
          raise exception 'Escolha a versão para a unidade %.',lot.lot_code using errcode='22023';
        end if;
        choice := jsonb_build_object('id','policy',
          'label',case when fixed then 'Preço oficial do espaço' else 'Política '||version end,
          'source',case when fixed then coalesce(lot.price_source->>'name',lot.policy_source) else lot.policy_source end,
          'amountCents',lot.gross_cents,'rateCents',lot.tariff_cents);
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
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.guided_sale_payment(p_edition_id uuid, p_policy_version integer, p_segment text, p_total bigint, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  policy public.commercial_pricing_policies;
  local_today date;
  first_due date;
  last_due date;
  method text;
  mode text;
  installments integer;
  installment_interval integer;
  note text;
  discount text;
  discount_evidence text;
  fee_evidence text;
  fee_keys text[];
  fee_scope text := case when p_segment in ('external', 'automobile') then 'external' else 'internal' end;
  schedule jsonb;
  fees jsonb := '[]'::jsonb;
  fees_total bigint := 0;
  grand_total bigint;
begin
  select * into policy from public.commercial_pricing_policies
    where edition_id = p_edition_id and version = p_policy_version;
  if not found then
    raise exception 'A edição não possui uma política comercial publicada.' using errcode = '22023';
  end if;
  select (statement_timestamp() at time zone timezone)::date into strict local_today
    from public.editions where id = p_edition_id;
  if p_input is not null then
    if jsonb_typeof(p_input) <> 'object'
      or jsonb_typeof(p_input->'installmentCount') is distinct from 'number'
      or (p_input->>'installmentCount') !~ '^[0-9]{1,2}$'
      or coalesce(p_input->>'intervalMonths', '1') <> '1'
      or coalesce(p_input->>'firstDueOn', '') !~ '^\d{4}-\d{2}-\d{2}$'
    then raise exception 'Informe uma forma de pagamento e um vencimento válidos.' using errcode = '22023'; end if;

    method := p_input->>'method';
    mode := p_input->>'mode';
    installments := (p_input->>'installmentCount')::integer;
    installment_interval := 1;
    first_due := (p_input->>'firstDueOn')::date;
    note := nullif(btrim(p_input->>'note'), '');
    discount := nullif(btrim(p_input->>'discountModality'), '');
    discount_evidence := nullif(btrim(p_input->>'discountEvidence'), '');
    fee_evidence := nullif(btrim(p_input->>'feeEvidence'), '');
    if method is null or method not in ('pix','boleto','cartao','transferencia','dinheiro','outro')
      or mode is null or mode not in ('a_vista','parcelado')
      or installments < 1 or installments > policy.installment_limit
      or (mode = 'a_vista' and installments <> 1)
      or (mode = 'parcelado' and installments < 2)
      or (method = 'outro' and note is null)
      or length(note) > 1000
    then raise exception 'Revise a forma e a quantidade de parcelas.' using errcode = '22023'; end if;

    last_due := (first_due + make_interval(months => (installments - 1) * installment_interval))::date;
    if first_due < greatest(local_today, policy.first_document_due) or last_due > policy.last_document_due then
      raise exception 'O cronograma está fora do calendário da política comercial.' using errcode = '22023';
    end if;
    if discount is not null and (
      discount_evidence is null or length(discount_evidence) > 1000
      or not exists (
        select from public.commercial_discount_rules r
        where r.edition_id = p_edition_id and r.policy_version = p_policy_version and r.modality = discount
      )
      or (discount = 'cash_full' and mode <> 'a_vista')
      or (discount = 'installments_on_time' and (mode <> 'parcelado' or method not in ('cartao','boleto')))
    ) then raise exception 'Revise a condição e a evidência do desconto.' using errcode = '22023'; end if;

    if p_input ? 'feeKeys' and jsonb_typeof(p_input->'feeKeys') <> 'array' then
      raise exception 'Revise as taxas selecionadas.' using errcode = '22023';
    end if;
    select coalesce(array_agg(key order by key), '{}'::text[]) into fee_keys
      from jsonb_array_elements_text(coalesce(p_input->'feeKeys', '[]'::jsonb)) as keys(key);
    if cardinality(fee_keys) <> (
      select count(*) from public.commercial_fee_rules r
      where r.edition_id = p_edition_id and r.policy_version = p_policy_version
        and r.fee_key = any(fee_keys) and r.scope in (fee_scope, 'any')
    ) or (cardinality(fee_keys) > 0 and (fee_evidence is null or length(fee_evidence) > 1000)) then
      raise exception 'Confira as taxas aplicáveis e registre sua evidência.' using errcode = '22023';
    end if;

    -- Encargos oficiais: uma vez por contrato e expositor, nunca por unidade, sempre fora do preço do espaço.
    select coalesce(jsonb_agg(jsonb_build_object('key', r.fee_key, 'label', public.commercial_fee_label(r.fee_key),
        'amountCents', r.amount_cents) order by r.fee_key), '[]'::jsonb), coalesce(sum(r.amount_cents), 0)::bigint
      into fees, fees_total
      from public.commercial_fee_rules r
      where r.edition_id = p_edition_id and r.policy_version = p_policy_version
        and r.fee_key = any(fee_keys) and r.scope in (fee_scope, 'any');
    grand_total := p_total + fees_total;

    select coalesce(jsonb_agg(jsonb_build_object(
      'number', n, 'dueOn', (first_due + make_interval(months => (n - 1) * installment_interval))::date,
      'amountCents', grand_total / installments + case when n = installments then grand_total % installments else 0 end
    ) order by n), '[]'::jsonb) into schedule
    from generate_series(1, installments) as n;
  end if;
  grand_total := p_total + fees_total;

  return jsonb_build_object(
    'policy', jsonb_build_object('version', policy.version, 'firstDueOn', policy.first_document_due,
      'lastDueOn', policy.last_document_due, 'maxInstallments', policy.installment_limit, 'today', local_today),
    'payment', case when p_input is not null then jsonb_strip_nulls(jsonb_build_object(
      'method', method, 'mode', mode, 'installmentCount', installments, 'firstDueOn', first_due,
      'intervalMonths', installment_interval, 'note', note, 'discountModality', discount,
      'discountEvidence', case when discount is not null then discount_evidence end,
      'feeKeys', fee_keys, 'feeEvidence', case when cardinality(fee_keys) > 0 then fee_evidence end
    )) end,
    'schedule', coalesce(schedule, '[]'::jsonb),
    'spaceTotalCents', p_total, 'fees', fees, 'feesTotalCents', fees_total, 'grandTotalCents', grand_total,
    'feeOptions', coalesce((
      select jsonb_agg(jsonb_build_object('key', r.fee_key, 'label', public.commercial_fee_label(r.fee_key),
        'amountCents', r.amount_cents, 'scope', r.scope, 'condition', r.application_condition) order by r.fee_key)
      from public.commercial_fee_rules r
      where r.edition_id = p_edition_id and r.policy_version = p_policy_version and r.scope in (fee_scope, 'any')
    ), '[]'::jsonb)
  );
end $function$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.save_guided_sale(p_edition_id uuid, p_space_ids uuid[], p_agreed_overrides jsonb, p_payment jsonb, p_quote_fingerprint text, p_company_id uuid, p_company jsonb, p_idempotency_key uuid, p_signature_note text DEFAULT NULL::text, p_attachment_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := public.require_guided_sales_admin();
  prior public.guided_sales;
  expected_fingerprint text;
  quote jsonb;
  payment jsonb;
  space_ids uuid[];
  prices bigint[];
  saved_company_id uuid := p_company_id;
  prior_participation_id uuid;
  created_participation_id uuid;
  saved_deal_id uuid;
  saved_contract_id uuid;
  saved_company_snapshot jsonb;
  signed_note text := nullif(btrim(p_signature_note), '');
begin
  if p_idempotency_key is null or p_quote_fingerprint is null
    or jsonb_typeof(p_payment) is distinct from 'object' then
    raise exception 'Revise os valores e a forma de pagamento antes de salvar.' using errcode = '22023';
  end if;
  if (p_company_id is null) = (p_company is null) then
    raise exception 'Selecione uma empresa existente ou preencha um novo cadastro.' using errcode = '22023';
  end if;
  if signed_note is not null and p_attachment_id is null then
    raise exception 'Anexe o contrato assinado em PDF para concluir a venda.' using errcode = '22023';
  end if;
  select array_agg(id order by id) into space_ids from unnest(p_space_ids) as ids(id);
  expected_fingerprint := encode(extensions.digest(jsonb_build_array(
    p_edition_id, space_ids, coalesce(p_agreed_overrides, '{}'::jsonb), p_payment, p_quote_fingerprint,
    p_company_id, p_company, signed_note, p_attachment_id
  )::text, 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtextextended('guided-sale:' || p_idempotency_key::text, 0));
  select * into prior from public.guided_sales where idempotency_key = p_idempotency_key;
  if found then
    if prior.created_by <> actor or prior.payload_fingerprint <> expected_fingerprint then
      raise exception 'A chave da venda já foi usada para outros dados.' using errcode = '23505';
    end if;
    return public.guided_sale_result(prior.deal_id);
  end if;

  perform public.lock_guided_sale_edition(p_edition_id);
  perform from public.editions where id = p_edition_id and is_active and not is_historical for share;
  if not found then raise exception 'Selecione a edição ativa para comercializar os lotes.' using errcode = '22023'; end if;
  perform from public.commercial_pricing_policies where edition_id = p_edition_id for share;
  -- The external review/link operations lock their documentary row before spaces.
  perform from public.commercial_external_geometry g
    join public.commercial_external_space_links l using (edition_id, lot_number)
    where g.edition_id = p_edition_id and l.space_id = any(space_ids)
    order by g.lot_number for share of g;
  perform from public.pavilion_plan_revisions p
    where p.edition_id = p_edition_id and p.is_current and exists (
      select from public.pavilion_environments e
      where e.edition_id = p.edition_id and e.pavilion_number = p.pavilion_number
        and e.space_id = any(space_ids)
    ) order by p.pavilion_number for share;
  perform from public.spaces where edition_id = p_edition_id and id = any(space_ids)
    order by id for update;

  quote := public.preview_guided_sale(p_edition_id, p_space_ids, p_agreed_overrides, p_payment);
  if quote->>'quoteFingerprint' is distinct from p_quote_fingerprint then
    raise exception 'A cotação foi alterada. Revise os valores e confirme novamente.' using errcode = '40001';
  end if;
  payment := quote->'payment';
  select array_agg((lot->>'agreedCents')::bigint order by (lot->>'id')::uuid) into prices
  from jsonb_array_elements(quote->'lots') as lots(lot);

  if saved_company_id is null then
    if jsonb_typeof(p_company) <> 'object' or nullif(btrim(p_company->>'tax_id'), '') is null then
      raise exception 'Informe a identificação e os dados da empresa.' using errcode = '22023';
    end if;
    saved_company_id := (public.save_company_participation(null, p_edition_id,
      p_company, null, null, null, 'guided-sale:' || p_idempotency_key::text)->>'company_id')::uuid;
    insert into public.guided_sale_private_companies(company_id) values (saved_company_id);
  else
    perform from public.companies where id = saved_company_id and not is_demo for update;
    if not found then raise exception 'Empresa não encontrada.' using errcode = '22023'; end if;
    select id into prior_participation_id from public.company_participations
    where company_id = saved_company_id and edition_id = p_edition_id for update;
  end if;

  saved_deal_id := public.save_deal(null, p_edition_id, saved_company_id, actor, null, null,
    space_ids, prices, null);
  if prior_participation_id is null then
    select id into strict created_participation_id from public.company_participations
    where company_id = saved_company_id and edition_id = p_edition_id;
    insert into public.guided_sale_private_participations(participation_id)
    values (created_participation_id) on conflict do nothing;
  end if;
  perform public.transition_deal(saved_deal_id, 'negociacao', 'Criada pelo Modo Comercialização');
  perform public.transition_deal(saved_deal_id, 'reservada', 'Aguardando assinatura do contrato');
  saved_contract_id := public.create_contract_from_deal(saved_deal_id);
  -- O contrato soma os encargos escolhidos. A negociação e cada unidade guardam só o valor do espaço.
  update public.contracts set total_cents = (quote->>'grandTotalCents')::bigint
    where id = saved_contract_id and total_cents is distinct from (quote->>'grandTotalCents')::bigint;
  select jsonb_build_object('id', c.id, 'legalName', c.legal_name, 'tradeName', c.trade_name,
    'taxId', c.tax_id) into strict saved_company_snapshot
    from public.companies c where c.id = saved_company_id;
  insert into public.guided_sales(deal_id, edition_id, contract_id, company_id, created_by,
    idempotency_key, payload_fingerprint, quote, company_snapshot, payment, payment_schedule)
  values (saved_deal_id, p_edition_id, saved_contract_id, saved_company_id, actor,
    p_idempotency_key, expected_fingerprint, quote, saved_company_snapshot, payment, quote->'schedule');
  perform public.record_contract_pricing_terms(saved_contract_id, 0,
    payment->>'discountModality', payment->>'discountEvidence',
    array(select jsonb_array_elements_text(payment->'feeKeys')), payment->>'feeEvidence', null);

  if signed_note is not null then
    return public.complete_guided_sale(saved_deal_id, signed_note, p_attachment_id, null);
  end if;
  if p_attachment_id is not null then
    perform public.attach_guided_sale_contract(saved_deal_id, p_attachment_id);
  end if;
  return public.guided_sale_result(saved_deal_id);
end $function$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.complete_guided_sale(p_deal_id uuid, p_signature_note text, p_attachment_id uuid DEFAULT NULL::uuid, p_payment jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := public.require_guided_sales_admin();
  sale public.guided_sales;
  deal public.deals;
  contract public.contracts;
  signed_note text := nullif(btrim(p_signature_note), '');
  verified jsonb;
  normalized_payment jsonb;
  current_terms integer;
  existing_edition uuid;
  signed_document_id uuid;
  expected_space_ids uuid[];
begin
  if signed_note is null or length(signed_note) > 1000 then
    raise exception 'Registre como a assinatura do contrato foi obtida.' using errcode = '22023';
  end if;
  select edition_id into existing_edition from public.guided_sales where deal_id = p_deal_id;
  perform public.lock_guided_sale_edition(existing_edition);
  select * into sale from public.guided_sales where deal_id = p_deal_id for update;
  if not found then raise exception 'Venda não encontrada.' using errcode = '22023'; end if;
  select * into strict deal from public.deals where id = p_deal_id for update;
  select * into strict contract from public.contracts where id = sale.contract_id for update;
  if deal.status = 'contratada' and contract.status = 'assinado' then
    if sale.signature_note is distinct from signed_note or sale.signed_by is distinct from actor
      or (p_attachment_id is not null and not exists (
        select from public.guided_sale_attachments where document_id = p_attachment_id and deal_id = sale.deal_id and kind = 'contrato'
      ))
    then raise exception 'Esta venda já tem assinatura registrada.' using errcode = '23505'; end if;
    return public.guided_sale_result(sale.deal_id);
  end if;
  if deal.status <> 'reservada' or contract.status <> 'elaboracao'
    or not exists (select from public.editions where id = sale.edition_id and is_active and not is_historical)
  then raise exception 'A venda não está aguardando assinatura na edição ativa.' using errcode = '22023'; end if;

  select array_agg((lot->>'id')::uuid order by (lot->>'id')::uuid)
    into expected_space_ids from jsonb_array_elements(sale.quote->'lots') as lots(lot);
  perform from public.spaces where edition_id = sale.edition_id and id = any(expected_space_ids)
    order by id for update;
  if expected_space_ids is distinct from (
      select array_agg(space_id order by space_id) from public.contract_spaces where contract_id = sale.contract_id
    ) or exists (
      select from unnest(expected_space_ids) as requested(space_id)
      left join public.commercial_lot_facts_v f
        on f.edition_id = sale.edition_id and f.space_id = requested.space_id
      where f.commercial_status is distinct from 'reservado' or f.active_deal_id is distinct from sale.deal_id
    )
  then raise exception 'Os lotes da reserva mudaram. Confira a situação no mapa antes de concluir.'
    using errcode = '40001'; end if;

  if p_attachment_id is not null then
    perform public.attach_guided_sale_contract(p_deal_id, p_attachment_id);
  end if;
  select d.id into signed_document_id
  from public.guided_sale_attachments a
  join public.documents root on root.id = a.document_id
  join public.documents d on d.root_id = root.id and d.is_current
  join storage.objects o on o.bucket_id = 'documents' and o.name = d.storage_path
  where a.deal_id = sale.deal_id and a.kind = 'contrato' and d.status = 'ativo' and d.mime_type = 'application/pdf'
    and (p_attachment_id is null or p_attachment_id = a.document_id)
  order by a.attached_at desc, a.document_id desc limit 1
  for share of root, d;
  if signed_document_id is null then
    raise exception 'Anexe o contrato assinado em PDF para concluir a venda.' using errcode = '22023';
  end if;

  verified := public.guided_sale_payment(sale.edition_id, contract.pricing_policy_version,
    sale.quote->>'segmentKey', deal.total_cents, coalesce(p_payment, sale.payment));
  normalized_payment := verified->'payment';
  select coalesce(max(version), 0) into current_terms from public.commercial_contract_terms
  where edition_id = sale.edition_id and contract_id = sale.contract_id;
  if normalized_payment is distinct from sale.payment or current_terms = 0 then
    perform public.record_contract_pricing_terms(sale.contract_id, current_terms,
      normalized_payment->>'discountModality', normalized_payment->>'discountEvidence',
      array(select jsonb_array_elements_text(normalized_payment->'feeKeys')), normalized_payment->>'feeEvidence', null);
  end if;

  -- Total do contrato = espaços + encargos da última condição registrada (o gatilho confere a soma).
  update public.contracts set total_cents = (verified->>'grandTotalCents')::bigint
    where id = sale.contract_id and total_cents is distinct from (verified->>'grandTotalCents')::bigint;

  update public.guided_sales set payment = normalized_payment, payment_schedule = verified->'schedule',
    signed_at = now(), signed_by = actor, signature_note = signed_note,
    signature_document_id = signed_document_id where deal_id = sale.deal_id;
  perform public.set_contract_status(sale.contract_id, 'emitido', null);
  perform public.set_contract_status(sale.contract_id, 'assinado', signed_note);
  perform public.generate_installments(sale.contract_id, (normalized_payment->>'installmentCount')::integer,
    (normalized_payment->>'firstDueOn')::date, (normalized_payment->>'intervalMonths')::integer);
  return public.guided_sale_result(sale.deal_id);
end $function$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.guard_guided_sale_signature()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  sale public.guided_sales;
begin
  select * into sale from public.guided_sales where contract_id = old.id;
  if not found then return new; end if;
  if old.edition_id is distinct from new.edition_id or old.company_id is distinct from new.company_id
    or old.deal_id is distinct from new.deal_id or old.created_by is distinct from new.created_by
    or old.deal_snapshot is distinct from new.deal_snapshot
    or (old.total_cents is distinct from new.total_cents and not (
      old.status = 'elaboracao' and new.status = 'elaboracao' and sale.signed_at is null
      and new.total_cents = (select d.total_cents from public.deals d where d.id = old.deal_id)
        + public.contract_fee_total(old.id)))
  then raise exception 'A identidade e a cotação da venda ficam registradas no histórico.' using errcode = '42501'; end if;
  if old.status is distinct from new.status and new.status in ('emitido', 'assinado')
    and (sale.signed_by is distinct from auth.uid() or sale.signed_at is null
      or (new.status = 'assinado' and sale.signature_note is distinct from new.signature_note)
      or not exists (
        select from public.guided_sale_attachments a
        join public.documents d on d.id = a.document_id
        join public.document_links l on l.document_id = d.id
        where a.deal_id = sale.deal_id and a.kind = 'contrato' and d.status = 'ativo' and d.mime_type = 'application/pdf'
          and l.entity_type = 'contract' and l.entity_id = sale.contract_id
      ))
  then raise exception 'Anexe o contrato e registre a assinatura pelo Modo Comercialização.' using errcode = '42501'; end if;
  return new;
end $function$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.save_deal(p_deal_id uuid, p_edition_id uuid, p_company_id uuid, p_owner_id uuid, p_conditions text, p_notes text, p_space_ids uuid[], p_prices bigint[], p_idempotency_key text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare v_id uuid; v_conflict text; v_status deal_status; i int;
begin
  if not public.can_write('comercial') then raise exception 'Sem permissão para editar negociações'; end if;
  perform public.lock_guided_sale_edition(p_edition_id);
  if p_deal_id is not null and not exists (
    select from public.deals where id = p_deal_id and edition_id = p_edition_id
  ) then raise exception 'A negociação não pertence a esta edição.'; end if;
  if p_deal_id is not null and exists (select from public.guided_sales where deal_id = p_deal_id) then
    raise exception 'As condições originais ficam no histórico da venda.' using errcode = '42501';
  end if;
  if p_space_ids is null or array_length(p_space_ids,1) is null then raise exception 'Selecione ao menos um espaço'; end if;
  if array_length(p_space_ids,1) <> coalesce(array_length(p_prices,1),0) then raise exception 'Valores inconsistentes'; end if;
  select string_agg(s.code, ', ' order by s.code) into v_conflict from public.commercial_space_retirements r
    join public.spaces s on s.id = r.space_id where r.space_id = any(p_space_ids);
  if v_conflict is not null then
    raise exception 'Unidade retirada da comercialização: %', v_conflict using errcode = '22023';
  end if;
  if p_deal_id is null and p_idempotency_key is not null then
    select id into v_id from public.deals where idempotency_key = p_idempotency_key;
    if v_id is not null then
      if exists (select from public.guided_sales where deal_id = v_id) then
        perform public.require_guided_sales_admin();
      end if;
      return v_id;
    end if;
  end if;
  if p_deal_id is not null and exists (select 1 from public.contracts where deal_id = p_deal_id and status in ('emitido','assinado')) then
    raise exception 'Negociação com contrato emitido ou assinado não pode ser editada. Volte o contrato para elaboração antes';
  end if;
  perform 1 from public.spaces where id = any(p_space_ids) order by id for update;
  if exists (
    select from unnest(p_space_ids,p_prices) u(sid,price)
    join public.commercial_lot_facts_v f on f.edition_id=p_edition_id and f.space_id=u.sid
    where f.segment_key in ('external','automobile','p8','p13')
      and public.commercial_sale_block(p_edition_id,u.sid,f.corner_state,f.pricing_state,f.gross_cents) is not null
      and not exists (select from public.deal_spaces ds where ds.deal_id=p_deal_id
        and ds.space_id=u.sid and ds.price_cents=u.price)
  ) then raise exception 'Há uma unidade sem tabela ou com aplicação pendente.' using errcode='22023'; end if;
  if (select count(*) from public.spaces where id = any(p_space_ids) and edition_id = p_edition_id) <> array_length(p_space_ids,1) then
    raise exception 'Espaço inválido para esta edição';
  end if;
  select string_agg(s.code, ', ') into v_conflict from public.spaces s where s.id = any(p_space_ids) and s.blocked;
  if v_conflict is not null then raise exception 'Espaço bloqueado: %', v_conflict; end if;
  select string_agg(distinct s.code, ', ') into v_conflict
    from public.deal_spaces ds join public.deals d on d.id = ds.deal_id join public.spaces s on s.id = ds.space_id
    where ds.space_id = any(p_space_ids) and d.status in ('proposta','negociacao','reservada','contratada')
      and (p_deal_id is null or d.id <> p_deal_id);
  if v_conflict is not null then raise exception 'Espaço já vinculado a outra negociação ativa: %', v_conflict; end if;
  if p_deal_id is null then
    insert into public.deals(edition_id, company_id, owner_id, conditions, notes, idempotency_key, created_by)
    values (p_edition_id, p_company_id, coalesce(p_owner_id, auth.uid()), p_conditions, p_notes, p_idempotency_key, auth.uid())
    returning id into v_id;
    insert into public.deal_events(deal_id, to_status, note, actor) values (v_id, 'proposta', 'Negociação criada', auth.uid());
    insert into public.company_participations(company_id, edition_id, status) values (p_company_id, p_edition_id, 'em_negociacao')
      on conflict (company_id, edition_id) do nothing;
  else
    select status into v_status from public.deals where id = p_deal_id for update;
    if v_status in ('contratada','perdida','cancelada') then raise exception 'Negociação % não pode ser editada', v_status; end if;
    update public.deals set company_id = p_company_id, owner_id = p_owner_id, conditions = p_conditions, notes = p_notes where id = p_deal_id;
    delete from public.deal_spaces where deal_id = p_deal_id;
    v_id := p_deal_id;
  end if;
  for i in 1..array_length(p_space_ids,1) loop
    insert into public.deal_spaces(deal_id, space_id, price_cents) values (v_id, p_space_ids[i], coalesce(p_prices[i],0));
  end loop;
  update public.deals set total_cents = (select coalesce(sum(price_cents),0) from public.deal_spaces where deal_id = v_id) where id = v_id;
  return v_id;
end $function$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.get_guided_sale_core(p_deal_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  result jsonb;
begin
  perform public.require_guided_sales_admin();
  select public.guided_sale_result(s.deal_id) || jsonb_build_object(
    'editionId', s.edition_id, 'createdBy', s.created_by, 'createdAt', s.created_at,
    'createdByName', p.full_name, 'quote', s.quote, 'payment', s.payment,
    'schedule', s.payment_schedule,
    'company', s.company_snapshot,
    'charges', (select jsonb_build_object(
        'spaceTotalCents', d.total_cents,
        'fees', coalesce((
          select jsonb_agg(jsonb_build_object('key', f->>'fee_key', 'label', public.commercial_fee_label(f->>'fee_key'),
            'amountCents', (f->>'amount_cents')::bigint) order by f->>'fee_key')
          from public.commercial_contract_terms t cross join lateral jsonb_array_elements(t.fees) f
          where t.contract_id = c.id and t.version = (
            select max(version) from public.commercial_contract_terms where contract_id = c.id)
        ), '[]'::jsonb),
        'feesTotalCents', public.contract_fee_total(c.id),
        'feeEvidence', (select t.fee_evidence from public.commercial_contract_terms t
          where t.contract_id = c.id order by t.version desc limit 1),
        'grandTotalCents', c.total_cents)
      from public.deals d join public.contracts c on c.id = s.contract_id where d.id = s.deal_id),
    'signature', case when s.signed_at is not null then jsonb_build_object(
      'signedBy', s.signed_by, 'signedAt', s.signed_at, 'note', s.signature_note,
      'documentId', s.signature_document_id
    ) end,
    'attachments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', current_doc.id, 'rootId', a.document_id, 'name', current_doc.name, 'createdAt', current_doc.created_at,
        'storagePath', current_doc.storage_path, 'mimeType', current_doc.mime_type, 'kind', a.kind
      ) order by a.attached_at, a.document_id)
      from public.guided_sale_attachments a
      join public.documents current_doc on current_doc.root_id = a.document_id and current_doc.is_current
        and current_doc.status = 'ativo'
      where a.deal_id = s.deal_id and a.kind = 'contrato' and public.can_read_document(current_doc.id)
    ), '[]'::jsonb),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', current_doc.id, 'rootId', a.document_id, 'name', current_doc.name, 'createdAt', current_doc.created_at,
        'storagePath', current_doc.storage_path, 'mimeType', current_doc.mime_type, 'kind', a.kind
      ) order by a.attached_at, a.document_id)
      from public.guided_sale_attachments a
      join public.documents current_doc on current_doc.root_id = a.document_id and current_doc.is_current
        and current_doc.status = 'ativo'
      where a.deal_id = s.deal_id and a.kind = 'nota_fiscal' and public.can_read_document(current_doc.id)
    ), '[]'::jsonb)
  ) into result from public.guided_sales s
  left join public.profiles p on p.id = s.created_by
  where s.deal_id = p_deal_id;
  return result;
end $function$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.get_guided_sale(p_deal_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare result jsonb := public.get_guided_sale_core(p_deal_id);
begin
  if result is null then return null; end if;
  return result || (select jsonb_build_object('origin',origin) || case when origin='historical' then
    jsonb_build_object('payment',null,'charges',null,'createdAt',created_at,'actualSignedOn',h.actual_signed_on) else '{}' end
    from public.guided_sales g left join public.historical_sales h on h.deal_id=g.deal_id where g.deal_id=p_deal_id);
end $function$;
--> statement-breakpoint
-- Registros da edição Indumóveis 2027. Idempotente: uma segunda execução confere e não grava.
do $data$
declare
  prod constant uuid := '49af7d79-9bef-4981-9ecd-ddf64928036e';
  p8_prod constant uuid := '006f4cec-8133-476f-9038-d583742904c7';
  reference constant text := 'Controle Espaços Indumóveis 2027(1).xlsx';
  amount constant bigint := 385900;
  ed uuid; policy integer; item record; q record; sid uuid; lot_code text; n_quotes integer;
  before_others jsonb; after_others jsonb; target_ids uuid[] := '{}';
  cur public.pavilion_plan_revisions; successor uuid; p8 uuid; env_id text;
begin
  select id into ed from public.editions where year = 2027 and is_active and not is_historical;
  if not found then
    if exists (select from public.editions where id = prod) then
      raise exception 'A edição Indumóveis 2027 não está ativa. Nada foi aplicado.';
    end if;
    raise notice 'Sem edição 2027 ativa: registros não aplicados.';
    return;
  end if;
  if exists (select from public.editions where id = prod) and ed <> prod then
    raise exception 'A edição ativa não é a Indumóveis 2027 conferida.';
  end if;
  perform public.lock_guided_sale_edition(ed);
  select max(version) into policy from public.commercial_pricing_policies where edition_id = ed;
  if policy is distinct from 1 then raise exception 'A política comercial vigente não é a versão 1.'; end if;

  ------------------------------------------------------------------ Área Externa
  if ed <> prod and not exists (select from public.external_control_quotes where edition_id = ed) then
    raise notice 'Ambiente sem controle registrado: preços oficiais da Área Externa não aplicados.';
  else
    select jsonb_agg(jsonb_build_array(f.space_id, f.gross_cents, f.pricing_state, f.area_m2) order by f.space_id)
      into before_others from public.commercial_inventory_v f
      where f.edition_id = ed and not (f.segment_key = 'automobile' and f.lot_code in
        ('45','46','47','48','58','59','60','61','62','63','64','65'));
    for item in select * from (values
    (45,45,'e44ebb29-f249-42c2-ac45-c9792681981e'::uuid),
    (46,46,'b0129621-7eb6-4a3e-bd5a-ed476044dbdc'::uuid),
    (47,47,'8a26ff31-9649-4e93-8c6c-4c3fe4b15f34'::uuid),
    (48,48,'21dfb759-48ee-4bc7-a996-a5d5394c090f'::uuid),
    (58,56,'288678bd-0255-4621-9d07-b77bb2af200a'::uuid),
    (59,57,'ff8264c3-e2b8-44f5-8850-a6fe83af7940'::uuid),
    (60,58,'1e44f357-8042-42d4-8d7f-25a98ba10fbd'::uuid),
    (61,59,'8c79df52-a717-4298-ba0c-d8d5ab97c801'::uuid),
    (62,60,'efcf5bb8-b8bc-449f-80a1-3ce10c628f7c'::uuid),
    (63,61,'b57c0921-e4a1-4306-b248-f2b4e03ba6cb'::uuid),
    (64,62,'eb17da28-5f10-44ce-a2ce-654434321587'::uuid),
    (65,63,'b9aa97f3-f918-47ec-bc2a-af5154b59689'::uuid)
    ) v(n, source_row, expected) order by n loop
      lot_code := 'EXT-' || lpad(item.n::text, 2, '0');
      select l.space_id into sid from public.commercial_external_space_links l
        join public.spaces s on s.id = l.space_id and s.edition_id = l.edition_id
        join public.commercial_external_geometry g on g.edition_id = l.edition_id and g.lot_number = l.lot_number
        where l.edition_id = ed and l.lot_number = item.n and s.code = lot_code and not s.is_demo
          and s.area_m2 = 227 and g.declared_area_m2 = 227;
      if not found or (ed = prod and sid <> item.expected) then
        raise exception 'Identidade ou área de % divergente do conferido.', lot_code;
      end if;
      target_ids := target_ids || sid;
      if exists (select from public.commercial_fixed_prices where edition_id = ed and policy_version = policy and space_id = sid) then
        if not exists (select from public.commercial_fixed_prices where edition_id = ed and policy_version = policy
            and space_id = sid and amount_cents = amount) then
          raise exception '% já possui outro preço oficial.', lot_code;
        end if;
        continue;
      end if;
      if exists (select from public.commercial_pricing_rules r where r.edition_id = ed and r.policy_version = policy
          and r.lot_range @> item.n and (r.regular_cents is not null or r.corner_cents is not null))
        or exists (select from public.spaces where id = sid and blocked)
        or exists (select from public.deal_spaces ds join public.deals d on d.id = ds.deal_id
          where ds.space_id = sid and d.status in ('proposta','negociacao','reservada','contratada')) then
        raise exception '% deixou de ser elegível (tarifa, bloqueio ou negociação).', lot_code;
      end if;
      select count(*) into n_quotes from public.external_control_quotes c
        where c.edition_id = ed and (item.n = any(c.lot_numbers) or sid = any(c.space_ids));
      select * into q from public.external_control_quotes c
        where c.edition_id = ed and c.sheet = 'Área Externa' and c.source_row = item.source_row
          and c.lot_numbers = array[item.n] and c.space_ids = array[sid]
          and c.area_m2 = 227 and c.closed_m2 is null and c.quoted_cents = amount;
      if not found or n_quotes <> 1 then
        raise exception 'Linha % do controle não confirma o valor orçado individual de %.', item.source_row, lot_code;
      end if;
      insert into public.commercial_fixed_prices(edition_id, policy_version, space_id, amount_cents,
        source_name, source_sha256, source_page)
      values (ed, policy, sid, amount, q.source_name, q.source_sha256, item.source_row);
      insert into public.commercial_fixed_price_imports(edition_id, policy_version, space_id, code, lot_number,
        sheet, source_row, import_reference, control_name, control_sha256, area_m2, amount_cents)
      values (ed, policy, sid, lot_code, item.n, q.sheet, item.source_row, reference, q.source_name,
        q.source_sha256, 227, amount);
      insert into public.audit_log(table_name, record_id, action, actor, changes)
      values ('commercial_fixed_prices', sid::text, 'INSERT', null, jsonb_build_object(
        'edition_id', ed, 'edition_year', 2027, 'space_id', sid, 'code', lot_code, 'sheet', q.sheet,
        'source_row', item.source_row, 'import_reference', reference, 'control_name', q.source_name,
        'control_sha256', q.source_sha256, 'area_m2', 227, 'amount_cents', amount, 'policy_version', policy,
        'column', 'VALOR ORÇADO', 'migration', '0028'));
    end loop;

    select jsonb_agg(jsonb_build_array(f.space_id, f.gross_cents, f.pricing_state, f.area_m2) order by f.space_id)
      into after_others from public.commercial_inventory_v f
      where f.edition_id = ed and not (f.space_id = any(target_ids));
    if after_others is distinct from before_others then
      raise exception 'A regularização alterou unidades fora das 12 conferidas.';
    end if;
    if (select count(*) from public.commercial_lot_facts_v f where f.edition_id = ed and f.space_id = any(target_ids)
        and f.pricing_state = 'priced' and f.pricing_basis = 'fixed' and f.gross_cents = amount and f.area_m2 = 227
        and public.commercial_sale_block(ed, f.space_id, f.corner_state, f.pricing_state, f.gross_cents) is null) <> 12
    then raise exception 'As 12 unidades não ficaram com preço oficial liberado.'; end if;
  end if;

  ------------------------------------------------------------------ Pavilhão 8
  select id into p8 from public.spaces where edition_id = ed and code = 'P8-08' and not is_demo;
  if not found or (ed = prod and p8 <> p8_prod) then
    raise exception 'Identidade do P8-08 divergente do conferido.';
  end if;
  if not exists (select from public.commercial_space_retirements where space_id = p8) then
    if exists (select from public.deal_spaces where space_id = p8)
      or exists (select from public.contract_spaces where space_id = p8)
      or exists (select from public.active_commercial_lot_claims where space_id = p8)
      or exists (select from public.inspections where space_id = p8)
      or exists (select from public.commercial_fixed_prices where space_id = p8) then
      raise exception 'O P8-08 possui vínculo comercial. Retirada não aplicada.';
    end if;
    select * into cur from public.pavilion_plan_revisions
      where edition_id = ed and pavilion_number = 8 and is_current for update;
    select e.id into env_id from public.pavilion_environments e
      join public.pavilion_environment_revisions v on v.edition_id = e.edition_id and v.environment_id = e.id
      where e.edition_id = ed and e.pavilion_number = 8 and e.space_id = p8 and e.kind = 'commercial'
        and e.code = '08' and v.revision_id = cur.id;
    if cur.revision is distinct from 2 or env_id is null
      or (select count(*) from public.pavilion_environment_revisions where revision_id = cur.id) <> 7
      or (select count(*) from public.pavilion_architecture_elements where revision_id = cur.id) <> 6 then
      raise exception 'A revisão corrente do Pavilhão 8 não é a conferida (revisão 2, sete ambientes, seis elementos).';
    end if;

    insert into public.pavilion_plan_revisions(edition_id, floor_plan_id, pavilion_number, stable_id, revision,
      source_name, source_sha256, payload_sha256, coordinate_system, bounds, source_document, total_area_m2, is_current)
    values (ed, cur.floor_plan_id, 8, cur.stable_id, 3, cur.source_name, cur.source_sha256,
      encode(extensions.digest(cur.payload_sha256 || '|retirada-comercial=08|comerciais=01,03,04,05,06,07', 'sha256'), 'hex'),
      cur.coordinate_system, cur.bounds, cur.source_document || jsonb_build_object(
        'previousRevision', 2, 'retiredEnvironments', jsonb_build_array('08'),
        'retirement', 'Vão de acesso do pavilhão: sem módulo comercial. Arquitetura preservada.'),
      cur.total_area_m2, false)
    returning id into successor;
    insert into public.pavilion_environment_revisions(edition_id, revision_id, environment_id, name,
      declared_area_m2, function_label, label, display_order)
    select edition_id, successor, environment_id, name, declared_area_m2, function_label, label, display_order
      from public.pavilion_environment_revisions where revision_id = cur.id and environment_id <> env_id;
    insert into public.pavilion_environment_parts(id, edition_id, revision_id, environment_id, kind, path, polygon)
    select id, edition_id, successor, environment_id, kind, path, polygon
      from public.pavilion_environment_parts where revision_id = cur.id and environment_id <> env_id;
    insert into public.pavilion_architecture_elements(id, edition_id, revision_id, kind, path, label, label_at,
      stroke_width, display_order)
    select id, edition_id, successor, kind, path, label, label_at, stroke_width, display_order
      from public.pavilion_architecture_elements where revision_id = cur.id;
    update public.pavilion_plan_revisions set is_current = false where id = cur.id;
    update public.pavilion_plan_revisions set is_current = true where id = successor;

    insert into public.commercial_space_retirements(edition_id, space_id, code, reason, evidence, plan_revision_id)
    values (ed, p8, 'P8-08', 'Vão de acesso do Pavilhão 8, sem módulo comercial',
      'Aba "Pav. 08" do controle 2027: seis módulos físicos (01, 03, 04, 05, 06, 07). Unidade sem área, preço ou vínculo comercial.',
      successor);
    insert into public.audit_log(table_name, record_id, action, actor, changes)
    values ('commercial_space_retirements', p8::text, 'INSERT', null, jsonb_build_object(
      'edition_id', ed, 'edition_year', 2027, 'space_id', p8, 'code', 'P8-08', 'environment_id', env_id,
      'previous_revision', cur.id, 'plan_revision_id', successor, 'migration', '0028'));
  end if;

  if (select count(*) from public.commercial_inventory_v where edition_id = ed and pavilion_number = 8) <> 6
    or (select sum(area_m2) from public.commercial_inventory_v where edition_id = ed and pavilion_number = 8) <> 394.70
    or exists (select from public.commercial_lot_facts_v where edition_id = ed and space_id = p8)
    or exists (select from public.space_commercial_state_v s join public.commercial_space_retirements r on r.space_id = s.id
      join public.commercial_inventory_v i on i.space_id = s.id)
    or (select count(*) from public.pavilion_architecture_elements a join public.pavilion_plan_revisions r
        on r.id = a.revision_id where r.edition_id = ed and r.pavilion_number = 8 and r.is_current) <> 6
    or (select count(*) from public.pavilion_plan_revisions where edition_id = ed and pavilion_number = 8) <> 3
  then raise exception 'O Pavilhão 8 não ficou com seis módulos comerciais (394,70 m²) e arquitetura íntegra.'; end if;
end $data$;
--> statement-breakpoint
-- Conferência somente leitura do cálculo de encargos, sem identidade de usuário e sem gravação.
do $check$
declare ed uuid; p public.commercial_pricing_policies; today date; r jsonb;
begin
  select e.id, (statement_timestamp() at time zone e.timezone)::date into ed, today
    from public.editions e where e.year = 2027 and e.is_active and not e.is_historical;
  if not found then return; end if;
  select * into p from public.commercial_pricing_policies where edition_id = ed and version = 1;
  if not found or (select count(*) from public.commercial_fee_rules where edition_id = ed and policy_version = 1
      and fee_key in ('external_cleaning','external_ppci') and amount_cents = 55000) <> 2
    or greatest(today, p.first_document_due) + 1 > p.last_document_due then return; end if;
  r := public.guided_sale_payment(ed, 1, 'automobile', 771800, jsonb_build_object(
    'method', 'pix', 'mode', 'parcelado', 'installmentCount', 2, 'firstDueOn', greatest(today, p.first_document_due),
    'feeKeys', jsonb_build_array('external_ppci', 'external_cleaning'), 'feeEvidence', 'Conferência da migração'));
  if (r->>'spaceTotalCents')::bigint <> 771800 or (r->>'feesTotalCents')::bigint <> 110000
    or (r->>'grandTotalCents')::bigint <> 881800 or jsonb_array_length(r->'fees') <> 2
    or (select sum((s->>'amountCents')::bigint) from jsonb_array_elements(r->'schedule') s) <> 881800
    or jsonb_array_length(r->'feeOptions') <> 3 then
    raise exception 'Cálculo de encargos divergente: %', r;
  end if;
  begin
    perform public.guided_sale_payment(ed, 1, 'automobile', 771800, jsonb_build_object(
      'method', 'pix', 'mode', 'a_vista', 'installmentCount', 1, 'firstDueOn', greatest(today, p.first_document_due),
      'feeKeys', jsonb_build_array('external_ppci', 'external_ppci'), 'feeEvidence', 'Conferência'));
    raise exception 'Taxa duplicada aceita' using errcode = 'P0028';
  exception when invalid_parameter_value then null; end;
end $check$;
