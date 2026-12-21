-- Operational changes are separate from this schema migration. No workbook amounts here.
-- An independently approved corner tariff need not imply a regular tariff.
alter table public.commercial_pricing_rules
  drop constraint commercial_pricing_rules_check1,
  add constraint commercial_corner_requires_range check (corner_cents is null or lot_range is not null);

create table public.commercial_hold_resolutions (
  edition_id uuid not null, space_id uuid not null, policy_version integer not null,
  geometry_sha256 text not null, cause text not null check(cause in ('area','corner')),
  evidence text not null check(length(trim(evidence))>0),
  approved_by uuid not null, approved_at timestamptz not null default now(),
  primary key(edition_id,space_id,policy_version,geometry_sha256,cause),
  foreign key(edition_id,space_id) references public.commercial_external_space_links(edition_id,space_id),
  foreign key(edition_id,policy_version) references public.commercial_pricing_policies
);
alter table public.commercial_hold_resolutions enable row level security;
revoke all on public.commercial_hold_resolutions from public,anon,authenticated,service_role;

-- One hold per unit and cause. A prior listed corner retains its table, but a new charge
-- requires evidence of commercial scope, independently of the physical review.
create view public.commercial_price_gates_v as
select l.edition_id,l.space_id,l.lot_number,p.version,
  l.lot_number in (41,42) and a.space_id is null as area_issue,
  l.lot_number in (9,36,37,42) and c.space_id is null as corner_issue,
  c.space_id is null and r.segment_key='external' as charge_issue,
  'Conciliação 2027 · determinação do responsável, §§ 3–4 · política p. 2'::text as evidence
from public.commercial_external_space_links l
join public.editions e on e.id=l.edition_id and e.year=2027
join public.commercial_external_geometry g using(edition_id,lot_number)
join lateral (select version from public.commercial_pricing_policies where edition_id=l.edition_id
              order by version desc limit 1) p on true
left join lateral (select min(segment_key) segment_key from public.commercial_pricing_rules
  where edition_id=l.edition_id and policy_version=p.version and l.lot_number <@ lot_range
  having count(*)=1) r on true
left join public.commercial_hold_resolutions a on (a.edition_id,a.space_id,a.policy_version,a.geometry_sha256,a.cause)
  =(l.edition_id,l.space_id,p.version,g.source_sha256,'area')
left join public.commercial_hold_resolutions c on (c.edition_id,c.space_id,c.policy_version,c.geometry_sha256,c.cause)
  =(l.edition_id,l.space_id,p.version,g.source_sha256,'corner')
where l.lot_number between 1 and 68;
revoke all on public.commercial_price_gates_v from public,anon,authenticated;

