-- Não consultar user_roles do colega pela sessão do editor. RLS permite
-- apenas os papéis próprios. A lista revela os mesmos perfis já visíveis,
-- limitados a pessoas com papel, sem divulgar qual é o papel.
create or replace function public.get_agenda_people()
returns table(id uuid, full_name text, email text)
language sql stable security definer set search_path = pg_catalog, public as $$
  select p.id, p.full_name::text, p.email::text
  from public.profiles p
  where public.can_read('agenda')
    and exists (select 1 from public.user_roles ur where ur.user_id = p.id)
  order by coalesce(p.full_name, p.email), p.id
$$;
revoke execute on function public.get_agenda_people() from public, anon;
grant execute on function public.get_agenda_people() to authenticated;
--> statement-breakpoint
-- Só rótulos de fontes autorizadas. Cada tabela e cada junção mantêm a RLS,
-- inclusive os vínculos privados da venda guiada e a leitura de empresas.
create or replace function public.search_activity_origins(
  p_edition_id uuid, p_kind text, p_query text default '', p_id uuid default null
)
returns table(id uuid, label text, detail text)
language sql stable security invoker set search_path = pg_catalog, public as $$
  with choices(id, label, detail) as (
    select c.id, coalesce(c.trade_name,c.legal_name)::text, concat_ws(' · ', c.legal_name, c.city, c.state)
      from public.companies c where p_kind='company'
    union all
    select s.id, s.code, s.sector from public.spaces s
      where p_kind='space' and s.edition_id=p_edition_id
    union all
    select c.id, concat('Contrato ',c.number), coalesce(company.trade_name, 'Empresa não informada')
      from public.contracts c left join public.companies company on company.id=c.company_id
      where p_kind='contract' and c.edition_id=p_edition_id
    union all
    select d.id, coalesce(company.trade_name,'Negociação'),
      concat_ws(' · ', c.number, (select string_agg(s.code, ', ' order by s.code)
        from public.deal_spaces ds join public.spaces s on s.id=ds.space_id
        where ds.deal_id=d.id and s.edition_id=p_edition_id),to_char(d.created_at, 'DD/MM/YYYY'))
      from public.deals d left join public.companies company on company.id=d.company_id
      left join lateral (select ct.number from public.contracts ct
        where ct.deal_id=d.id and ct.edition_id=p_edition_id order by ct.created_at desc limit 1) c on true
      where p_kind='deal' and d.edition_id=p_edition_id
    union all
    select i.id, concat_ws(' · ',case i.kind when 'entrega' then 'Entrega' else 'Devolução' end,s.code),
      concat_ws(' · ',company.trade_name,to_char(i.scheduled_for,'DD/MM/YYYY'))
      from public.inspections i left join public.spaces s on i.space_id=s.id and s.edition_id=p_edition_id
        left join public.companies company on company.id=i.company_id
      where p_kind='inspection' and i.edition_id=p_edition_id
    union all
    select i.id, concat('Parcela ',i.number), concat_ws(' · ', c.number, to_char(i.due_date,'DD/MM/YYYY'))
      from public.installments i left join public.contracts c on c.id=i.contract_id and c.edition_id=p_edition_id
      where p_kind='installment' and i.edition_id=p_edition_id
  )
  select x.* from choices x
  where public.can_write('agenda') and p_edition_id is not null
    and (p_id is null or x.id=p_id)
    and position(lower(trim(coalesce(p_query,''))) in lower(concat_ws(' ', x.label, x.detail)))>0
  order by x.label, x.detail, x.id limit 40
$$;
revoke execute on function public.search_activity_origins(uuid,text,text,uuid) from public, anon;
grant execute on function public.search_activity_origins(uuid,text,text,uuid) to authenticated;
--> statement-breakpoint
-- Manter o invocador e as políticas restritivas da privacidade comercial.
-- Só a consulta limitada de perfis acima necessita privilégios do proprietário.
create or replace function public.save_activity(
 p_activity_id uuid,p_edition_id uuid,p_title text,p_description text,p_kind text,p_category_id uuid,
 p_start_local timestamp without time zone,p_end_local timestamp without time zone,p_all_day boolean,
 p_location text,p_primary_assignee uuid,p_assignee_ids uuid[],p_commission_ids uuid[],
 p_related_type text,p_related_id uuid,p_expected_version integer,p_idempotency_key text
) returns uuid language plpgsql security invoker set search_path = pg_catalog,public as $$
declare
 v_id uuid;
 v_version integer;
 v_timezone text;
 v_start timestamptz;
 v_end timestamptz;
 v_related_type text;
 v_related_id uuid;
 v_assignees uuid[] := array_remove(array_append(coalesce(p_assignee_ids, array[]::uuid[]),p_primary_assignee),null);
