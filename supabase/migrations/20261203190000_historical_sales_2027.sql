begin;

alter table public.guided_sales alter column created_by drop not null;
alter table public.guided_sales add column origin text not null default 'guided'
  check (origin in ('guided','historical') and (origin = 'historical' or created_by is not null));

-- The canonical status is still derived from deals. This relation enforces its
-- one-active-deal invariant for every writer, including legacy transactions.
create table public.active_commercial_lot_claims (
  edition_id uuid not null,
  space_id uuid not null,
  deal_id uuid not null references public.deals(id) on delete cascade,
  primary key (edition_id, space_id),
  foreign key (space_id, edition_id) references public.spaces(id, edition_id)
);
create index active_commercial_lot_claims_deal_idx on public.active_commercial_lot_claims(deal_id);

lock table public.deals, public.deal_spaces in share row exclusive mode;
insert into public.active_commercial_lot_claims(edition_id,space_id,deal_id)
select d.edition_id,ds.space_id,d.id from public.deals d join public.deal_spaces ds on ds.deal_id=d.id
where d.status in ('proposta','negociacao','reservada','contratada');

create function public.sync_commercial_lot_claims() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare sale public.deals;
begin
  if tg_table_name = 'deals' then
    delete from public.active_commercial_lot_claims where deal_id=old.id;
    if new.status in ('proposta','negociacao','reservada','contratada') then
      insert into public.active_commercial_lot_claims(edition_id,space_id,deal_id)
      select new.edition_id,ds.space_id,new.id from public.deal_spaces ds
      where ds.deal_id=new.id order by ds.space_id;
    end if;
  else
    if tg_op <> 'INSERT' then
      perform 1 from public.deals where id=old.deal_id for update;
      delete from public.active_commercial_lot_claims where space_id=old.space_id and deal_id=old.deal_id;
    end if;
    if tg_op <> 'DELETE' then
      select * into strict sale from public.deals where id=new.deal_id for update;
      if sale.status in ('proposta','negociacao','reservada','contratada') then
        insert into public.active_commercial_lot_claims values (sale.edition_id,new.space_id,sale.id);
      end if;
    end if;
  end if;
  return null;
end $$;
create trigger commercial_claim_deal after update of status,edition_id on public.deals
  for each row when (old.status is distinct from new.status or old.edition_id is distinct from new.edition_id)
  execute function public.sync_commercial_lot_claims();
create trigger commercial_claim_lot after insert or update of deal_id,space_id or delete on public.deal_spaces
  for each row execute function public.sync_commercial_lot_claims();

create table public.historical_sale_batches (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions(id),
  file_sha256 text not null check (file_sha256 ~ '^[a-f0-9]{64}$'),
  original_sha256 text check (original_sha256 ~ '^[a-f0-9]{64}$'),
  p8_collective_confirmed boolean not null,
  row_count integer not null check (row_count > 0),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (edition_id,file_sha256,p8_collective_confirmed)
);

create table public.historical_sale_rows (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions(id),
  batch_id uuid not null references public.historical_sale_batches(id),
  sheet text not null,
  source_row integer not null check (source_row > 0),
  payload jsonb not null,
  deal_id uuid references public.deals(id),
  applied_at timestamptz,
  unique (batch_id,sheet,source_row)
);

create table public.historical_sales (
  deal_id uuid primary key references public.guided_sales(deal_id),
  edition_id uuid not null references public.editions(id),
  source_row_id uuid not null unique references public.historical_sale_rows(id),
  business_key text not null,
  content_signature jsonb not null,
  closed_area_m2 numeric check (closed_area_m2 >= 0),
  quoted_cents bigint,
  fees jsonb not null,
  condition_text text,
  occupants jsonb,
  unique (edition_id,business_key)
);

-- A price observed in the workbook can fill a missing reference price. It
-- cannot confirm a corner, claim the official tariff, or replace existing evidence.
create table public.historical_external_reference_prices (
  edition_id uuid not null,
  space_id uuid not null,
  source_row_id uuid not null references public.historical_sale_rows(id),
  reference_cents bigint not null check (reference_cents > 0),
  primary key (edition_id,space_id),
  foreign key (space_id,edition_id) references public.spaces(id,edition_id)
);