-- Unassigned or overlapping worksheet lines, never sellable inventory.
create table public.commercial_control_evidence (
  edition_id uuid not null references public.editions, source_sha256 text not null check(source_sha256 ~ '^[0-9a-f]{64}$'),
  source_name text not null,sheet text not null,source_row integer not null check(source_row>0),source_code text not null,
  area_m2 numeric not null check(area_m2>0),rate_cents bigint not null check(rate_cents>0),quoted_cents bigint,
  formula text, kind text not null check(kind in ('unlinked','overlap')),
  plan_sha256 text not null,plan_revision_id uuid,space_ids uuid[] not null,
  batch uuid not null,recorded_by name not null default session_user,recorded_at timestamptz not null default now(),
  primary key(edition_id,source_sha256,sheet,source_row),
  foreign key(plan_revision_id,edition_id) references public.pavilion_plan_revisions(id,edition_id),
  check((kind='unlinked' and cardinality(space_ids)=0 and quoted_cents is null and plan_revision_id is null)
     or (kind='overlap' and cardinality(space_ids)>0 and quoted_cents is not null and plan_revision_id is not null
         and quoted_cents=round(area_m2*rate_cents)))
);
alter table public.commercial_control_evidence enable row level security;
revoke all on public.commercial_control_evidence from public,anon,authenticated,service_role;
--> statement-breakpoint
create or replace view public.commercial_inventory_v as
with inventory as (
  select s.edition_id, s.id as space_id, e.pavilion_number::integer as pavilion_number,
    e.code as lot_code, e.id as environment_id, r.id as plan_revision_id, null::text as geometry_id,
    null::integer as external_number, null::text as corner_state,
    coalesce(v.declared_area_m2, nullif(greatest(s.area_m2, 0), 0)) as area_m2,
    g.validation_state = 'pending' as assignment_pending
  from public.pavilion_plan_revisions r
  join public.pavilion_environment_revisions v on v.edition_id = r.edition_id and v.revision_id = r.id
  join public.pavilion_environments e on e.edition_id = v.edition_id and e.id = v.environment_id
    and e.pavilion_number = r.pavilion_number and e.kind = 'commercial'
  join public.spaces s on s.edition_id = e.edition_id and s.id = e.space_id and not s.is_demo
  left join lateral (
    select p.version from public.commercial_pricing_policies p
    where p.edition_id = s.edition_id order by p.version desc limit 1
  ) policy on true
  left join public.commercial_area_assignments a on a.edition_id = s.edition_id and a.space_id = s.id
    and a.policy_version = policy.version
  left join public.commercial_area_groups g on g.edition_id = a.edition_id and g.policy_version = a.policy_version
    and g.group_key = a.group_key
  where r.is_current

  union all

  select s.edition_id, s.id, null::integer, lpad(x.lot_number::text, 2, '0'), null::text, null::uuid,
    x.geometry_id, x.lot_number, coalesce(review.classification, x.observed_classification),
    case when x.declared_area_m2 = s.area_m2 then x.declared_area_m2 end, false
  from public.commercial_external_space_links l
  join public.spaces s on s.edition_id = l.edition_id and s.id = l.space_id and not s.is_demo
  join public.commercial_external_geometry x on x.edition_id = l.edition_id and x.lot_number = l.lot_number
  left join lateral (
    select r.classification from public.commercial_corner_reviews r
    where r.edition_id = x.edition_id and r.lot_number = x.lot_number
    order by r.revision desc limit 1
  ) review on true
  where not exists (
    select 1 from public.pavilion_environments e where e.edition_id = l.edition_id and e.space_id = l.space_id
  )
), rates as (
  select i.*, policy.version as policy_version, policy.source_name as policy_source,
    fixed.amount_cents as fixed_cents,
    case when fixed.space_id is not null then 'fixed' else 'per_m2' end as pricing_basis,
    jsonb_build_object('name', coalesce(fixed.source_name, policy.source_name),
      'sha256', coalesce(fixed.source_sha256, policy.source_sha256), 'page', fixed.source_page) as price_source,
    coalesce(rule.segment_key, case when i.external_number is null then 'p' || i.pavilion_number
      when i.external_number between 43 and 50 or i.external_number between 58 and 65 then 'automobile'
      else 'external' end) as segment_key,
    case
      when hold.area_issue then 'area_conflict'
      when hold.corner_issue and i.corner_state = 'corner' then 'scope_pending'
      when fixed.space_id is not null then
        case when i.assignment_pending is true or i.area_m2 is null then 'area_pending' else 'priced' end
      when (case when i.corner_state = 'corner' then rule.corner_cents else rule.regular_cents end) is null then 'no_tariff'
      when i.assignment_pending is true or i.area_m2 is null then 'area_pending'
      when i.external_number is not null and i.corner_state = 'pending' then 'corner_pending'
      else 'priced'
    end as pricing_state,
    case
      when fixed.space_id is not null then null
      when hold.area_issue or (hold.corner_issue and i.corner_state = 'corner') then null
      when i.assignment_pending is true or i.area_m2 is null then null
      when i.external_number is not null and i.corner_state = 'pending' then null
      when i.external_number is not null and i.corner_state = 'corner' then rule.corner_cents
      else rule.regular_cents
    end as tariff_cents
  from inventory i
  left join public.commercial_price_gates_v hold on hold.edition_id=i.edition_id and hold.space_id=i.space_id
  left join lateral (
    select p.version, p.source_name, p.source_sha256 from public.commercial_pricing_policies p
    where p.edition_id = i.edition_id order by p.version desc limit 1
  ) policy on true
  left join public.commercial_fixed_prices fixed on fixed.edition_id = i.edition_id
    and fixed.policy_version = policy.version and fixed.space_id = i.space_id
  left join lateral (
    select r.*,count(*) over () as matches from public.commercial_pricing_rules r
    where r.edition_id = i.edition_id and r.policy_version = policy.version
      and (r.pavilion_number = i.pavilion_number or r.lot_range @> i.external_number)
    order by r.rule_key limit 1
  ) rule on rule.matches=1
)
select edition_id, space_id, pavilion_number, segment_key, lot_code, geometry_id, area_m2,
  (area_m2 is null or assignment_pending is true) as area_pending,
  tariff_cents, case when fixed_cents is not null then
    case when pricing_state = 'priced' then fixed_cents end
    else public.commercial_gross_cents(area_m2, tariff_cents) end as gross_cents,
  pricing_state, corner_state, environment_id, plan_revision_id, policy_version, policy_source, pricing_basis, price_source
from rates;
--> statement-breakpoint
-- Central gate used by the older negotiation editor, the guided preview and its save.
create function public.commercial_sale_block(ed uuid,sid uuid,classification text,state text,gross bigint)
returns text language sql stable set search_path=pg_catalog,public as $$
  select case
    when state is distinct from 'priced' or gross is null or gross<=0 then coalesce(state,'no_tariff')
    when classification='corner' and exists(select from public.commercial_price_gates_v
      where edition_id=ed and space_id=sid and charge_issue) then 'charge_pending'
    when classification='corner' and not exists(select from public.commercial_corner_reviews r
      join public.commercial_external_space_links l using(edition_id,lot_number)
      where l.edition_id=ed and l.space_id=sid) then 'review_pending'
  end
