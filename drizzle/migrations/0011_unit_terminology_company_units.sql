create table if not exists public.unit_terminology (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions(id) on delete cascade,
  segment_key text not null check (segment_key in ('p1','p3','p8','p12','p13','p14','external','automobile')),
  singular text not null check (length(btrim(singular)) between 1 and 40),
  plural text not null check (length(btrim(plural)) between 1 and 40),
  article text not null default 'o' check (article in ('o','a')),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (edition_id, segment_key)
);
alter table public.unit_terminology enable row level security;
grant select, insert, update, delete on public.unit_terminology to authenticated;
grant all on public.unit_terminology to service_role;
drop policy if exists "read unit terminology" on public.unit_terminology;
create policy "read unit terminology" on public.unit_terminology for select to authenticated
  using ((select public.can_read('empresas')) or (select public.can_read('comercial')) or (select public.can_read('contratos')) or (select public.can_read('mapa')));
drop policy if exists "admin insert unit terminology" on public.unit_terminology;
create policy "admin insert unit terminology" on public.unit_terminology for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
drop policy if exists "admin update unit terminology" on public.unit_terminology;
create policy "admin update unit terminology" on public.unit_terminology for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
drop policy if exists "admin delete unit terminology" on public.unit_terminology;
create policy "admin delete unit terminology" on public.unit_terminology for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

insert into public.unit_terminology (edition_id, segment_key, singular, plural, article)
select e.id, s.key, s.singular, s.plural, 'o'
from public.editions e
cross join (values ('p1','Módulo','Módulos'),('p3','Módulo','Módulos'),('p8','Módulo','Módulos'),
  ('p12','Módulo','Módulos'),('p13','Módulo','Módulos'),('p14','Módulo','Módulos'),
  ('external','Lote','Lotes'),('automobile','Lote','Lotes')) as s(key, singular, plural)
on conflict (edition_id, segment_key) do nothing;

create or replace function public.space_segment_key(p_code text, p_sector text)
returns text language sql immutable set search_path = pg_catalog as $$
  select case
    when p_code ~* '^P(1|3|8|12|13|14)-' then lower(substring(p_code from '^([Pp][0-9]+)-'))
    when p_sector ilike 'Salão do Automóvel%' then 'automobile'
    when p_code ~* '^EXT-' or p_sector ilike 'Área externa%' then 'external'
    when p_sector ~* '^Pavilhão\s+(1|3|8|12|13|14)\M' then 'p' || substring(p_sector from '^Pavilhão\s+([0-9]+)')
    else null end
$$;
grant execute on function public.space_segment_key(text, text) to authenticated, service_role;