begin
  if not public.can_write('agenda') then raise exception 'Sem permissão' using errcode='42501'; end if;
  select timezone into v_timezone from public.editions where id=p_edition_id;
  if not found then raise exception 'Edição não encontrada'; end if;
  if p_activity_id is null and p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_edition_id::text || ':' || p_idempotency_key,0));
    select id into v_id from public.activities
      where edition_id=p_edition_id and idempotency_key=p_idempotency_key and created_by=auth.uid();
    if found then return v_id; end if;
  elsif p_activity_id is not null then
    select id,version,related_type,related_id into v_id,v_version,v_related_type,v_related_id
      from public.activities where id=p_activity_id and edition_id=p_edition_id for update;
    if not found then raise exception 'Atividade não encontrada'; end if;
    if v_version is distinct from p_expected_version then
      raise exception 'A atividade foi alterada por outra pessoa. Recarregue antes de salvar.';
    end if;
  end if;
  if coalesce(trim(p_title),'') = '' then raise exception 'Informe o título'; end if;
  if p_start_local is null and p_end_local is not null then raise exception 'Informe o início antes do fim'; end if;
  v_start := p_start_local at time zone coalesce(v_timezone,'America/Sao_Paulo');
  v_end := p_end_local at time zone coalesce(v_timezone,'America/Sao_Paulo');
  if v_end < v_start then raise exception 'O fim não pode ser anterior ao início'; end if;
  if p_category_id is not null and not exists (
    select 1 from public.activity_categories where id=p_category_id and edition_id=p_edition_id
  ) then raise exception 'Categoria inválida'; end if;
  if exists (
    select 1 from unnest(p_commission_ids) x
    where not exists (select 1 from public.commissions c where c.id=x and c.edition_id=p_edition_id)
  ) then raise exception 'Comissão inválida'; end if;
  if exists (
    select 1 from unnest(v_assignees) x
    where not exists (select 1 from public.get_agenda_people() p where p.id=x)
  ) then raise exception 'Responsável inválido'; end if;
  if p_related_id is distinct from v_related_id or p_related_type is distinct from v_related_type then
    perform public.validate_activity_reference(p_edition_id,p_related_type,p_related_id);
    if p_related_id is not null and not exists (
      select 1 from public.search_activity_origins(p_edition_id,p_related_type,'',p_related_id)
    ) then raise exception 'Vínculo indisponível nesta edição' using errcode='42501'; end if;
  end if;
  if p_activity_id is null then
    insert into public.activities(edition_id,title,description,kind,category_id,start_at,end_at,all_day,location,assignee_id,related_type,related_id,created_by,idempotency_key)
    values(p_edition_id,trim(p_title),nullif(trim(p_description),''),p_kind,p_category_id,v_start,v_end,coalesce(p_all_day,false),nullif(trim(p_location),''),p_primary_assignee,p_related_type,p_related_id,auth.uid(),p_idempotency_key)
    returning id,version into v_id,v_version;
  else
    update public.activities set title=trim(p_title),description=nullif(trim(p_description),''),kind=p_kind,
      category_id=p_category_id,start_at=v_start,end_at=v_end,all_day=coalesce(p_all_day,false),location=nullif(trim(p_location),''),
      assignee_id=p_primary_assignee,related_type=p_related_type,related_id=p_related_id,version=version+1
      where id=v_id returning version into v_version;
  end if;
  delete from public.activity_assignees where activity_id=v_id;
  insert into public.activity_assignees(activity_id,profile_id,is_primary)
    select distinct v_id,x,coalesce(x=p_primary_assignee,false) from unnest(v_assignees) x;
  delete from public.activity_commissions where activity_id=v_id;
  insert into public.activity_commissions(activity_id,commission_id)
    select distinct v_id,x from unnest(p_commission_ids) x;
  insert into public.activity_versions(activity_id,version,snapshot,actor)
    values(v_id,v_version,public.activity_snapshot(v_id),auth.uid());
  return v_id;
end $$;
