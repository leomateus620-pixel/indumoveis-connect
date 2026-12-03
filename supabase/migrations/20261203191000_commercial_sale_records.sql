begin;

create view public.commercial_sale_records_v as
select d.id,d.edition_id,d.company_id,d.status,c.id as contract_id,c.number,c.status as contract_status,
  d.total_cents as space_cents,c.total_cents as contract_cents,g.origin,
  g.signature_document_id,g.signed_at,g.quote,h.closed_area_m2,h.quoted_cents,h.fees,h.occupants,
  coalesce(h.condition_text,d.conditions) as condition_text,
  array(select distinct f.segment_key from public.deal_spaces ds
    left join public.commercial_lot_facts_v f on f.space_id=ds.space_id and f.edition_id=d.edition_id
    where ds.deal_id=d.id order by f.segment_key) as segments
from public.deals d join public.contracts c on c.deal_id=d.id and c.edition_id=d.edition_id and c.status<>'cancelado'
left join public.guided_sales g on g.deal_id=d.id
left join public.historical_sales h on h.deal_id=d.id
where not d.is_demo and d.status='contratada'
  and (h.deal_id is not null or (c.status='assinado' and c.signed_at is not null));
revoke all on public.commercial_sale_records_v from public,anon,authenticated;

create function public.commercial_sale_document_state(p_deal_id uuid,p_document_id uuid,p_status contract_status) returns text
language sql stable set search_path=pg_catalog,public as $$
  select case when p_document_id is not null then 'attested'
    when p_status='assinado' then 'signed'
    when exists(select from public.guided_sale_attachments where deal_id=p_deal_id) then 'document_review'
    else 'pending_document' end
$$;