alter table public.active_commercial_lot_claims enable row level security;
alter table public.historical_sale_batches enable row level security;
alter table public.historical_sale_rows enable row level security;
alter table public.historical_sales enable row level security;
alter table public.historical_external_reference_prices enable row level security;
revoke all on public.active_commercial_lot_claims,public.historical_sale_batches,
  public.historical_sale_rows,public.historical_sales,public.historical_external_reference_prices
  from public,anon,authenticated;

create function public.require_historical_sales_admin() returns void
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  if not (coalesce(public.has_role(auth.uid(),'admin'),false)
    or coalesce(auth.role()='service_role',false)
    or (auth.uid() is null and session_user in ('postgres','supabase_admin')
        and current_setting('role') in ('none','postgres','supabase_admin'))) then
    raise exception 'Conciliação restrita à administração.' using errcode='42501';
  end if;
end $$;

create function public.stage_historical_sales(p_edition_id uuid,p_file_sha256 text,
  p_original_sha256 text,p_row_count integer,p_rows jsonb,p_p8_collective_confirmed boolean default false) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare batch public.historical_sale_batches; item jsonb;
begin
  perform public.require_historical_sales_admin();
  if not exists(select from public.editions where id=p_edition_id and year=2027 and is_active and not is_historical)
    or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Selecione a edição ativa de 2027 e a origem preparada.' using errcode='22023';
  end if;
  insert into public.historical_sale_batches(edition_id,file_sha256,original_sha256,row_count,created_by,p8_collective_confirmed)
  values(p_edition_id,p_file_sha256,p_original_sha256,p_row_count,auth.uid(),p_p8_collective_confirmed) on conflict do nothing;
  select * into strict batch from public.historical_sale_batches
    where edition_id=p_edition_id and file_sha256=p_file_sha256 and p8_collective_confirmed=p_p8_collective_confirmed for update;
  if batch.row_count<>p_row_count or batch.original_sha256 is distinct from p_original_sha256 then
    raise exception 'A preparação diverge do lote já registrado.' using errcode='22023';
  end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    if item->>'area' not in ('p1','p3','p8','p12','p13','p14','exterior')
      or item->>'kind' not in ('sale','occupancy','history','collective')
      or nullif(btrim(item->>'buyer'),'') is null or jsonb_typeof(item->'lots') is distinct from 'array'
      or jsonb_typeof(item->'issues') is distinct from 'array'
      or (item->>'kind'='collective' and (not p_p8_collective_confirmed or item->>'area'<>'p8'
        or item->>'sheet'<>'Resumo' or jsonb_typeof(item->'occupancies') is distinct from 'array')) then
      raise exception 'Linha de origem inválida.' using errcode='22023';
    end if;
    insert into public.historical_sale_rows(edition_id,batch_id,sheet,source_row,payload)
    values(p_edition_id,batch.id,item->>'sheet',(item->>'row')::integer,item) on conflict do nothing;
    if not exists(select from public.historical_sale_rows
      where batch_id=batch.id and sheet=item->>'sheet' and source_row=(item->>'row')::integer and payload=item) then
      raise exception 'A linha diverge da preparação da mesma versão do arquivo.' using errcode='22023';
    end if;
  end loop;
  if (select count(*) from public.historical_sale_rows where batch_id=batch.id)>batch.row_count then
    raise exception 'A preparação contém linhas a mais.' using errcode='22023';
  end if;
  return batch.id;
end $$;

create function public.historical_party_name(p_name text) returns text
language sql immutable set search_path=pg_catalog as $$
  select regexp_replace(regexp_replace(upper(translate(coalesce(p_name,''),
    'ÀÁÂÃÄÉÊËÍÎÏÓÔÕÖÚÛÜÇàáâãäéêëíîïóôõöúûüç','AAAAAEEEIIIOOOOUUUCaaaaaeeeiiioooouuuc')),
    '\m(LTDA|EIRELI|ME|EPP)\M','','g'), '[^A-Z0-9]','','g')
$$;

create function public.review_historical_sale(p_row public.historical_sale_rows) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  item jsonb := p_row.payload;
  physical_area text := item->>'area';
  ref text := item->>'contract_key';
  collective boolean := item->>'kind'='collective';
  buyer text := public.historical_party_name(item->>'buyer');
  candidate text := item->>'tax_candidate';
  document_info jsonb := public.company_document_info(candidate);
  codes integer[];
  stock_ids uuid[];
  inventory jsonb;
  occupants jsonb;
  company uuid;
  matched_document text;
  candidates integer;
  sale_key text;
  content_signature jsonb;
  previous public.historical_sales;
  existing_deal uuid;