create or replace function public.normalize_party_name(p text)
returns text language sql immutable set search_path = pg_catalog as $$
  select lower(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')))
$$;

create or replace function public.get_company_units(p_edition_id uuid, p_company_id uuid default null)
returns table (
  company_id uuid, deal_id uuid, space_id uuid, code text, segment_key text, sector text,
  area_m2 numeric, price_cents bigint, deal_status text, contract_id uuid, contract_number text,
  contract_status text, role text, collective boolean, occupant_name text, holder_name text
)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare v_comercial boolean; v_contratos boolean;
begin
  if not public.can_read('empresas') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if not exists (select 1 from public.editions where id = p_edition_id) then
    raise exception 'Edição não encontrada' using errcode = '22023';
  end if;
  v_comercial := public.can_read('comercial');
  v_contratos := public.can_read('contratos');
  return query
  with base as (
    select d.id as deal_id, d.company_id, d.status::text as deal_status, ds.space_id, ds.price_cents,
      s.code, s.sector, s.area_m2, public.space_segment_key(s.code, s.sector) as seg,
      case when jsonb_typeof(h.occupants) = 'array' then h.occupants end as occupants,
      ct.id as contract_id, ct.number as contract_number, ct.status::text as contract_status,
      c.trade_name as holder
    from public.deals d
    join public.companies c on c.id = d.company_id
    join public.deal_spaces ds on ds.deal_id = d.id
    join public.spaces s on s.id = ds.space_id and s.edition_id = d.edition_id
    left join public.historical_sales h on h.deal_id = d.id
    left join lateral (
      select x.id, x.number, x.status from public.contracts x
      where x.deal_id = d.id and guided_sales_security.entity_visible('contract', x.id)
      order by (x.status = 'cancelado'), x.created_at desc limit 1
    ) ct on true
    where d.edition_id = p_edition_id
      and d.status not in ('perdida', 'cancelada')
      and guided_sales_security.entity_visible('deal', d.id)
      and guided_sales_security.entity_visible('company', d.company_id)
  ), occ as (
    select b.*, (select o->>'buyer' from jsonb_array_elements(b.occupants) o
      where b.code ~ ('-0*' || ltrim(o->>'code', '0') || '$') limit 1) as occupant
    from base b
  )
  select o.company_id, o.deal_id, o.space_id, o.code, o.seg, o.sector, o.area_m2,
    case when v_comercial then o.price_cents::bigint end, o.deal_status,
    case when v_contratos then o.contract_id end, case when v_contratos then o.contract_number end,
    case when v_contratos then o.contract_status end,
    'titular'::text, o.occupants is not null, o.occupant, null::text
  from occ o
  where p_company_id is null or o.company_id = p_company_id
  union all
  select oc.id, o.deal_id, o.space_id, o.code, o.seg, o.sector, o.area_m2,
    null::bigint, o.deal_status, null::uuid, null::text, null::text,
    'ocupante'::text, true, o.occupant, o.holder
  from occ o
  join public.companies oc on o.occupant is not null
    and public.normalize_party_name(o.occupant) in (public.normalize_party_name(oc.legal_name), public.normalize_party_name(oc.trade_name))
    and oc.id <> o.company_id
    and guided_sales_security.entity_visible('company', oc.id)
  where p_company_id is null or oc.id = p_company_id;
end $$;
revoke execute on function public.get_company_units(uuid, uuid) from public, anon;
grant execute on function public.get_company_units(uuid, uuid) to authenticated, service_role;

create or replace function public.get_company_unit_totals(p_edition_id uuid)
returns table (company_id uuid, unit_count integer, area_m2 numeric, price_cents bigint,
  segment_keys text[], segment_counts jsonb, contract_number text, contract_status text)
language sql stable security definer set search_path = pg_catalog, public as $$
  with u as (select * from public.get_company_units(p_edition_id, null))
  select u.company_id, count(*)::int, sum(u.area_m2), sum(u.price_cents)::bigint,
    array_agg(distinct u.segment_key) filter (where u.segment_key is not null),
    (select jsonb_object_agg(k, n) from (select coalesce(x.segment_key, 'outros') k, count(*) n
       from u x where x.company_id = u.company_id group by 1) t),
    min(u.contract_number), min(u.contract_status)
  from u group by u.company_id
$$;
revoke execute on function public.get_company_unit_totals(uuid) from public, anon;
grant execute on function public.get_company_unit_totals(uuid) to authenticated, service_role;

create or replace function public.render_unit_placeholders(p_body text, p_deal_id uuid)
returns text language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare v_edition uuid; v_singular text; v_plural text; v_desc text;
begin
  if p_body is null or p_body !~ '\{\{\s*unidade' then return p_body; end if;
  select edition_id into v_edition from public.deals where id = p_deal_id;
  with seg as (
    select public.space_segment_key(s.code, s.sector) k, count(*) n
    from public.deal_spaces ds join public.spaces s on s.id = ds.space_id
    where ds.deal_id = p_deal_id group by 1
  ), named as (
    select seg.n,
      coalesce(t.singular, case when seg.k in ('external','automobile') then 'Lote' else 'Módulo' end) sg,
      coalesce(t.plural, case when seg.k in ('external','automobile') then 'Lotes' else 'Módulos' end) pl
    from seg left join public.unit_terminology t on t.edition_id = v_edition and t.segment_key = seg.k
  ), merged as (select lower(sg) sg, lower(pl) pl, sum(n) n from named group by 1, 2)
  select (array_agg(sg order by n desc))[1], (array_agg(pl order by n desc))[1],
    string_agg(n || ' ' || case when n = 1 then sg else pl end, ' e ' order by n desc)
  into v_singular, v_plural, v_desc from merged;
  return replace(replace(replace(regexp_replace(p_body, '\{\{\s*(unidades_descricao|unidades|unidade)\s*\}\}', '{{\1}}', 'g'),
    '{{unidades_descricao}}', coalesce(v_desc, '')),
    '{{unidades}}', coalesce(v_plural, 'unidades')),
    '{{unidade}}', coalesce(v_singular, 'unidade'));
end $$;
revoke execute on function public.render_unit_placeholders(text, uuid) from public, anon;
grant execute on function public.render_unit_placeholders(text, uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_contract_from_deal(p_deal_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare d record; v_id uuid; v_body text; v_num text; v_edition uuid; v_year text; v_sequence bigint;
begin
  if not public.can_write('contratos') then raise exception 'Sem permissão'; end if;
  select edition_id into v_edition from public.deals where id = p_deal_id;
  perform public.lock_guided_sale_edition(v_edition);
  select * into d from public.deals where id = p_deal_id for update;
  if d.id is null then raise exception 'Negociação não encontrada'; end if;
  if exists (select from public.guided_sales where deal_id = p_deal_id) then
    perform public.require_guided_sales_admin();
  end if;
  if d.status not in ('negociacao','reservada') then raise exception 'O contrato pode ser preparado para negociações em andamento ou reservadas'; end if;
  select id into v_id from public.contracts where deal_id = p_deal_id and status <> 'cancelado';
  if v_id is not null then return v_id; end if;
  select coalesce(contract_template, '') into v_body from public.editions where id = d.edition_id;
  v_body := public.render_unit_placeholders(v_body, d.id);
  select to_char(now() at time zone timezone, 'YYYY') into v_year from public.editions where id = d.edition_id;
  select coalesce(max(substring(number from 6)::bigint), 0) + 1 into v_sequence
  from public.contracts
  where edition_id = d.edition_id and number ~ ('^' || v_year || '-[0-9]{1,15}$');
  v_num := v_year || '-' || lpad(v_sequence::text, greatest(4, length(v_sequence::text)), '0');
  insert into public.contracts(edition_id, deal_id, company_id, number, body, total_cents, created_by, deal_snapshot)
  values (d.edition_id, d.id, d.company_id, v_num, v_body, d.total_cents, auth.uid(), public.deal_snapshot(d.id)) returning id into v_id;
  insert into public.contract_spaces(contract_id, space_id) select v_id, space_id from public.deal_spaces where deal_id = d.id;
  insert into public.contract_versions(contract_id, version, body, created_by) values (v_id, 1, v_body, auth.uid());
  return v_id;
end $function$;