create function public.get_commercial_sale(p_edition_id uuid,p_deal_id uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  sale public.commercial_sale_records_v;
  inventory jsonb;
  area_m2 numeric;
  stock_cents bigint;
  name text;
  v_financial boolean := public.can_read('financeiro');
begin
  perform public.require_guided_sales_admin();
  perform public.require_commercial_scope(p_edition_id,null);
  select * into sale from public.commercial_sale_records_v where edition_id=p_edition_id and id=p_deal_id;
  if not found then return null; end if;
  if public.can_read('empresas') then
    select coalesce(nullif(c.trade_name,''),c.legal_name) into name from public.companies c where c.id=sale.company_id;
  end if;
  select jsonb_agg(jsonb_build_object('id',ds.space_id,'segmentKey',f.segment_key,
      'code',coalesce(f.lot_code,s.code)) || case when v_financial then jsonb_build_object(
      'referenceCents',rp.reference_cents,'originalCents',f.gross_cents,'allocatedCents',ds.price_cents) else '{}' end
      order by f.segment_key,length(coalesce(f.lot_code,s.code)),coalesce(f.lot_code,s.code),ds.space_id),
    case when count(f.area_m2)=count(*) then sum(f.area_m2) end,
    case when count(coalesce(f.gross_cents,rp.reference_cents))=count(*) then sum(coalesce(f.gross_cents,rp.reference_cents)) end
  into inventory,area_m2,stock_cents
  from public.deal_spaces ds join public.spaces s on s.id=ds.space_id
  left join public.commercial_lot_facts_v f on f.space_id=s.id and f.edition_id=s.edition_id
  left join public.historical_external_reference_prices rp on rp.space_id=s.id and rp.edition_id=s.edition_id
  where ds.deal_id=sale.id;

  return jsonb_build_object('id',sale.id,'companyId',case when name is not null then sale.company_id end,
    'companyName',name,'contractId',case when public.can_read('contratos') then sale.contract_id end,
    'contractNumber',case when public.can_read('contratos') then sale.number end,
    'origin',sale.origin,'documentState',public.commercial_sale_document_state(sale.id,sale.signature_document_id,sale.contract_status),
    'lots',coalesce(inventory,'[]'),'occupants',case when public.can_read('empresas') then sale.occupants end,
    'areaM2',coalesce(sale.closed_area_m2,(sale.quote->>'areaM2')::numeric,area_m2)) ||
    case when v_financial then jsonb_build_object('spaceCents',sale.space_cents,'feesCents',sale.contract_cents-sale.space_cents,
      'contractCents',sale.contract_cents,'fees',sale.fees,'quotedCents',sale.quoted_cents,
      'originalCents',coalesce((sale.quote->>'grossCents')::bigint,stock_cents),
      'conditionText',case when public.can_read('contratos') then sale.condition_text end) else '{}' end;
end $$;

create or replace function public.get_commercial_details(p_edition_id uuid,p_segment text default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  v_lots jsonb;
  v_sales jsonb;
  v_events jsonb;
  v_totals jsonb;
  v_financial boolean := public.can_read('financeiro');
  v_contracts boolean := public.can_read('contratos');
  v_companies boolean := public.can_read('empresas');
begin
  perform public.require_guided_sales_admin();
  v_lots := public.get_commercial_lots(p_edition_id,p_segment);
  -- Actual signing transitions remain separate from entry of historical sales.
  select coalesce(jsonb_agg(to_jsonb(ev) order by ev.date),'[]') into v_events from (
    select (de.created_at at time zone e.timezone)::date as date,
      count(distinct f.space_id) filter (where de.to_status='contratada' and gs.origin is distinct from 'historical') as signed,
      count(distinct f.space_id) filter (where de.from_status='contratada' and de.to_status='cancelada') as cancelled
    from public.editions e join public.deals d on d.edition_id=e.id and not d.is_demo
    join public.deal_events de on de.deal_id=d.id
    join public.deal_spaces ds on ds.deal_id=d.id
    join public.commercial_lot_facts_v f on f.space_id=ds.space_id and f.edition_id=e.id
    left join public.guided_sales gs on gs.deal_id=d.id
    where e.id=p_edition_id and (p_segment is null or f.segment_key=p_segment)
      and ((de.to_status='contratada' and gs.origin is distinct from 'historical') or de.from_status='contratada')
    group by 1
  ) ev;

  with sales as materialized (
    select s.*,member.lot_count,member.attributed_cents,
      p_segment is null or s.segments=array[p_segment] as complete_scope
    from public.commercial_sale_records_v s
    cross join lateral (
      select count(*) lot_count, sum(ds.price_cents)::bigint attributed_cents
      from public.deal_spaces ds left join public.commercial_lot_facts_v f
        on f.space_id=ds.space_id and f.edition_id=s.edition_id
      where ds.deal_id=s.id and (p_segment is null or f.segment_key=p_segment)
    ) member
    where s.edition_id=p_edition_id and member.lot_count>0
  ), totals as (
    select count(*) count,
      sum(case when complete_scope then contract_cents else attributed_cents end) contracted,
      sum(case when complete_scope then space_cents else attributed_cents end) spaces,
      sum(contract_cents-space_cents) filter(where complete_scope) fees,
      count(*) filter(where not complete_scope) unallocated
    from sales
  ), negotiations as (
    select d.id,sum(ds.price_cents) cents
    from public.deals d join public.deal_spaces ds on ds.deal_id=d.id
    left join public.commercial_lot_facts_v f on f.space_id=ds.space_id and f.edition_id=d.edition_id
    where v_financial and d.edition_id=p_edition_id and not d.is_demo
      and d.status in ('proposta','negociacao','reservada') and (p_segment is null or f.segment_key=p_segment)
    group by d.id
  ), receipts as (
    select i.id,i.amount_cents,i.status,sum(p.amount_cents) as paid
    from public.installments i join public.contracts c on c.id=i.contract_id
    join public.deals d on d.id=c.deal_id and not d.is_demo
    left join public.payments p on p.installment_id=i.id
    where v_financial and v_contracts and i.edition_id=p_edition_id and
      (p_segment is null or (exists(select from public.contract_spaces cs where cs.contract_id=c.id)
        and not exists(select from public.contract_spaces cs left join public.commercial_lot_facts_v f
          on f.space_id=cs.space_id and f.edition_id=c.edition_id
          where cs.contract_id=c.id and f.segment_key is distinct from p_segment)))
    group by i.id
  )
  select (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'lotCount',s.lot_count,
          'contractNumber',case when v_contracts then s.number end,
          'documentState',public.commercial_sale_document_state(s.id,s.signature_document_id,s.contract_status),
          'companyName',case when v_companies then coalesce(nullif(c.trade_name,''),c.legal_name) end) ||
        case when v_financial and v_contracts then jsonb_build_object(
          'contractCents',case when s.complete_scope then s.contract_cents else s.attributed_cents end) else '{}' end
      order by s.number,s.id),'[]') from sales s left join public.companies c on c.id=s.company_id),
    case when v_financial then jsonb_build_object('contractedCents',case when v_contracts then totals.contracted end,
      'spaceCents',totals.spaces,'feesCents',case when v_contracts then totals.fees end,
      'negotiatingCents',(select sum(cents) from negotiations),'receivedCents',(select sum(paid) from receipts),
      'openCents',(select sum(greatest(amount_cents-coalesce(paid,0),0)) from receipts where status='aberta'),
      'mixedDealsExcluded',totals.unallocated) end into v_sales,v_totals from totals;
  return jsonb_build_object('lots',v_lots,'events',v_events,'totals',v_totals,'sales',v_sales);
end $$;

