-- The commercial contract stays gross. Only the finance RPC projects the net amount.
-- Installing this migration creates no schedules, receipts, discounts or customer data.
create table public.finance_schedule_log (
  id uuid primary key, edition_id uuid not null references public.editions,
  contract_id uuid unique not null references public.contracts,
  schedule jsonb not null, evidence text not null check(length(trim(evidence)) between 1 and 500),
  actor uuid not null, recorded_at timestamptz not null default now()
);
create table public.finance_receipt_log (
  id uuid primary key, edition_id uuid not null references public.editions,
  installment_id uuid not null references public.installments,
  payment_id uuid unique references public.payments,
  due_on date not null, paid_on date not null, gross_cents bigint not null check(gross_cents>0),
  previous_cents bigint not null check(previous_cents>=0),
  received_cents bigint not null check(received_cents>=0),
  discount_cents bigint not null check(discount_cents>=0),
  rule text not null, method text, note text, actor uuid not null, recorded_at timestamptz not null default now(),
  check((payment_id is null)=(received_cents=0)),
  check(previous_cents+received_cents+discount_cents<=gross_cents),
  check(discount_cents=0 or (paid_on<=due_on and discount_cents=round(gross_cents::numeric/10)
       and previous_cents+received_cents+discount_cents=gross_cents))
);
create unique index finance_one_discount on public.finance_receipt_log(installment_id) where discount_cents>0;
alter table public.finance_schedule_log enable row level security;
alter table public.finance_receipt_log enable row level security;
revoke all on public.finance_schedule_log,public.finance_receipt_log from public,anon,authenticated;
comment on column public.finance_receipt_log.rule is
  'Financeiro 2027 v1 · determinação do responsável de 21/12/2026. Pontualidade de 10% sobre parcela integral, inclusive taxas e PPCI. Sem acumulação.';
--> statement-breakpoint
-- One row per contract, including historical sales pending a document and off-map deals.
-- Never infer a historical benefit from a difference between table and agreed prices.
create view public.finance_contracts_v as
select c.id,c.edition_id,c.company_id,c.deal_id,c.number,c.status,c.total_cents,
  s.id is not null as confirmed,s.space_cents,s.fees,s.origin,s.condition_text,
  case when terms.matches then terms.fees end as agreed_fees,
  case when s.id is null or e.year<>2027 then 'outside'
       when s.quote->'discountApplication'->>'state'='applied' then 'applied'
       when not terms.matches or terms.discount_modality in ('cash_full','eligible_member')
         or s.quote->'discountApplication'->>'modality' in ('cash_full','eligible_member') then 'other'
       else 'full_installment_2027_v1' end as rule,
  least(coalesce(p.installment_limit,36),36) as max_count,
  p.first_document_due,p.last_document_due
from public.contracts c
join public.editions e on e.id=c.edition_id
join public.deals d on d.id=c.deal_id and d.edition_id=c.edition_id and not d.is_demo
left join public.commercial_sale_records_v s on s.edition_id=c.edition_id and s.contract_id=c.id and s.id=d.id
left join public.commercial_pricing_policies p on p.edition_id=c.edition_id and p.version=c.pricing_policy_version
left join lateral (
  select t.fees,t.discount_modality,
    t.company_id=c.company_id and t.space_ids=array(select cs.space_id from public.contract_spaces cs
      where cs.contract_id=c.id order by cs.space_id) as matches
  from public.commercial_contract_terms t
  where t.edition_id=c.edition_id and t.contract_id=c.id order by t.version desc limit 1
) terms on true;
revoke all on public.finance_contracts_v from public,anon,authenticated;

