-- Composição do recorte e bases de cálculo. Um contrato misto só entra por inteiro
-- no consolidado. As taxas e baixas sem atribuição ficam fora do segmento.
create or replace function public.get_commercial_details(p_edition_id uuid,p_segment text default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  v_lots jsonb;
  v_scope uuid[];
  v_sales jsonb;
  v_events jsonb;
  v_totals jsonb;
  v_financial boolean := public.can_read('financeiro');
  v_contracts boolean := public.can_read('contratos');
  v_companies boolean := public.can_read('empresas');
begin
  perform public.require_guided_sales_admin();
  v_lots := public.get_commercial_lots(p_edition_id,p_segment);
  -- A própria projeção autorizada define a interseção com o inventário.
  -- Materializar só os IDs evita recalcular toda a política de preço por venda.
  select coalesce(array_agg((item->>'id')::uuid),'{}'::uuid[]) into v_scope
    from jsonb_array_elements(v_lots) item;

  -- Mesmo no consolidado, só contar eventos de unidades do inventário comercial.
  select coalesce(jsonb_agg(to_jsonb(ev) order by ev.date),'[]') into v_events from (
    select (de.created_at at time zone e.timezone)::date as date,
      count(distinct ds.space_id) filter (where de.to_status='contratada' and gs.origin is distinct from 'historical') as signed,
      count(distinct ds.space_id) filter (where de.from_status='contratada' and de.to_status='cancelada') as cancelled
    from public.editions e join public.deals d on d.edition_id=e.id and not d.is_demo
    join public.deal_events de on de.deal_id=d.id
    join public.deal_spaces ds on ds.deal_id=d.id
    left join public.guided_sales gs on gs.deal_id=d.id
    where e.id=p_edition_id and ds.space_id=any(v_scope)
      and ((de.to_status='contratada' and gs.origin is distinct from 'historical') or (de.from_status='contratada' and de.to_status='cancelada'))
    group by 1
  ) ev;

  -- Uma passagem sobre os vínculos da edição. Uma unidade fora do inventário
  -- conta no contrato completo e impede atribuir taxas a um segmento parcial.
  with members as materialized (
    select ds.deal_id,
      count(*) filter (where p_segment is null or s.space_id is not null) lot_count,
      sum(ds.price_cents) filter (where p_segment is null or s.space_id is not null)::bigint attributed_cents,
      p_segment is null or bool_and(s.space_id is not null) as complete_scope
    from public.deals d join public.deal_spaces ds on ds.deal_id=d.id
    left join unnest(v_scope) s(space_id) on s.space_id=ds.space_id
    where d.edition_id=p_edition_id and not d.is_demo
    group by ds.deal_id
  ), sales as materialized (
    select s.id,s.company_id,s.contract_cents,s.space_cents,s.origin,s.occupants,
      s.number,s.signature_document_id,s.contract_status,
      m.lot_count,m.attributed_cents,m.complete_scope
    from public.commercial_sale_records_v s join members m on m.deal_id=s.id
    where s.edition_id=p_edition_id and m.lot_count>0
  ), totals as (
    select count(*) count,
      sum(case when complete_scope then contract_cents else attributed_cents end) contracted,
      sum(case when complete_scope then space_cents else attributed_cents end) spaces,
      sum(contract_cents-space_cents) filter(where complete_scope) fees,
      count(*) filter(where not complete_scope) unallocated
    from sales
  ), negotiations as (
    select d.id,m.attributed_cents as cents
    from public.deals d join members m on m.deal_id=d.id
    where v_financial and m.lot_count>0 and d.status in ('proposta','negociacao','reservada')
  ), receipts as (
    select i.id,i.amount_cents,i.status,sum(p.amount_cents) as paid,count(p.id) payment_count
    from public.installments i join public.contracts c on c.id=i.contract_id and c.edition_id=i.edition_id
    join public.deals d on d.id=c.deal_id and d.edition_id=c.edition_id and not d.is_demo
    left join public.payments p on p.installment_id=i.id
    where v_financial and v_contracts and i.edition_id=p_edition_id and
      (p_segment is null or (exists(select from public.contract_spaces cs where cs.contract_id=c.id)
        and not exists(select from public.contract_spaces cs
          where cs.contract_id=c.id and not cs.space_id=any(v_scope))))
    group by i.id
  )
  select (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'lotCount',s.lot_count,
          'origin',s.origin,'completeScope',s.complete_scope,
          'collective',case when v_companies and jsonb_typeof(s.occupants)='array' then jsonb_array_length(s.occupants)>1 else false end,
          'contractNumber',case when v_contracts then s.number end,
          'documentState',public.commercial_sale_document_state(s.id,s.signature_document_id,s.contract_status),
          'companyName',case when v_companies then coalesce(nullif(c.trade_name,''),c.legal_name) end) ||
        case when v_financial and v_contracts then jsonb_build_object(
          'attributedCents',s.attributed_cents,
          'contractCents',case when s.complete_scope then s.contract_cents else s.attributed_cents end) else '{}' end
      order by s.number,s.id),'[]') from sales s left join public.companies c on c.id=s.company_id),
    case when v_financial then jsonb_build_object('contractedCents',case when v_contracts then totals.contracted end,
      'spaceCents',totals.spaces,'feesCents',case when v_contracts then totals.fees end,
      'negotiatingCents',(select sum(cents) from negotiations),'receivedCents',(select sum(paid) from receipts),
      'openCents',(select sum(greatest(amount_cents-coalesce(paid,0),0)) from receipts where status='aberta'),
      'negotiationCount',(select count(*) from negotiations),
      'mixedDealsExcluded',totals.unallocated) ||
      case when v_contracts then jsonb_build_object(
        'installmentCount',(select count(*) from receipts),
        'openInstallmentCount',(select count(*) from receipts where status='aberta'),
        'paymentCount',(select coalesce(sum(payment_count),0) from receipts)) else '{}' end end into v_sales,v_totals from totals;
  return jsonb_build_object('lots',v_lots,'events',v_events,'totals',v_totals,'sales',v_sales);
end $$;