$$;
revoke all on function public.commercial_sale_block(uuid,uuid,text,text,bigint) from public,anon,authenticated;
--> statement-breakpoint
-- Validate the entire source key and every ordered link before projecting a row.
create view public.commercial_checked_quotes_v as
with links as (
  select q.*,k.n,k.sid,k.pos,l.space_id linked,
    count(*) over(partition by q.edition_id,k.sid) id_count,
    count(*) over(partition by q.edition_id,k.n) number_count
  from public.external_control_quotes q cross join lateral
    unnest(q.lot_numbers,q.space_ids) with ordinality k(n,sid,pos)
  left join public.commercial_external_space_links l on l.edition_id=q.edition_id and l.lot_number=k.n
)
select links.*,bool_and(id_count=1 and number_count=1 and sid is not null and linked is not distinct from sid
  and sheet='Área Externa' and rate_cents is not null and quoted_cents=public.commercial_gross_cents(area_m2,rate_cents)
  and formula is not distinct from format('=F%s*H%s',source_row,source_row)
  and regexp_replace(source_code,'(^| e )0+','\1','g')=array_to_string(lot_numbers,' e ')
  and (e.year<>2027 or source_sha256='198ecc5692c96decf75ec9644e28ce105dee309594de71223192606699b69403'))
  over(partition by edition_id,source_sha256,sheet,source_row) as verified
from links join public.editions e on e.id=links.edition_id;
revoke all on public.commercial_checked_quotes_v from public,anon,authenticated;
--> statement-breakpoint
create or replace function public.get_reconciled_lots(p_edition_id uuid,p_segment text default null,p_map boolean default true)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  inventory jsonb := case when p_map then public.get_map_lots(p_edition_id,p_segment)
    else public.get_commercial_lots(p_edition_id,p_segment) end;
  financial boolean := public.has_role(auth.uid(),'admin') and public.can_read('financeiro') and public.can_read('comercial');
  contracts boolean := financial and public.can_read('contratos');
