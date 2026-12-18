-- Origem dos expositores: trilha de vínculos, cache de rotas e leitura autorizada.

create table public.company_origin_links (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions(id),
  deal_id uuid not null references public.deals(id),
  company_id uuid not null references public.companies(id),
  status text not null check (status in ('confirmado','candidato')),
  cnpj text not null check (cnpj ~ '^[0-9]{14}$'),
  rfb_legal_name text,
  rfb_city text not null,
  rfb_state text not null check (rfb_state ~ '^[A-Z]{2}$'),
  ibge_code text not null references public.ibge_municipalities(ibge_code),
  conflict_company_id uuid references public.companies(id),
  note text,
  source_version text not null,
  version integer not null default 1,
  superseded_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create unique index company_origin_links_active_deal_idx
  on public.company_origin_links (deal_id) where superseded_at is null;
create index company_origin_links_edition_idx on public.company_origin_links (edition_id);
create index company_origin_links_company_idx on public.company_origin_links (company_id);
create index company_origin_links_conflict_idx on public.company_origin_links (conflict_company_id);
create index company_origin_links_ibge_idx on public.company_origin_links (ibge_code);
grant all on public.company_origin_links to service_role;
alter table public.company_origin_links enable row level security;
comment on table public.company_origin_links is
  'Trilha versionada da origem (CNPJ do estabelecimento + município IBGE) por venda. Sem políticas: leitura só por get_exhibitor_origin_sales, escrita só por record_exhibitor_origin.';
create trigger audit_company_origin_links
  after insert or update or delete on public.company_origin_links
  for each row execute function public.audit_trigger();

create table public.origin_route_cache (
  ibge_code text not null references public.ibge_municipalities(ibge_code),
  destination text not null,
  provider text not null,
  provider_version text not null,
  status text not null check (status in ('ok','sem_rota')),
  distance_m integer,
  duration_s integer,
  geometry jsonb,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (ibge_code, destination, provider)
);
grant all on public.origin_route_cache to service_role;
alter table public.origin_route_cache enable row level security;
comment on table public.origin_route_cache is
  'Cache de rotas rodoviárias estimadas entre a sede municipal e o acesso do parque (somente coordenadas públicas). Sem políticas: uso exclusivo do servidor.';

create or replace function public.origin_document_fact(p_raw text)
returns jsonb language plpgsql immutable set search_path to 'pg_catalog','public' as $$
declare v jsonb := public.company_document_info(p_raw);
begin
  if (v->>'status') = 'missing' then return jsonb_build_object('kind','none','cnpj',null); end if;
  if (v->>'type') = 'cnpj' and (v->>'normalized') is not null then
    return jsonb_build_object('kind','cnpj','cnpj',v->>'normalized');
  end if;
  -- CPF nunca sai do banco por esta leitura.
  if (v->>'type') = 'cpf' and (v->>'normalized') is not null then
    return jsonb_build_object('kind','cpf','cnpj',null);
  end if;
  return jsonb_build_object('kind','invalid','cnpj',null);
end $$;

create or replace function public.origin_municipality_fact(p_ibge text, p_city text, p_state text)
returns jsonb language sql stable set search_path to 'pg_catalog','public' as $$
  select jsonb_build_object('ibge', m.ibge_code, 'name', m.name, 'state', m.state,
    'lat', m.lat, 'lon', m.lon, 'sourceVersion', m.source_version)
  from public.ibge_municipalities m
  where case when p_ibge is not null then m.ibge_code = p_ibge
    else m.state = upper(trim(coalesce(p_state,''))) and m.name_key = public.origin_city_key(p_city) end
  limit 1
$$;

create or replace function public.get_exhibitor_origin_sales(p_edition_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public' as $$
declare v_edition jsonb; v_candidates boolean; v_sales jsonb; v_restricted integer;
begin
  if auth.uid() is null or not (public.can_read('empresas') and public.can_read('comercial')) then
    raise exception 'Sem permissão para consultar a origem dos expositores.' using errcode = '42501';
  end if;
  select jsonb_build_object('id', e.id, 'year', e.year, 'historical', e.is_historical)
    into v_edition from public.editions e where e.id = p_edition_id;
  if v_edition is null then
    raise exception 'Edição não encontrada.' using errcode = '22023';
  end if;
  v_candidates := public.can_write('empresas');
  select count(*) filter (where not s.visible)::integer,
         coalesce(jsonb_agg(s.fact order by s.fact->>'contractNumber', s.fact->>'dealId') filter (where s.visible), '[]'::jsonb)
    into v_restricted, v_sales
  from (
    select guided_sales_security.entity_visible('deal', v.id) as visible,
      jsonb_build_object(
        'dealId', v.id,
        'contractId', v.contract_id,
        'contractNumber', v.number,
        'dealStatus', v.status,
        'contractStatus', v.contract_status,
        'signed', (v.contract_status = 'assinado' and ct.signed_at is not null),
        'historical', h.deal_id is not null,
        'collective', coalesce(jsonb_typeof(v.occupants) = 'array' and jsonb_array_length(v.occupants) > 0, false),
        'occupants', case when jsonb_typeof(v.occupants) = 'array' then
          (select jsonb_agg(o->>'buyer') from jsonb_array_elements(v.occupants) o
            where nullif(trim(o->>'buyer'), '') is not null) end,
        'unitCount', (select count(*) from public.deal_spaces ds where ds.deal_id = v.id),
        'companyId', c.id,
        'tradeName', c.trade_name,
        'legalName', c.legal_name,
        'registryDoc', public.origin_document_fact(c.tax_id),
        'snapshotDoc', public.origin_document_fact(p.registration_snapshot->>'tax_id'),
        'registryCity', c.city,
        'registryState', c.state,
        'registryMunicipality', public.origin_municipality_fact(null, c.city, c.state),
        'link', case when l.id is null then null else jsonb_build_object(
          'status', l.status,
          'cnpj', case when l.status = 'confirmado' or v_candidates then l.cnpj end,
          'legalName', l.rfb_legal_name,
          'city', l.rfb_city,
          'state', l.rfb_state,
          'municipality', public.origin_municipality_fact(l.ibge_code, null, null),
          'conflict', l.conflict_company_id is not null,
          'note', l.note,
          'sourceVersion', l.source_version,
          'version', l.version) end
      ) as fact
    from public.commercial_sale_records_v v
    join public.companies c on c.id = v.company_id
    join public.contracts ct on ct.id = v.contract_id
    left join public.historical_sales h on h.deal_id = v.id
    left join public.company_participations p on p.company_id = v.company_id and p.edition_id = v.edition_id
    left join public.company_origin_links l on l.deal_id = v.id and l.superseded_at is null
    where v.edition_id = p_edition_id and not c.is_demo
  ) s;
  return jsonb_build_object('edition', v_edition, 'canSeeCandidates', v_candidates,
    'restricted', coalesce(v_restricted, 0), 'sales', coalesce(v_sales, '[]'::jsonb));
end $$;

create or replace function public.record_exhibitor_origin(
  p_deal_id uuid, p_company_id uuid, p_cnpj text, p_city text, p_state text, p_ibge text,
  p_legal_name text, p_status text, p_note text default null, p_source_version text default null)
returns uuid language plpgsql security definer
set search_path to 'pg_catalog','public' as $$
declare v_sale record; v_info jsonb; v_prev record; v_conflict uuid; v_id uuid; v_current text;
begin
  if p_status not in ('confirmado','candidato') then
    raise exception 'Situação de vínculo inválida.' using errcode = '22023';
  end if;
  select v.edition_id, v.company_id, v.occupants into v_sale
    from public.commercial_sale_records_v v where v.id = p_deal_id limit 1;
  if not found then
    raise exception 'Venda fora do recorte comercial.' using errcode = '22023';
  end if;
  if v_sale.company_id <> p_company_id then
    raise exception 'A empresa informada não é a titular da venda.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_sale.occupants) = 'array' and jsonb_array_length(v_sale.occupants) > 0 then
    raise exception 'Venda coletiva não recebe CNPJ do grupo a partir de ocupantes.' using errcode = '22023';
  end if;
  v_info := public.company_document_info(p_cnpj);
  if p_cnpj !~ '^[0-9]{14}$' or (v_info->>'type') is distinct from 'cnpj'
     or (v_info->>'normalized') is distinct from p_cnpj then
    raise exception 'CNPJ inválido: informe os 14 dígitos com verificadores corretos.' using errcode = '22023';
  end if;
  if not exists (select from public.ibge_municipalities m where m.ibge_code = p_ibge
      and m.state = p_state and m.name_key = public.origin_city_key(p_city)) then
    raise exception 'Município/UF não confere com o código IBGE informado.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('company-document:' || p_cnpj, 0));
  select c.id into v_conflict from public.companies c
    where c.id <> p_company_id and public.company_document_info(c.tax_id)->>'identity' = p_cnpj
    order by c.created_at limit 1;
  if p_status = 'confirmado' then
    if v_conflict is not null then
      raise exception 'Este CNPJ já pertence a outro cadastro.' using errcode = '23505';
    end if;
    select public.company_document_info(c.tax_id)->>'identity' into v_current
      from public.companies c where c.id = p_company_id for update;
    if v_current is not null and v_current <> p_cnpj then
      raise exception 'A empresa já possui outro documento cadastrado.' using errcode = '23505';
    end if;
    update public.companies
      set tax_id = p_cnpj, tax_id_type = 'cnpj', city = p_city, state = p_state
      where id = p_company_id;
  end if;
  select l.id, l.version into v_prev from public.company_origin_links l
    where l.deal_id = p_deal_id and l.superseded_at is null for update;
  if found then
    update public.company_origin_links set superseded_at = clock_timestamp() where id = v_prev.id;
  end if;
  insert into public.company_origin_links (edition_id, deal_id, company_id, status, cnpj, rfb_legal_name,
      rfb_city, rfb_state, ibge_code, conflict_company_id, note, source_version, version, created_by)
    values (v_sale.edition_id, p_deal_id, p_company_id, p_status, p_cnpj, nullif(trim(p_legal_name), ''),
      p_city, p_state, p_ibge, v_conflict, nullif(trim(p_note), ''),
      coalesce(nullif(trim(p_source_version), ''), 'manual'), coalesce(v_prev.version, 0) + 1, auth.uid())
    returning id into v_id;
  return v_id;
end $$;

revoke all on function public.origin_city_key(text) from public, anon;
revoke all on function public.origin_document_fact(text) from public, anon, authenticated;
revoke all on function public.origin_municipality_fact(text, text, text) from public, anon, authenticated;
revoke all on function public.get_exhibitor_origin_sales(uuid) from public, anon;
revoke all on function public.record_exhibitor_origin(uuid, uuid, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.origin_city_key(text) to authenticated, service_role;
grant execute on function public.origin_document_fact(text) to service_role;
grant execute on function public.origin_municipality_fact(text, text, text) to service_role;
grant execute on function public.get_exhibitor_origin_sales(uuid) to authenticated, service_role;
grant execute on function public.record_exhibitor_origin(uuid, uuid, text, text, text, text, text, text, text, text) to service_role;