begin
  if item->>'kind'='occupancy' and p_row.deal_id is not null then
    return jsonb_build_object('status','vinculada','dealId',p_row.deal_id);
  end if;
  if item->>'kind' not in ('sale','collective') or jsonb_array_length(item->'issues')>0 then
    return jsonb_build_object('status',case when (item->'issues') ?| array['numero_de_contrato_repetido','lote_repetido_na_origem','diferenca_entre_as_planilhas']
      then 'conflitante' else 'pendente' end,'reason',item->'issues'->>0);
  end if;
  if collective then
    select array_agg(distinct m.lot_code::integer order by m.lot_code::integer),
      jsonb_agg(jsonb_build_object('code',m.lot_code,'buyer',r.payload->>'buyer','sourceCode',r.payload->>'lot_text')
        order by m.lot_code::integer) into codes,occupants
    from public.historical_sale_rows r join public.commercial_lot_facts_v m
      on m.edition_id=r.edition_id and m.segment_key='p8' and m.area_m2=(r.payload->>'area_closed')::numeric
    where r.batch_id=p_row.batch_id and r.payload->>'kind'='occupancy' and r.payload->>'area'='p8';
    if jsonb_array_length(occupants) is distinct from jsonb_array_length(item->'occupancies')
      or (select sum((r.payload->>'quoted_cents')::bigint) from public.historical_sale_rows r
          where r.batch_id=p_row.batch_id and r.payload->>'kind'='occupancy' and r.payload->>'area'='p8')
          is distinct from (item->>'total_cents')::numeric then
      return jsonb_build_object('status','conflitante','reason','metragem_ou_orcamento_coletivo_divergente');
    end if;
  else
    select array_agg(distinct code::integer order by code::integer) into codes
      from jsonb_array_elements_text(item->'lots') codes(code);
  end if;
  if (not collective and (ref is null or ref !~ '^[0-9]{2,8}/2027$')) or coalesce(cardinality(codes),0)=0
    or cardinality(codes)<>jsonb_array_length(item->'lots')
    or coalesce((item->>'sold_cents')::bigint,-1)<0 or coalesce((item->>'total_cents')::bigint,-1)<0 then
    return jsonb_build_object('status','pendente','reason','contrato_ou_valor_ausente');
  end if;
  -- Check the entire batch even if the importer was resumed in smaller chunks.
  if exists(select from public.historical_sale_rows other where other.batch_id=p_row.batch_id
      and other.id<>p_row.id and other.payload->>'kind'='sale'
      and (other.payload->>'contract_key'=ref or (other.payload->>'area'=physical_area
      and exists(select from jsonb_array_elements_text(other.payload->'lots') x(code) where x.code::integer=any(codes))))) then
    return jsonb_build_object('status','conflitante','reason','numero_ou_lote_repetido_na_origem');
  end if;
  select array_agg(i.space_id order by i.lot_code::integer), jsonb_agg(jsonb_build_object(
      'id',i.space_id,'code',i.lot_code,'segmentKey',i.segment_key,'areaM2',i.area_m2,
      'grossCents',i.gross_cents,'tariffCents',i.tariff_cents,'pricingBasis',i.pricing_basis,
      'status',i.commercial_status,'activeDealId',i.active_deal_id) order by i.lot_code::integer)
    into stock_ids,inventory from public.commercial_lot_facts_v i
    where i.edition_id=p_row.edition_id and case when physical_area='exterior'
      then i.segment_key in ('external','automobile') else i.segment_key=physical_area end
      and case when i.lot_code ~ '^[0-9]{1,3}$' then i.lot_code::integer=any(codes) else false end;
  if coalesce(cardinality(stock_ids),0)<>cardinality(codes) then
    return jsonb_build_object('status','conflitante','reason','lote_ausente_ou_ambiguo_no_catalogo');
  end if;

  sale_key := physical_area || ':' || coalesce(ref,'coletivo') || ':' || array_to_string(codes,',');
  content_signature := jsonb_build_array(buyer,item->'area_closed',item->'quoted_cents',item->'sold_cents',
    item->'total_cents',item->'fees',item->'payment_text',occupants);
  select * into previous from public.historical_sales where edition_id=p_row.edition_id and business_key=sale_key;
  if found then
    if previous.content_signature is distinct from content_signature then
      return jsonb_build_object('status','conflitante','reason','versao_com_alteracao_comercial');
    end if;
    return jsonb_build_object('status',case when p_row.applied_at is null then 'existente' else 'importada' end,
      'reason',case when (select payload->>'tax_candidate' from public.historical_sale_rows where id=previous.source_row_id)
        is distinct from candidate then 'revisao_cadastral' end,'dealId',previous.deal_id);
  end if;

  -- Check digits establish validity. An exact independent identity in the global
  -- register establishes attachment to this buyer. Review columns never supply an ID.
  if nullif(item->>'tax_review','') is null and document_info->>'normalized'=candidate then
    select c.id,c.tax_id into company,matched_document from public.companies c
      where not c.is_demo and public.company_document_info(c.tax_id)->>'normalized'=candidate
      and (public.historical_party_name(c.legal_name)=buyer
        or public.historical_party_name(c.trade_name)=buyer
        or (nullif(public.historical_party_name(item->>'trade_name'),'') is not null
          and public.historical_party_name(c.legal_name)=public.historical_party_name(item->>'trade_name')));
  end if;
  if company is null then
    select count(*),(array_agg(c.id order by c.id))[1] into candidates,company
    from public.companies c where not c.is_demo and c.tax_id is null
      and public.historical_party_name(c.legal_name)=buyer
      and (nullif(item->>'city','') is null or public.historical_party_name(c.city)=public.historical_party_name(item->>'city'));
    if candidates<>1 then company := null; end if;
  end if;

  select c.deal_id into existing_deal from public.contracts c
  join public.deals d on d.id=c.deal_id and not d.is_demo
  join public.companies co on co.id=c.company_id
  where c.edition_id=p_row.edition_id and c.number=ref and d.status='contratada' and c.status='assinado'
    and (c.company_id=company or public.historical_party_name(co.legal_name)=buyer)
    and c.total_cents=(item->>'total_cents')::bigint and d.total_cents=(item->>'sold_cents')::bigint
    and (select array_agg(ds.space_id order by ds.space_id) from public.deal_spaces ds where ds.deal_id=d.id)
      = (select array_agg(id order by id) from unnest(stock_ids) x(id));
  if existing_deal is not null then return jsonb_build_object('status','existente','dealId',existing_deal); end if;
  if exists(select from public.contracts c where c.edition_id=p_row.edition_id and c.number=ref)
    or (collective and exists(select from public.historical_sales h where h.edition_id=p_row.edition_id
      and h.business_key like 'p8:coletivo:%'))
    or exists(select from jsonb_array_elements(inventory) i where i->>'status'<>'disponivel') then
    return jsonb_build_object('status','conflitante','reason','contrato_ou_lote_ja_vinculado');
  end if;

  return jsonb_build_object('status','apta','companyId',company,'matchedDocument',matched_document,
    'businessKey',sale_key,'contentSignature',content_signature,'spaceIds',stock_ids,'inventory',inventory,'occupants',occupants);