begin
 return (
 with units as materialized (
    select a.lot,a.pos,(a.lot->>'id')::uuid sid,(a.lot->>'policyVersion')::integer policy,
      (a.lot->'deal'->>'id')::uuid deal_id
    from jsonb_array_elements(inventory) with ordinality a(lot,pos)
 ), controls as (
    select q.sid,case when count(*)=1 and bool_and(q.verified and m.complete) then (jsonb_agg(jsonb_build_object(
      'edition',q.edition_id,'row',q.source_row,'codes',q.lot_numbers,'literal',q.source_code,'area',q.area_m2,
      'closed',q.closed_m2,'rateCents',q.rate_cents,'quotedCents',q.quoted_cents,'source',q.source_name,
      'sheet',q.sheet,'sha256',q.source_sha256,'formula',q.formula,'members',m.members,
      'physicalArea',m.area,'physicalBudgetCents',public.commercial_gross_cents(m.area,q.rate_cents)
    ) || case when v.id is not null and v.origin='historical' then jsonb_build_object('spaceCents',v.space_cents)
      || case when contracts then jsonb_build_object('contractCents',v.contract_cents) else '{}'::jsonb end
      else '{}'::jsonb end))->0 else '{"conflict":true}'::jsonb end data
    from public.commercial_checked_quotes_v q
    cross join lateral (
      select count(*)=cardinality(q.space_ids) complete,
        case when count(u.lot->>'areaM2')=count(*) then sum((u.lot->>'areaM2')::numeric) end area,
        case when count(distinct u.deal_id)=1 and count(u.deal_id)=count(*) then min(u.deal_id::text)::uuid end deal_id,
        jsonb_agg(jsonb_build_object('id',u.sid,'code',u.lot->>'code','area',u.lot->'areaM2','grossCents',u.lot->'grossCents')
          order by u.lot->>'code') members
      from units u where u.sid=any(q.space_ids) and u.lot ? 'grossCents'
    ) m
    left join public.commercial_sale_records_v v on v.edition_id=q.edition_id and v.id=m.deal_id
      and cardinality(q.space_ids)=(select count(*) from public.deal_spaces ds where ds.deal_id=v.id)
      and exists(select from public.historical_sales hs
        join public.historical_sale_rows hr on hr.edition_id=hs.edition_id and hr.id=hs.source_row_id
        join public.historical_sale_batches hb on hb.edition_id=hr.edition_id and hb.id=hr.batch_id
        where hs.deal_id=v.id and hs.edition_id=q.edition_id and hr.deal_id=v.id
          and hb.original_sha256=q.source_sha256 and hr.sheet=q.sheet and hr.source_row=q.source_row)
    where financial and q.edition_id=p_edition_id group by q.sid
 ), measures as (
    select space_id,jsonb_agg(jsonb_build_object('axis',axis,'value',value,'status',status,'part',part,
      'source',source,'locator',locator,'evidence',evidence,'revision',revision,'verifiedAt',verified_at)
      order by axis,part) as data
    from (select distinct on (space_id,axis,part) * from public.external_measurements
      where edition_id=p_edition_id order by space_id,axis,part,revision desc) latest group by space_id
 )
 select coalesce(jsonb_agg(
    a.lot || case when g.geometry_id is not null then jsonb_build_object('physical',jsonb_build_object(
      'number',g.lot_number,'plan',g.evidence->>'document','sha256',g.source_sha256,'page',g.evidence->'page',
      'areaEvidence',g.evidence->>'area_basis','street',g.evidence->>'frontage','measurements',m.data))
      else '{}'::jsonb end
    || case when financial and a.lot ? 'grossCents' then jsonb_build_object(
      'saleBlock',public.commercial_sale_block(p_edition_id,a.sid,a.lot->>'cornerState',a.lot->>'pricingState',(a.lot->>'grossCents')::bigint)
    ) || case when g.geometry_id is not null then jsonb_build_object(
      'control',c.data,'unitBudgetCents',case when not h.area_issue then
        public.commercial_gross_cents((a.lot->>'areaM2')::numeric,(c.data->>'rateCents')::bigint) end,
      'regularCents',r.regular_cents,'cornerCents',r.corner_cents,
      'cornerReviewed',cr.revision is not null,'cornerRevision',cr.revision,'cornerEvidence',cr.evidence,
      'pendingArea',h.area_issue,'pendingScope',h.corner_issue and a.lot->>'cornerState'='corner',
      'holdEvidence',h.evidence,
      'scenarioCents',case when h.corner_issue and not h.area_issue and a.lot->>'cornerState'='corner'
        then public.commercial_gross_cents((a.lot->>'areaM2')::numeric,r.corner_cents) end,
      'priceOptions',public.external_price_choices(p_edition_id,a.sid,a.policy,(a.lot->>'areaM2')::numeric))
    when a.lot->>'pricingState'='area_pending' and a.lot->>'segmentKey' in ('p8','p13')
      then jsonb_build_object('regularCents',r.regular_cents,'areaReference',notes.data)
    else '{}'::jsonb end else '{}'::jsonb end order by a.pos),'[]'::jsonb)
 from units a
 left join public.commercial_external_space_links l on l.edition_id=p_edition_id and l.space_id=a.sid
 left join public.commercial_external_geometry g on g.edition_id=l.edition_id and g.lot_number=l.lot_number
   and g.geometry_id=a.lot->>'geometryId'
 left join public.commercial_price_gates_v h on h.edition_id=g.edition_id and h.space_id=a.sid
 left join measures m on m.space_id=l.space_id
 left join controls c on c.sid=l.space_id
 left join lateral (select revision,evidence from public.commercial_corner_reviews
   where edition_id=g.edition_id and lot_number=g.lot_number order by revision desc limit 1) cr on financial
 left join lateral (select min(regular_cents) regular_cents,min(corner_cents) corner_cents
   from public.commercial_pricing_rules where edition_id=p_edition_id and policy_version=a.policy
     and segment_key=a.lot->>'segmentKey' and (l.lot_number <@ lot_range or pavilion_number is not null)
   having count(*)=1) r on financial
 left join lateral (
   select (jsonb_agg(jsonb_build_object('sheet',b.sheet,'row',b.source_row,'literal',b.source_code,
      'source',b.source_name,'sha256',b.source_sha256,'quotedCents',b.quoted_cents,'area',b.area_m2,'rateCents',b.rate_cents)))->0 data
   from public.commercial_control_evidence b join public.pavilion_plan_revisions pr
     on pr.edition_id=b.edition_id and pr.id=b.plan_revision_id and pr.is_current and pr.source_sha256=b.plan_sha256
   join public.pavilion_environments pe on pe.edition_id=b.edition_id and pe.pavilion_number=pr.pavilion_number
     and pe.id=a.lot->>'environmentId' and pe.space_id=a.sid
   where b.edition_id=p_edition_id and a.sid=any(b.space_ids) and b.kind='overlap' having count(*)=1
 ) notes on financial
 );