create function public.get_finance_ledger(p_edition_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  today date;
  contracts boolean := public.can_read('contratos');
  commercial boolean := public.can_read('comercial');
  companies boolean := public.can_read('empresas');
  units boolean := public.can_read('mapa') and commercial;
begin
  if auth.uid() is null or not public.can_read('financeiro') then
    raise exception 'Sem acesso ao Financeiro.' using errcode='42501'; end if;
  select (statement_timestamp() at time zone e.timezone)::date into today
    from public.editions e where e.id=p_edition_id and e.is_active and not e.is_historical;
  if not found then raise exception 'Selecione a edição ativa.' using errcode='22023'; end if;
  return (
    with scope as materialized (
      select c.* from public.finance_contracts_v c
      where c.edition_id=p_edition_id and guided_sales_security.entity_visible('contract',c.id)
        and ((contracts and c.confirmed) or exists(
          select from public.installments i where i.edition_id=c.edition_id and i.contract_id=c.id))
    ), composition as (
      select c.id,jsonb_agg(jsonb_build_object(
        'id',s.id,'code',coalesce(f.lot_code,s.code),'segment',f.segment_key,
        'sector',case when f.space_id is null then s.sector end,'allocatedCents',ds.price_cents
      ) order by f.segment_key,s.code,s.id) items
      from scope c join public.deal_spaces ds on ds.deal_id=c.deal_id
      join public.spaces s on s.id=ds.space_id and s.edition_id=c.edition_id
      left join public.commercial_lot_facts_v f on f.space_id=s.id and f.edition_id=s.edition_id
      where contracts and units and c.confirmed group by c.id
    ), payments as (
      select p.installment_id,jsonb_agg(jsonb_build_object(
        'id',p.id,'paidOn',p.paid_on,'amountCents',p.amount_cents,'method',p.method,'note',p.note,
        'createdAt',p.created_at,'createdBy',p.created_by
      ) order by p.paid_on,p.created_at,p.id) items
      from public.payments p join public.installments i on i.id=p.installment_id
      join scope c on i.contract_id=c.id and i.edition_id=c.edition_id group by p.installment_id
    ), installments as (
      select i.contract_id,sum(i.amount_cents) filter(where i.status<>'cancelada') as scheduled,
        jsonb_agg(jsonb_build_object(
          'id',i.id,'number',i.number,'dueOn',i.due_date,'amountCents',i.amount_cents,'status',i.status,
          'payments',coalesce(p.items,'[]'::jsonb),'discountCents',coalesce(l.discount_cents,0),
          'discountedOn',l.paid_on,'rule',l.rule
        ) order by i.number) items
      from scope c join public.installments i on i.contract_id=c.id and i.edition_id=c.edition_id
      left join payments p on p.installment_id=i.id
      left join public.finance_receipt_log l on l.installment_id=i.id and l.edition_id=c.edition_id and l.discount_cents>0
      group by i.contract_id
    )
    select jsonb_build_object('today',today,'contracts',coalesce(jsonb_agg(jsonb_build_object(
      'id',c.id,'number',case when contracts then c.number end,
      'company',case when companies and contracts and guided_sales_security.entity_visible('company',c.company_id)
        then coalesce(nullif(btrim(co.trade_name),''),co.legal_name) end,
      'kind',case when c.status='cancelado' then 'cancelled' when c.confirmed and contracts then 'sale' else 'other' end,
      'grossCents',case when contracts then c.total_cents else coalesce(i.scheduled,0) end,
      'rule',c.rule,'installments',coalesce(i.items,'[]'::jsonb),
      'units',case when contracts and units and c.confirmed then coalesce(u.items,'[]'::jsonb) end,'source',case when contracts then c.origin end,
      'spaceCents',case when contracts and commercial then c.space_cents end,
      'fees',case when contracts and commercial then c.fees end,
      'agreedFees',case when contracts and commercial then c.agreed_fees end,
      'condition',case when contracts and commercial then c.condition_text end,
      'scheduleEvidence',case when contracts then log.evidence end,
      'limits',case when contracts and c.confirmed then jsonb_build_object(
        'max',c.max_count,'start',c.first_document_due,'end',c.last_document_due) end
    ) order by c.id),'[]'::jsonb))
    from scope c join public.companies co on co.id=c.company_id
    left join composition u on u.id=c.id left join installments i on i.contract_id=c.id
    left join public.finance_schedule_log log on log.contract_id=c.id and log.edition_id=c.edition_id
  );
end $$;
revoke all on function public.get_finance_ledger(uuid) from public,anon;
grant execute on function public.get_finance_ledger(uuid) to authenticated;
--> statement-breakpoint
-- Historical sales may still be at document preparation. Only a confirmed sale with an
-- explicitly transcribed schedule may use the historical branch. No synthetic signature.
create function public.finance_schedule_sale(
  p_edition_id uuid,p_contract_id uuid,p_request_id uuid,p_schedule jsonb,p_evidence text
) returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  actor_id uuid := auth.uid();
  prior public.finance_schedule_log;
  sale public.finance_contracts_v;
  item jsonb;
  n integer := 0;
  total numeric := 0;
  due date;
  first_due date;
  last_due date;
  proof text := btrim(p_evidence);
begin
  if actor_id is null or not public.can_write('financeiro') or not public.can_read('contratos') then
    raise exception 'Sem permissão para lançar parcelas.' using errcode='42501'; end if;
  if p_request_id is null or nullif(proof,'') is null or length(proof)>500
     or jsonb_typeof(p_schedule) is distinct from 'array' then
    raise exception 'Confira a origem do cronograma.' using errcode='22023'; end if;
  perform from public.editions where id=p_edition_id and is_active and not is_historical for share;
  if not found then raise exception 'Edição inativa.' using errcode='22023'; end if;
  perform from public.contracts c where c.edition_id=p_edition_id and c.id=p_contract_id
    and guided_sales_security.entity_visible('contract',c.id) for update;
  if not found then raise exception 'Contrato indisponível.' using errcode='42501'; end if;
  select * into prior from public.finance_schedule_log where id=p_request_id;
  if found then
    if (prior.actor,prior.contract_id,prior.schedule,prior.evidence) is distinct from
       (actor_id,p_contract_id,p_schedule,proof) then
      raise exception 'Esta confirmação já foi usada.' using errcode='23505'; end if;
    return prior.id;
  end if;
  select * into sale from public.finance_contracts_v where id=p_contract_id and edition_id=p_edition_id and confirmed;
  if not found or exists(select from public.installments where contract_id=p_contract_id) then
    raise exception 'Venda ou parcelas alteradas. Atualize a tela.' using errcode='40001'; end if;
  if jsonb_array_length(p_schedule) not between 1 and sale.max_count then
    raise exception 'Quantidade de parcelas inválida.' using errcode='22023'; end if;
  for item in select * from jsonb_array_elements(p_schedule) loop
    n:=n+1;
    if jsonb_typeof(item->'amountCents') is distinct from 'number' or item->>'amountCents' !~ '^[1-9][0-9]{0,14}$'
       or coalesce(item->>'dueOn','') !~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Revise os vencimentos e valores.' using errcode='22023'; end if;
    due:=(item->>'dueOn')::date;
    if due<=last_due or due<sale.first_document_due or due>sale.last_document_due then
      raise exception 'Vencimentos devem seguir a ordem e o período da política.' using errcode='22023'; end if;
    first_due:=coalesce(first_due,due);
    last_due:=due;
    total:=total+(item->>'amountCents')::bigint;
  end loop;
  if total<>sale.total_cents then
    raise exception 'A soma deve fechar com o total original do contrato.' using errcode='22023'; end if;
  if sale.origin='historical' then
    insert into public.installments(edition_id,contract_id,number,due_date,amount_cents)
    select p_edition_id,p_contract_id,pos,(v->>'dueOn')::date,(v->>'amountCents')::bigint
      from jsonb_array_elements(p_schedule) with ordinality x(v,pos);
  else
    perform public.generate_installments(p_contract_id,n,first_due,1);
    if exists(select from jsonb_array_elements(p_schedule) with ordinality x(v,pos)
       join public.installments i on i.contract_id=p_contract_id and i.number=pos
       where i.amount_cents<>(v->>'amountCents')::bigint or i.due_date<>(v->>'dueOn')::date) then
      raise exception 'O parcelamento mudou. Confira a previsão.' using errcode='40001'; end if;
  end if;
  insert into public.finance_schedule_log(id,edition_id,contract_id,schedule,evidence,actor)
  values(p_request_id,p_edition_id,p_contract_id,p_schedule,proof,actor_id);
  return p_request_id;
end $$;
revoke all on function public.finance_schedule_sale(uuid,uuid,uuid,jsonb,text) from public,anon;
grant execute on function public.finance_schedule_sale(uuid,uuid,uuid,jsonb,text) to authenticated;
--> statement-breakpoint
-- Older clients call register_payment directly. Its gross limit must not reopen a settled
-- installment for the exact amount of the already granted discount.
create function public.finance_guard_receipt()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if exists(select from public.finance_receipt_log l where l.installment_id=new.installment_id and l.discount_cents>0)
  then raise exception 'Esta parcela já foi quitada.' using errcode='23505'; end if;
  return new;
end $$;
revoke all on function public.finance_guard_receipt() from public,anon,authenticated;
create trigger finance_guard_receipt before insert on public.payments
  for each row execute function public.finance_guard_receipt();

create function public.finance_receive_installment(
  p_edition_id uuid,p_installment_id uuid,p_request_id uuid,p_paid_on date,
  p_expected_paid bigint,p_received bigint,p_discount bigint,p_method text,p_note text
) returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  actor_id uuid := auth.uid();
  prior public.finance_receipt_log;
  sale public.finance_contracts_v;
  inst public.installments;
  contract uuid;
  today date;
  last_payment date;
  previous bigint;
  allowance bigint := 0;
  payment uuid;
  method text := nullif(btrim(p_method),'');
  note text := nullif(btrim(p_note),'');
begin
  if actor_id is null or not public.can_write('financeiro') then
    raise exception 'Sem permissão para registrar pagamentos.' using errcode='42501'; end if;
  select (statement_timestamp() at time zone e.timezone)::date into today from public.editions e
    where e.id=p_edition_id and e.is_active and not e.is_historical for share;
  if not found then raise exception 'Edição inativa.' using errcode='22023'; end if;
  if p_request_id is null or p_paid_on is null or not isfinite(p_paid_on) or p_paid_on>today or
     p_received is null or p_received<0 or p_discount is null or p_discount<0 or
     p_expected_paid is null or length(method)>60 or length(note)>300 then
    raise exception 'Revise a data efetiva e os dados do recebimento.' using errcode='22023'; end if;
  -- Lock the parent first, in the same order as cancellation and generation.
  select c.id into contract from public.contracts c join public.installments i
    on c.id=i.contract_id and c.edition_id=i.edition_id
    where c.edition_id=p_edition_id and i.id=p_installment_id
      and guided_sales_security.entity_visible('contract',c.id) for update of c;
  if not found then raise exception 'Parcela indisponível.' using errcode='42501'; end if;
  select * into strict inst from public.installments
    where id=p_installment_id and contract_id=contract and edition_id=p_edition_id for update;
  select * into prior from public.finance_receipt_log where id=p_request_id;
  if found then
    if (prior.actor,prior.installment_id,prior.paid_on,prior.previous_cents,prior.received_cents,prior.discount_cents,prior.method,prior.note)
      is distinct from (actor_id,p_installment_id,p_paid_on,p_expected_paid,p_received,p_discount,method,note) then
      raise exception 'Esta confirmação já foi usada.' using errcode='23505'; end if;
    return prior.id;
  end if;
  select * into sale from public.finance_contracts_v where id=contract and edition_id=p_edition_id;
  if not found or sale.status='cancelado' or inst.status<>'aberta'
     or (not sale.confirmed and sale.status not in ('emitido','assinado')) then
    raise exception 'Pagamento indisponível. Revise a situação desta parcela.' using errcode='40001'; end if;
  select coalesce(sum(amount_cents),0),max(paid_on) into previous,last_payment
    from public.payments where installment_id=inst.id;
  if previous is distinct from p_expected_paid then
    raise exception 'O saldo mudou. Confira os pagamentos.' using errcode='40001'; end if;
  if last_payment>p_paid_on then raise exception 'A data antecede o último recebimento.' using errcode='22023'; end if;
  if sale.rule='full_installment_2027_v1' and p_paid_on<=inst.due_date then
    allowance:=round(inst.amount_cents::numeric/10)::bigint;
  end if;
  -- A partial receipt never grants part of the benefit. Only the final receipt can unlock
  -- it, and only if all payments were on time. An old partial exactly at net needs no new cash.
  if (p_discount=0 and p_received>0 and previous+p_received<inst.amount_cents-allowance) then
    null;
  elsif p_discount<>allowance or previous+p_received+p_discount<>inst.amount_cents
    or (p_received=0 and p_discount=0) then
    raise exception 'Valor ou desconto divergente. Confira a baixa.' using errcode='22023';
  end if;
  if p_received>0 then
    payment:=public.register_payment(inst.id,p_received,p_paid_on,method,note,'finance:'||p_request_id::text);
    if not exists(select from public.payments p where p.id=payment and p.installment_id=inst.id
      and p.created_by=actor_id and p.amount_cents=p_received and p.paid_on=p_paid_on)
      or (select sum(amount_cents) from public.payments where installment_id=inst.id)<>previous+p_received then
      raise exception 'Recebimento divergente. Atualize a tela.' using errcode='40001'; end if;
  end if;
  insert into public.finance_receipt_log(id,edition_id,installment_id,payment_id,due_on,paid_on,
    gross_cents,previous_cents,received_cents,discount_cents,rule,method,note,actor)
  values(p_request_id,p_edition_id,inst.id,payment,inst.due_date,p_paid_on,
    inst.amount_cents,previous,p_received,p_discount,sale.rule,method,note,actor_id);
  if p_discount>0 then update public.installments set status='paga' where id=inst.id; end if;
  return p_request_id;
end $$;
revoke all on function public.finance_receive_installment(uuid,uuid,uuid,date,bigint,bigint,bigint,text,text) from public,anon;
grant execute on function public.finance_receive_installment(uuid,uuid,uuid,date,bigint,bigint,bigint,text,text) to authenticated;