create or replace function public.get_commercial_lots(p_edition_id uuid,p_segment text default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  v_admin boolean := public.has_role(auth.uid(),'admin');
  v_financial boolean := v_admin and public.can_read('financeiro');
  v_companies boolean := v_admin and public.can_read('empresas');
begin
  perform public.require_commercial_scope(p_edition_id,p_segment);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
        'id',f.space_id,'segmentKey',f.segment_key,'code',f.lot_code,
        'environmentId',f.environment_id,'geometryId',f.geometry_id,'areaM2',f.area_m2,
        'areaPending',f.area_pending,'status',case when v_admin or f.commercial_status='disponivel' then f.commercial_status else 'indisponivel' end,
        'pricingState',case when v_admin then f.pricing_state else 'no_tariff' end,'cornerState',case when v_admin then f.corner_state end,
        'deal',case when d.id is not null then jsonb_build_object('id',d.id,'status',d.status) ||
          case when v_companies then jsonb_build_object('companyName',c.trade_name) else '{}' end ||
          case when v_financial then jsonb_build_object('spacePriceCents',ds.price_cents) else '{}' end end
      ) || case when v_financial then jsonb_build_object(
        'tariffCents',f.tariff_cents,'grossCents',f.gross_cents,'referenceCents',rp.reference_cents,
        'pricingBasis',f.pricing_basis,'priceSource',f.price_source,
        'policyVersion',f.policy_version,'policySource',f.policy_source) else '{}' end
      order by f.pavilion_number nulls last,f.segment_key,length(f.lot_code),f.lot_code,f.space_id),'[]')
    from public.commercial_lot_facts_v f
    left join public.deals d on v_admin and d.id=f.active_deal_id and d.edition_id=f.edition_id
    left join public.deal_spaces ds on v_financial and ds.deal_id=d.id and ds.space_id=f.space_id
    left join public.companies c on v_companies and c.id=d.company_id
    left join public.historical_external_reference_prices rp on v_financial and rp.space_id=f.space_id and rp.edition_id=f.edition_id
    where f.edition_id=p_edition_id and (p_segment is null or f.segment_key=p_segment)
  );
end $$;

alter table public.historical_sales add column actual_signed_on date;
alter function public.get_guided_sale(uuid) rename to get_guided_sale_core;
revoke all on function public.get_guided_sale_core(uuid) from public,anon,authenticated;
create function public.get_guided_sale(p_deal_id uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb := public.get_guided_sale_core(p_deal_id);
begin
  if result is null then return null; end if;
  return result || (select jsonb_build_object('origin',origin) || case when origin='historical' then
    jsonb_build_object('payment',null,'createdAt',created_at,'actualSignedOn',h.actual_signed_on) else '{}' end
    from public.guided_sales g left join public.historical_sales h on h.deal_id=g.deal_id where g.deal_id=p_deal_id);
end $$;

create function public.attest_historical_sale(p_deal_id uuid,p_attachment_id uuid,p_signed_on date,p_note text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  actor uuid := public.require_guided_sales_admin();
  sale public.guided_sales;
  edition uuid;
  document_id uuid;
  reviewed_at timestamptz := clock_timestamp();
  note text := nullif(btrim(p_note),'');
begin
  select edition_id into edition from public.guided_sales where deal_id=p_deal_id and origin='historical';
  perform public.lock_guided_sale_edition(edition);
  select * into sale from public.guided_sales where deal_id=p_deal_id and origin='historical' for update;
  if not found or not exists(select from public.deals where id=p_deal_id and status='contratada')
    or note is null or length(note)>1000 or p_signed_on is null
    or p_signed_on>(select (reviewed_at at time zone timezone)::date from public.editions where id=edition) then
    raise exception 'Informe a data e a evidência da assinatura do contrato histórico.' using errcode='22023';
  end if;
  if sale.signed_at is not null then
    if sale.signed_by=actor and sale.signature_note=note and exists(select from public.historical_sales
      where deal_id=p_deal_id and actual_signed_on=p_signed_on) and (p_attachment_id is null or exists(
        select from public.guided_sale_attachments a join public.documents d on d.root_id=a.document_id
        where a.document_id=p_attachment_id and a.deal_id=p_deal_id and d.id=sale.signature_document_id)) then
      return public.guided_sale_result(p_deal_id);
    end if;
    raise exception 'Esta venda já tem assinatura registrada.' using errcode='23505';
  end if;
  if p_attachment_id is not null then perform public.attach_guided_sale_contract(p_deal_id,p_attachment_id); end if;
  select d.id into document_id from public.guided_sale_attachments a
    join public.documents root on root.id=a.document_id
    join public.documents d on d.root_id=root.id and d.is_current
    join storage.objects o on o.bucket_id='documents' and o.name=d.storage_path
    where a.deal_id=p_deal_id and d.status='ativo' and d.mime_type='application/pdf'
      and (p_attachment_id is null or a.document_id=p_attachment_id)
    order by a.attached_at desc,a.document_id desc limit 1 for share of root,d;
  if document_id is null then raise exception 'Anexe o PDF assinado para registrar a conferência.' using errcode='22023'; end if;

  update public.guided_sales set signed_at=reviewed_at,signed_by=actor,signature_note=note,
    signature_document_id=document_id where deal_id=p_deal_id;
  update public.historical_sales set actual_signed_on=p_signed_on where deal_id=p_deal_id;
  update public.contracts set status='assinado',signed_at=reviewed_at,signature_note=note where id=sale.contract_id;
  return public.guided_sale_result(p_deal_id);
end $$;

revoke all on function public.commercial_sale_document_state(uuid,uuid,contract_status),
  public.get_commercial_sale(uuid,uuid),public.get_guided_sale(uuid),public.attest_historical_sale(uuid,uuid,date,text)
  from public,anon,authenticated;
grant execute on function public.get_commercial_sale(uuid,uuid),public.get_guided_sale(uuid),
  public.attest_historical_sale(uuid,uuid,date,text) to authenticated;
notify pgrst,'reload schema';
commit;