end $$;
--> statement-breakpoint
-- Preserve the deployed payment, history and privacy logic. Stop on schema drift.
do $patch$
declare src text; patched text;
begin
 src:=pg_get_functiondef('public.preview_guided_sale'::regproc);
 patched:=replace(src,$old$if lot.pricing_state <> 'priced'
      and not (lot.pricing_state = 'no_tariff' and lot.segment_key = 'automobile')$old$,
 $new$if public.commercial_sale_block(p_edition_id,lot.space_id,lot.corner_state,lot.pricing_state,lot.gross_cents) is not null$new$);
 if patched=src then raise exception 'Revisar a prévia de venda'; end if;
 execute patched;

 src:=pg_get_functiondef('public.save_deal'::regproc);
 patched:=replace(src,'  perform 1 from public.spaces where id = any(p_space_ids) order by id for update;',
 $new$  perform 1 from public.spaces where id = any(p_space_ids) order by id for update;
  if exists (
    select from unnest(p_space_ids,p_prices) u(sid,price)
    join public.commercial_lot_facts_v f on f.edition_id=p_edition_id and f.space_id=u.sid
    where f.segment_key in ('external','automobile','p8','p13')
      and public.commercial_sale_block(p_edition_id,u.sid,f.corner_state,f.pricing_state,f.gross_cents) is not null
      and not exists (select from public.deal_spaces ds where ds.deal_id=p_deal_id
        and ds.space_id=u.sid and ds.price_cents=u.price)
  ) then raise exception 'Há uma unidade sem tabela ou com aplicação pendente.' using errcode='22023'; end if;$new$);
 if patched=src then raise exception 'Revisar a gravação de negociação'; end if;
 execute patched;

 src:=pg_get_functiondef('public.get_commercial_sale'::regproc);
 patched:=replace(src,'coalesce(f.gross_cents,rp.reference_cents)','f.gross_cents');
 patched:=replace(patched,$old$'originalCents',coalesce((sale.quote->>'grossCents')::bigint,stock_cents)$old$,
    $new$'originalCents',case when sale.origin='historical' then null else coalesce((sale.quote->>'grossCents')::bigint,stock_cents) end$new$);
 if patched=src then raise exception 'Revisar as referências de venda'; end if;
 execute patched;

 src:=pg_get_functiondef('public.get_commercial_details'::regproc);
 patched:=replace(src,'v_lots := public.get_commercial_lots(p_edition_id,p_segment);',
   'v_lots := public.get_reconciled_lots(p_edition_id,p_segment,false);');
 if patched=src then raise exception 'Revisar o dashboard comercial'; end if;
 src:=patched;
 patched:=replace(src,$old$'lots',v_lots,'events'$old$,$new$'lots',v_lots,'unlinked',
   case when v_financial and (p_segment is null or p_segment='external') then
    (select jsonb_agg(jsonb_build_object('code',b.source_code,'area',b.area_m2,'rateCents',b.rate_cents,
       'quotedCents',b.quoted_cents,'calculatedCents',public.commercial_gross_cents(b.area_m2,b.rate_cents),
       'source',b.source_name,'sha256',b.source_sha256,'sheet',b.sheet,'row',b.source_row,'planSha256',b.plan_sha256))
     from public.commercial_control_evidence b where b.edition_id=p_edition_id and b.kind='unlinked'
       and not exists(select from public.commercial_external_geometry g where g.edition_id=b.edition_id and g.lot_number::text=b.source_code))
    end,'events'$new$);
 if patched=src then raise exception 'Revisar a projeção de cobertura'; end if;
 execute patched;