end $$;

create function public.apply_historical_sale(p_row_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  source public.historical_sale_rows;
  item jsonb;
  review jsonb;
  stock_ids uuid[];
  company uuid;
  participation uuid;
  sale uuid;
  contract uuid;
  inventory_quote jsonb;
  stock_original bigint;
  historical_ref bigint;
  closed_area numeric;
  stock_area numeric;
  space_cents bigint;
  total_cents bigint;
  lot_count integer;
begin
  perform public.require_historical_sales_admin();
  select * into strict source from public.historical_sale_rows where id=p_row_id;
  perform public.lock_guided_sale_edition(source.edition_id);
  perform from public.editions where id=source.edition_id and year=2027 and is_active and not is_historical for share;
  if not found then raise exception 'A edição da carga deixou de estar ativa.' using errcode='22023'; end if;
  select * into strict source from public.historical_sale_rows where id=p_row_id for update;
  if not exists(select from public.historical_sale_batches b where b.id=source.batch_id
    and b.row_count=(select count(*) from public.historical_sale_rows r where r.batch_id=b.id)) then
    raise exception 'Conclua a preparação do arquivo antes de aplicar.' using errcode='22023';
  end if;
  item := source.payload;
  review := public.review_historical_sale(source);
  if review->>'status'<>'apta' then
    if review->>'status' in ('existente','importada') then
      update public.historical_sale_rows set deal_id=(review->>'dealId')::uuid where id=source.id and deal_id is null;
      if item->>'kind'='collective' then
        update public.historical_sale_rows set deal_id=(review->>'dealId')::uuid where batch_id=source.batch_id
          and payload->>'kind'='occupancy' and payload->>'area'='p8' and deal_id is null;
      end if;
      return jsonb_build_object('status','existente','reason',review->>'reason');
    end if;
    return review;
  end if;
  select array_agg(value::uuid order by value::uuid) into stock_ids from jsonb_array_elements_text(review->'spaceIds');
  perform from public.spaces where edition_id=source.edition_id and id=any(stock_ids) order by id for update;
  review := public.review_historical_sale(source);
  if review->>'status'<>'apta' then return review; end if;
  if stock_ids is distinct from (select array_agg(value::uuid order by value::uuid)
    from jsonb_array_elements_text(review->'spaceIds')) then
    return jsonb_build_object('status','conflitante','reason','catalogo_alterado_durante_aplicacao');
  end if;

  company := (review->>'companyId')::uuid;
  if company is null then
    insert into public.companies(legal_name,trade_name,created_by)
    values(item->>'buyer',coalesce(nullif(item->>'trade_name',''),item->>'buyer'),auth.uid()) returning id into company;
    insert into public.guided_sale_private_companies values(company);
  end if;
  insert into public.company_participations(company_id,edition_id,status)
  values(company,source.edition_id,'confirmada') on conflict do nothing returning id into participation;
  if participation is not null then insert into public.guided_sale_private_participations values(participation); end if;

  space_cents := (item->>'sold_cents')::bigint;
  total_cents := (item->>'total_cents')::bigint;
  closed_area := (item->>'area_closed')::numeric;
  historical_ref := (item->>'quoted_cents')::bigint;
  lot_count := cardinality(stock_ids);
  insert into public.deals(edition_id,company_id,status,total_cents,conditions,created_by)
  values(source.edition_id,company,'contratada',space_cents,item->>'payment_text',auth.uid()) returning id into sale;

  -- An equally sized share preserves the only known price (the sale total).
  -- Physical code order receives the remainder cent-by-cent.
  insert into public.deal_spaces(deal_id,space_id,price_cents)
  select sale,(lot->>'id')::uuid,space_cents/lot_count+case when pos<=space_cents%lot_count then 1 else 0 end
  from jsonb_array_elements(review->'inventory') with ordinality as lots(lot,pos);

  select case when count(lot->>'grossCents')=lot_count then sum((lot->>'grossCents')::bigint) end,
         case when count(lot->>'areaM2')=lot_count then sum((lot->>'areaM2')::numeric) end,
         jsonb_agg((lot-'status'-'activeDealId') || jsonb_build_object('agreedCents',ds.price_cents) order by pos)
  into stock_original,stock_area,inventory_quote
  from jsonb_array_elements(review->'inventory') with ordinality as lots(lot,pos)
  join public.deal_spaces ds on ds.deal_id=sale and ds.space_id=(lot->>'id')::uuid;

  insert into public.contracts(edition_id,deal_id,company_id,number,current_version,total_cents,created_by,deal_snapshot)
  values(source.edition_id,sale,company,item->>'contract_key',0,total_cents,auth.uid(),public.deal_snapshot(sale))
  returning id into contract;
  insert into public.contract_spaces(contract_id,space_id) select contract,unnest(stock_ids);

  insert into public.guided_sales(deal_id,edition_id,contract_id,company_id,created_by,idempotency_key,
    payload_fingerprint,quote,company_snapshot,payment,payment_schedule,origin)
  select sale,source.edition_id,contract,c.id,auth.uid(),source.id,source.id::text,
    jsonb_build_object('editionId',source.edition_id,'lots',inventory_quote,'areaM2',coalesce(closed_area,stock_area),
      'segmentKey',inventory_quote->0->>'segmentKey','grossCents',stock_original,'totalCents',space_cents),
    jsonb_build_object('id',c.id,'legalName',c.legal_name,'tradeName',c.trade_name,'taxId',c.tax_id),
    '{}','[]','historical' from public.companies c where c.id=company;
  insert into public.historical_sales(deal_id,edition_id,source_row_id,business_key,content_signature,
    closed_area_m2,quoted_cents,fees,condition_text,occupants)
  values(sale,source.edition_id,source.id,review->>'businessKey',review->'contentSignature',
    closed_area,historical_ref,coalesce(item->'fees','{}'),item->>'payment_text',review->'occupants');
  insert into public.deal_events(deal_id,to_status,note,actor)
  values(sale,'contratada','Venda histórica conciliada. Documento contratual pendente.',auth.uid());

  if item->>'area'='exterior' and closed_area=stock_area and (item->>'unit_cents')::bigint>0
      and historical_ref=round(stock_area*(item->>'unit_cents')::bigint) then
    insert into public.historical_external_reference_prices(edition_id,space_id,source_row_id,reference_cents)
    select source.edition_id,(lot->>'id')::uuid,source.id,round((lot->>'areaM2')::numeric*(item->>'unit_cents')::bigint)::bigint
    from jsonb_array_elements(inventory_quote) lot where lot->>'grossCents' is null
    on conflict do nothing;
  end if;

  update public.historical_sale_rows set deal_id=sale,applied_at=clock_timestamp() where id=source.id;
  if item->>'kind'='collective' then
    update public.historical_sale_rows set deal_id=sale where batch_id=source.batch_id
      and payload->>'kind'='occupancy' and payload->>'area'='p8';
  end if;
  return jsonb_build_object('status','importada','documentLinked',review->>'matchedDocument' is not null);
exception when unique_violation or serialization_failure then
  return jsonb_build_object('status','conflitante','reason','alteracao_concorrente');
end $$;

create function public.report_historical_sales(p_batch_id uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  perform public.require_historical_sales_admin();
  if not exists(select from public.historical_sale_batches b where b.id=p_batch_id
    and b.row_count=(select count(*) from public.historical_sale_rows r where r.batch_id=b.id)) then
    raise exception 'A preparação do arquivo está incompleta.' using errcode='22023';
  end if;
  return (with rows as materialized (
    select r.id,r.sheet,r.source_row,r.payload,public.review_historical_sale(r) as review
    from public.historical_sale_rows r where r.batch_id=p_batch_id
  ) select jsonb_build_object(
    'rows',(select jsonb_agg(jsonb_build_object('id',id,'sheet',sheet,'row',source_row,
      'status',review->>'status','reason',review->>'reason') order by sheet,source_row) from rows),
    'totals',(select jsonb_agg(to_jsonb(t) order by t.area,t.kind,t.status) from (
      select payload->>'area' area,payload->>'kind' kind,review->>'status' status,count(*) lines,
        sum(jsonb_array_length(payload->'lots')) lots,sum((payload->>'quoted_cents')::bigint) quoted_cents,
        sum((payload->>'sold_cents')::bigint) sold_cents,sum((payload->>'total_cents')::bigint) total_cents,
        count(*) filter(where review->>'matchedDocument' is not null or exists(select from public.historical_sales h
          join public.guided_sales g on g.deal_id=h.deal_id where h.source_row_id=rows.id
            and g.company_snapshot->>'taxId' is not null)) as validated_documents
      from rows group by 1,2,3
    ) t)
  ));
end $$;

create function public.get_historical_sale_pending(p_edition_id uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  perform public.require_guided_sales_admin();
  return (with latest as (
    select b.id from public.historical_sale_batches b where b.edition_id=p_edition_id
      and b.row_count=(select count(*) from public.historical_sale_rows r where r.batch_id=b.id)
    order by b.created_at desc,b.id desc limit 1
  ) select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'sheet',r.sheet,'row',r.source_row,
      'buyer',r.payload->>'buyer','reference',r.payload->>'reference','lots',r.payload->>'lot_text',
      'status',review.data->>'status','reason',review.data->>'reason') order by r.sheet,r.source_row),'[]')
    from latest join public.historical_sale_rows r on r.batch_id=latest.id
    cross join lateral (select public.review_historical_sale(r) data) review
    where review.data->>'status' in ('pendente','conflitante') or review.data->>'reason'='revisao_cadastral');
end $$;

revoke all on function public.sync_commercial_lot_claims(),public.require_historical_sales_admin(),
  public.historical_party_name(text),public.review_historical_sale(public.historical_sale_rows),
  public.stage_historical_sales(uuid,text,text,integer,jsonb,boolean),public.apply_historical_sale(uuid),
  public.report_historical_sales(uuid),public.get_historical_sale_pending(uuid) from public,anon,authenticated;
grant execute on function public.stage_historical_sales(uuid,text,text,integer,jsonb,boolean),
  public.apply_historical_sale(uuid),public.report_historical_sales(uuid) to authenticated,service_role;
grant execute on function public.get_historical_sale_pending(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