end $patch$;
--> statement-breakpoint
-- Shared immutable review path. Only the authenticated RPC or the owner-run, pinned
-- reconciliation below can append. An administrative batch is never a user identity.
create function public.append_commercial_review(ed uuid,n integer,expected integer,target text,proof text,actor uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog,public as $$
declare latest integer;
begin
  perform public.lock_guided_sale_edition(ed);
  perform from public.editions where id=ed and is_active and not is_historical for share;
  if not found then raise exception 'Edição inativa'; end if;
  perform from public.commercial_external_geometry where edition_id=ed and lot_number=n for update;
  if not found then raise exception 'Unidade fora da implantação'; end if;
  select coalesce(max(revision),0) into latest from public.commercial_corner_reviews
    where edition_id=ed and lot_number=n;
  if expected is distinct from latest then raise exception 'Revisão alterada' using errcode='40001'; end if;
  if exists (select from public.commercial_corner_reviews where edition_id=ed and lot_number=n
      and revision=latest and classification=target) then return latest; end if;
  insert into public.commercial_corner_reviews(edition_id,lot_number,revision,classification,evidence,reviewed_by)
    values(ed,n,latest+1,target,proof,actor);
  return latest+1;
end $$;
revoke all on function public.append_commercial_review(uuid,integer,integer,text,text,uuid) from public,anon,authenticated,service_role;
create or replace function public.review_commercial_corner(p_edition_id uuid,p_lot_number integer,
  p_expected_revision integer,p_classification text,p_evidence text)
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if auth.uid() is null or not (public.can_write('mapa') and public.can_write('comercial')) then
    raise exception 'Sem permissão para revisar a classificação externa.' using errcode='42501';
  end if;
  return public.append_commercial_review(p_edition_id,p_lot_number,p_expected_revision,p_classification,p_evidence,auth.uid());
end $$;
--> statement-breakpoint
-- Per-line preview including the policy, source, sale, geometry and review version.
-- No row is authorized by a projected total. Drift is isolated to the affected line.
create view public.commercial_2027_review_v as
with proposed as (
 select q.edition_id,q.source_row,q.n,q.sid,q.lot_numbers,
   f.corner_state as prior,f.gross_cents as old_price,coalesce(rev.revision,0) as revision,
   case when q.n=any(array[1,8,9,14,15,22,23,28,29,36,37,42,43,50,51,56,58,65,66])
    then 'corner' else 'regular' end target,
   q.verified and g.geometry_id='indumoveis:external:lot:'||lpad(q.n::text,2,'0')
    and g.source_sha256='5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0'
    and f.geometry_id=g.geometry_id and f.area_m2=g.declared_area_m2 and f.policy_version=1
    and p.source_sha256='a88df5c19bafc242704e58eb1b46bb7c721254573a52a63b2e5e777028734b5c'
    and p.published_at<=statement_timestamp() and r.segment_key=f.segment_key
    and f.segment_key=case when q.n between 43 and 50 or q.n between 58 and 65 then 'automobile' else 'external' end
    and not exists(select from public.commercial_price_options o where o.edition_id=q.edition_id and o.space_id=q.sid)
    as eligible,
   f.area_m2,r.regular_cents,r.corner_cents,h.area_issue,h.corner_issue,
   md5(jsonb_build_array(q,g,f,p,r,rev,h,s.space_cents,s.contract_cents,s.closed_area_m2,s.quoted_cents)::text) stamp
 from public.commercial_checked_quotes_v q
 join public.editions e on e.id=q.edition_id and e.year=2027 and e.is_active and not e.is_historical
 join public.commercial_external_geometry g on g.edition_id=q.edition_id and g.lot_number=q.n
 join public.commercial_lot_facts_v f on f.edition_id=q.edition_id and f.space_id=q.sid
 join public.commercial_price_gates_v h on h.edition_id=q.edition_id and h.space_id=q.sid
 join public.commercial_pricing_policies p on p.edition_id=q.edition_id and p.version=f.policy_version
 join public.commercial_pricing_rules r on r.edition_id=q.edition_id and r.policy_version=p.version and q.n <@ r.lot_range
 left join public.commercial_sale_records_v s on s.edition_id=q.edition_id and s.id=f.active_deal_id
 left join lateral (select * from public.commercial_corner_reviews where edition_id=q.edition_id and lot_number=q.n
   order by revision desc limit 1) rev on true
 where q.n between 1 and 68
), plan as (
 select *,case when area_issue or (target='corner' and corner_issue) then null
   else public.commercial_gross_cents(area_m2,case when target='corner' then corner_cents else regular_cents end) end next_price,
   revision=0 and (target<>prior or target='corner') as needs_review
 from proposed
)
select edition_id,source_row,md5(string_agg(stamp,',' order by n)) token,
   count(*)=max(cardinality(lot_numbers)) and bool_and(eligible is true and (revision=0 or target=prior)) ready,
   count(*) filter(where needs_review)::int writes,
   jsonb_agg(jsonb_build_object('n',n,'id',sid,'revision',revision,'prior',prior,'target',target,
     'was',old_price,'next',next_price,'review',needs_review) order by n) changes
from plan group by edition_id,source_row;
revoke all on public.commercial_2027_review_v from public,anon,authenticated,service_role;
--> statement-breakpoint
-- Administrative execution by the database owner only. Session and batch are recorded.
-- No impersonation, mutable role grants, auth claims, or direct client writes.
create function public.reconcile_commercial_2027(ed uuid,batch_id uuid,tokens jsonb,undo_batch uuid default null)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare line record; item jsonb; proof text; results jsonb:='[]'; applied int; target text; rev integer;
begin
  if session_user<>current_user or current_user<>pg_get_userbyid((select relowner from pg_class
    where oid='public.commercial_corner_reviews'::regclass)) or batch_id is null or batch_id=undo_batch then
    raise exception 'Exige executor proprietário identificado' using errcode='42501';
  end if;
  perform public.lock_guided_sale_edition(ed);
  perform from public.editions where id=ed and year=2027 and is_active and not is_historical for share;
  if not found then raise exception 'Edição não conferida'; end if;
  lock table public.commercial_pricing_policies,public.commercial_pricing_rules,public.commercial_price_options,
    public.commercial_hold_resolutions,public.commercial_external_space_links,public.external_control_quotes,
    public.commercial_external_geometry,public.external_measurements in share mode;
  perform from public.spaces s join public.commercial_external_space_links l on (s.edition_id,s.id)=(l.edition_id,l.space_id)
    where l.edition_id=ed order by s.id for update of s;
  for line in select * from public.commercial_2027_review_v where edition_id=ed and tokens ? source_row::text order by source_row loop
    begin
      if line.ready is not true or line.token is distinct from tokens->>line.source_row::text then
        raise exception 'Prévia divergente ou revisão posterior' using errcode='40001';
      end if;
      applied:=0;
      for item in select value from jsonb_array_elements(line.changes) loop
        rev:=(item->>'revision')::int;
        if undo_batch is null then
          if not (item->>'review')::boolean then continue; end if;
          target:=item->>'target';
        else
          if rev=0 then continue; end if;
          select g.observed_classification into target from public.commercial_corner_reviews cr
            join public.commercial_external_geometry g using(edition_id,lot_number)
            where cr.edition_id=ed and cr.lot_number=(item->>'n')::int and cr.revision=rev and rev=1
              and cr.reviewed_by=undo_batch and cr.evidence like '%execução '||undo_batch::text||' %';
          if not found then raise exception 'Revisão posterior ou execução diferente'; end if;
          if target=item->>'prior' then continue; end if;
        end if;
        proof:=format('Determinação do responsável · Indumóveis 2027 §3 · Área Externa linha %s · execução %s por %s · prévia %s%s',
          line.source_row,batch_id,session_user,line.token,case when undo_batch is null then '' else ' · compensa '||undo_batch::text end);
        perform public.append_commercial_review(ed,(item->>'n')::int,rev,target,proof,batch_id);
        applied:=applied+1;
      end loop;
      if undo_batch is null and exists (
        select from jsonb_array_elements(line.changes) x
        left join public.commercial_inventory_v f on f.edition_id=ed and f.space_id=(x->>'id')::uuid
        where f.gross_cents is distinct from (x->>'next')::bigint or f.corner_state is distinct from x->>'target'
      ) then raise exception 'Tabela divergente da prévia'; end if;
      results:=results||jsonb_build_object('row',line.source_row,'writes',applied);
    exception when others then
      results:=results||jsonb_build_object('row',line.source_row,'writes',0,'error',sqlerrm);
    end;
  end loop;
  return results;
end $$;
revoke all on function public.reconcile_commercial_2027(uuid,uuid,jsonb,uuid) from public,anon,authenticated,service_role;
--> statement-breakpoint
-- Only the two specific gaps of the verified workbook. Amounts supplied privately.
create function public.reconcile_control_evidence_2027(ed uuid,batch_id uuid,source_file text,sha text,
  kind_key text,m2 numeric,rate bigint,quoted bigint,revision_id uuid,ids uuid[],expected text default null)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare note public.commercial_control_evidence; actual public.commercial_control_evidence; token text;
begin
  if current_user<>session_user or current_user<>pg_get_userbyid((select relowner from pg_class
    where oid='public.commercial_control_evidence'::regclass)) then
    raise exception 'Executor inválido' using errcode='42501';
  end if;
  if expected is not null then
    perform public.lock_guided_sale_edition(ed);
    perform from public.editions where id=ed for share;
    lock table public.commercial_control_evidence in share row exclusive mode;
    lock table public.pavilion_plan_revisions,public.commercial_area_assignments,public.commercial_area_groups,
      public.commercial_external_geometry,public.commercial_pricing_policies,public.external_control_quotes in share mode;
  end if;
  if batch_id is null or sha is distinct from '198ecc5692c96decf75ec9644e28ce105dee309594de71223192606699b69403'
    or not exists(select from public.editions e where e.id=ed and e.is_active and not e.is_historical and e.year=2027)
    or not exists(select from public.external_control_quotes q where q.edition_id=ed and q.source_sha256=sha)
    or (select max(version) from public.commercial_pricing_policies where edition_id=ed) is distinct from 1
    or m2 is null or rate is null or rate<=0 or m2<=0 then
    raise exception 'Conferir edição, fonte e vigência'; end if;
  note.edition_id:=ed; note.source_name:=source_file; note.source_sha256:=sha; note.kind:=kind_key;
  note.area_m2:=m2; note.rate_cents:=rate; note.quoted_cents:=quoted; note.plan_revision_id:=revision_id;
  note.space_ids:=ids; note.batch:=batch_id;
  if kind_key='unlinked' then
    if exists(select from public.spaces where edition_id=ed and code ~* '^(ext|externa|auto)[ ._/-]*0*69$')
      or quoted is not null or revision_id is not null or cardinality(ids) is distinct from 0
      or exists(select from public.commercial_external_geometry where edition_id=ed and lot_number=69)
      or exists(select from public.external_control_quotes where edition_id=ed and (69=any(lot_numbers) or source_row=67))
      then raise exception 'Identificação externa requer nova conferência'; end if;
    note.sheet:='Área Externa'; note.source_row:=67; note.source_code:='69';
    note.plan_sha256:='ff3588e95e6f63ea404c1f172871b9bdba95ec508d487f76c99343cdfc45081e';
  elsif kind_key='overlap' then
    note.sheet:='Pav. 13'; note.source_row:=15; note.source_code:='34 a 37'; note.formula:='=F15*H15';
    note.plan_sha256:='5d33bd55d353021ba18f6e3cc6114544723f8ed292b149e0aab628625187ef67';
    if cardinality(ids) is distinct from 2 or quoted is distinct from public.commercial_gross_cents(m2,rate)
      or (select array_agg(f.space_id order by f.lot_code) from public.commercial_lot_facts_v f
        join public.pavilion_plan_revisions pr on pr.id=f.plan_revision_id and pr.edition_id=f.edition_id
        join public.commercial_area_assignments a on (a.edition_id,a.space_id,a.policy_version)=(f.edition_id,f.space_id,f.policy_version)
        join public.commercial_area_groups g on (g.edition_id,g.policy_version,g.group_key)=(a.edition_id,a.policy_version,a.group_key)
        where f.edition_id=ed and f.segment_key='p13' and f.lot_code in ('36','37') and f.area_pending
          and pr.is_current and pr.id=revision_id and pr.source_sha256=note.plan_sha256
          and g.validation_state='pending' and g.total_m2=m2 and g.document_codes::integer[]=array[34,35,36,37]
      ) is distinct from ids then raise exception 'Origem ou planta divergente'; end if;
  else raise exception 'Linha fora da conferência'; end if;
  select * into actual from public.commercial_control_evidence b where b.edition_id=ed and b.kind=kind_key;
  if found then
    if to_jsonb(actual)-array['recorded_at','recorded_by','batch'] is distinct from
       to_jsonb(note)-array['recorded_at','recorded_by','batch'] then raise exception 'Linha já registrada com divergência'; end if;
    return jsonb_build_object('writes',0);
  end if;
  token:=md5(to_jsonb(note)::text);
  if expected is null then return jsonb_build_object('token',token,'preview',note,'writes',1); end if;
  if token<>expected then raise exception 'Prévia alterada' using errcode='40001'; end if;
  note.recorded_at:=now(); note.recorded_by:=session_user;
  insert into public.commercial_control_evidence select note.*;
  return jsonb_build_object('writes',1,'row',note.source_row);
end $$;
revoke all on function public.reconcile_control_evidence_2027(uuid,uuid,text,text,text,numeric,bigint,bigint,uuid,uuid[],text)
  from public,anon,authenticated,service_role;
--> statement-breakpoint
-- No automatic approvals. A separate formal decision must identify this exact revision.
create function public.resolve_commercial_hold(p_edition_id uuid,p_space_id uuid,p_policy integer,
  p_geometry_sha256 text,p_revision integer,p_cause text,p_evidence text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare n integer; current_review public.commercial_corner_reviews;
begin
  if auth.uid() is null or not (public.has_role(auth.uid(),'admin') and public.can_write('mapa')
    and public.can_write('comercial') and public.can_write('financeiro')) then
    raise exception 'Resolução restrita à administração comercial.' using errcode='42501';
  end if;
  if nullif(trim(p_evidence),'') is null or p_cause not in ('area','corner') then
    raise exception 'Informe a decisão documental.' using errcode='22023'; end if;
  perform public.lock_guided_sale_edition(p_edition_id);
  select g.lot_number into n from public.commercial_price_gates_v h
    join public.commercial_external_geometry g using(edition_id,lot_number)
    join public.editions e on e.id=h.edition_id and e.is_active and not e.is_historical
    where h.edition_id=p_edition_id and h.space_id=p_space_id and h.version=p_policy
      and g.source_sha256=p_geometry_sha256 and
      (case when p_cause='area' then h.area_issue else h.charge_issue end) for update of g;
  if not found then raise exception 'Reveja a origem da pendência.' using errcode='40001'; end if;
  select * into current_review from public.commercial_corner_reviews
    where edition_id=p_edition_id and lot_number=n order by revision desc limit 1;
  if not found or current_review.revision is distinct from p_revision
    or (p_cause='corner' and current_review.classification<>'corner') then
    raise exception 'Classificação alterada ou pendente.' using errcode='40001'; end if;
  if p_cause='area' and (select count(*) from public.commercial_external_space_links l
    join public.commercial_inventory_v f using(edition_id,space_id)
    join lateral (select value,status from public.external_measurements where edition_id=l.edition_id
      and space_id=l.space_id and axis='area' and part=1 order by revision desc limit 1) m on true
    where l.edition_id=p_edition_id and l.lot_number in(41,42) and m.status='confirmed' and m.value=f.area_m2)<>2
  then raise exception 'Confirme as duas áreas individualizadas antes de resolver o conflito.' using errcode='22023'; end if;
  insert into public.commercial_hold_resolutions(edition_id,space_id,policy_version,geometry_sha256,cause,evidence,approved_by)
    values(p_edition_id,p_space_id,p_policy,p_geometry_sha256,p_cause,p_evidence,auth.uid());
end $$;
revoke all on function public.resolve_commercial_hold(uuid,uuid,integer,text,integer,text,text) from public,anon;
grant execute on function public.resolve_commercial_hold(uuid,uuid,integer,text,integer,text,text) to authenticated;
