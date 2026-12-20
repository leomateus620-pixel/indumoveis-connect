-- No roster, grants of business roles or invitations are part of this migration.
create table if not exists public.eco_people (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(trim(name)) between 2 and 180),
  email text check(email=trim(email) and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  profile_id uuid unique references public.profiles(id),
  revision integer not null default 1,
  created_at timestamptz not null default now()
);
create unique index if not exists eco_email on public.eco_people(lower(email)) where email is not null;
create table if not exists public.eco_roster (
  edition_id uuid not null references public.editions(id), person_id uuid not null references public.eco_people(id),
  source_key text not null, source_version text not null, source_hash text not null, source_ref text not null,
  review boolean not null default false, created_by uuid not null, created_at timestamptz not null default now(),
  primary key(edition_id,person_id),unique(edition_id,source_key)
);
create unique index if not exists commissions_scope on public.commissions(edition_id,id);
create table if not exists public.eco_memberships (
  id uuid primary key default gen_random_uuid(),edition_id uuid not null, person_id uuid not null,commission_id uuid,
  kind text not null check(kind in ('commission','office','entity')), title text not null check(length(trim(title))>0),
  starts_on date not null default current_date, ends_on date check(ends_on>=starts_on),
  origin text not null, evidence text not null check(length(trim(evidence))>0), created_by uuid not null, created_at timestamptz not null default now(),
  foreign key(edition_id,person_id) references public.eco_roster,
  foreign key(edition_id,commission_id) references public.commissions(edition_id,id),
  check((kind='entity' and commission_id is null) or (kind<>'entity' and commission_id is not null))
);
create unique index if not exists eco_current_role on public.eco_memberships(edition_id,person_id,commission_id,kind,lower(title)) nulls not distinct where ends_on is null;
create table if not exists public.eco_history (
  id uuid primary key default gen_random_uuid(), edition_id uuid not null references public.editions(id),
  actor uuid not null, created_at timestamptz not null default now(), person_id uuid, action text not null,
  source text not null, changes jsonb not null
);
create table if not exists public.eco_portraits (
  id uuid primary key default gen_random_uuid(),edition_id uuid not null,person_id uuid not null,
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'), proof text not null check(length(trim(proof))>0),
  created_by uuid not null,created_at timestamptz not null default now(),retired_at timestamptz,
  foreign key(edition_id,person_id) references public.eco_roster,
  unique(edition_id,person_id,sha256)
);
create unique index if not exists eco_current_portrait on public.eco_portraits(edition_id,person_id) where retired_at is null;
create table if not exists public.eco_invitations (
  id uuid primary key default gen_random_uuid(),edition_id uuid not null, person_id uuid not null, revision integer not null,
  state text not null check(state in ('requested','sending','sent','review','cancelled')),
  requested_by uuid not null, requested_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz,
  foreign key(edition_id,person_id) references public.eco_roster
);
create unique index if not exists eco_pending_invitation on public.eco_invitations(person_id) where state<>'cancelled';
create unique index if not exists activities_scope on public.activities(edition_id,id);
create table if not exists public.activity_people (
  edition_id uuid not null,activity_id uuid not null,person_id uuid not null,is_primary boolean not null default false,
  primary key(activity_id,person_id),foreign key(edition_id,person_id) references public.eco_roster,
  foreign key(edition_id,activity_id) references public.activities(edition_id,id) on delete cascade
);
create unique index if not exists one_organizational_primary on public.activity_people(activity_id) where is_primary;
do $$
declare t text;
begin
  foreach t in array array['eco_people','eco_roster','eco_memberships','eco_history','eco_portraits','eco_invitations','activity_people'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
end $$;
--> statement-breakpoint
-- Only the private storage namespace, never an upload or signed public link.
do $$ begin
  if exists(select from storage.buckets where id='eco-portraits' and public) then raise exception 'Bucket não privado'; end if;
end $$;
create or replace function public.eco_can_read_portrait(object_name text)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select public.can_read('ecossistema') and exists(
  select from public.eco_portraits p join public.editions e on e.id=p.edition_id and e.is_active
  where p.retired_at is null and object_name in (p.id::text||'/thumb.webp',p.id::text||'/detail.webp'))
$$;
revoke all on function public.eco_can_read_portrait(text) from public,anon;
grant execute on function public.eco_can_read_portrait(text) to authenticated;
drop policy if exists eco_portrait_read on storage.objects;
create policy eco_portrait_read on storage.objects for select to authenticated
 using(bucket_id='eco-portraits' and public.eco_can_read_portrait(name));
--> statement-breakpoint
create or replace function public.get_ecosystem(p_edition_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  contact boolean:=public.can_read('contatos_ecossistema');
  manage boolean:=public.can_write('ecossistema');
  admin boolean:=public.has_role(auth.uid(),'admin');
  doc jsonb;
begin
  if not public.can_read('ecossistema') or not exists(select from public.editions where id=p_edition_id and is_active)
    then raise exception 'Sem permissão nesta edição' using errcode='42501'; end if;
  with areas as (
    select id,name,is_coordinating from public.commissions where edition_id=p_edition_id and is_active
  ), people as (
    select p.id,p.name,p.email,p.revision,p.profile_id,r.review,photo.id as portrait,i.state
      from public.eco_roster r join public.eco_people p on p.id=r.person_id
      left join public.eco_portraits photo on photo.edition_id=r.edition_id and photo.person_id=p.id and photo.retired_at is null
      left join public.eco_invitations i on i.edition_id=r.edition_id and i.person_id=p.id and i.state<>'cancelled'
      where r.edition_id=p_edition_id
  ), links as (
    select m.person_id as "personId",m.commission_id as "commissionId",m.title,m.kind
      from public.eco_memberships m left join areas c on c.id=m.commission_id
      where m.edition_id=p_edition_id and m.starts_on<=current_date and (m.ends_on is null or m.ends_on>=current_date)
        and (m.commission_id is null or c.id is not null)
  )
  select jsonb_build_object(
    'editionId',p_edition_id,'peopleCount',(select count(*) from people),'areaCount',(select count(*) from areas),
    'areas',coalesce((select jsonb_agg(to_jsonb(a) order by a.is_coordinating desc,a.name) from areas a),'[]'),
    'links',coalesce((select jsonb_agg(to_jsonb(l) order by l.title) from links l),'[]'),
    'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'portrait',p.portrait)
      || case when contact then jsonb_build_object('email',p.email) else '{}'::jsonb end
      || case when manage then jsonb_build_object('revision',p.revision,'review',p.review,'linked',p.profile_id is not null) else '{}'::jsonb end
      || case when admin then jsonb_build_object('invitation',p.state) else '{}'::jsonb end
      || case when public.can_read('agenda') then jsonb_build_object('agendaId',
          case when exists(select from public.user_roles where user_id=p.profile_id) then p.profile_id::text else 'person_'||p.id::text end)
         else '{}'::jsonb end order by p.name,p.id) from people p),'[]')
  ) into doc;
  return doc;
end $$;
revoke all on function public.get_ecosystem(uuid) from public,anon;
grant execute on function public.get_ecosystem(uuid) to authenticated;
--> statement-breakpoint
create or replace function public.eco_add_email(p_edition_id uuid,p_person uuid,p_revision integer,p_email text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_email text:=normalize(trim(p_email),NFC);
begin
  if not (public.can_write('ecossistema') and public.can_write('contatos_ecossistema')) then
    raise exception 'Sem permissão' using errcode='42501'; end if;
  if v_email is null or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'E-mail inválido'; end if;
  perform pg_advisory_xact_lock(hashtextextended(lower(v_email),0));
  if exists(select from public.eco_people where lower(email)=lower(v_email))
    or exists(select from auth.users where lower(email)=lower(v_email))
    or exists(select from public.profiles where lower(email)=lower(v_email))
    or exists(select from public.contacts where lower(email)=lower(v_email))
    then raise exception 'O contato exige revisão de identidade.'; end if;
  update public.eco_people p set email=v_email,revision=revision+1
   from public.eco_roster r join public.editions e on e.id=r.edition_id and e.is_active
   where p.id=p_person and p.revision=p_revision and p.email is null and r.edition_id=p_edition_id and r.person_id=p.id;
  if not found then raise exception 'Cadastro alterado. Atualize a ficha.' using errcode='40001'; end if;
  insert into public.eco_history(edition_id,actor,person_id,action,source,changes)
    values(p_edition_id,auth.uid(),p_person,'email','diretório',jsonb_build_object('email',v_email,'revision',p_revision+1));
end $$;
revoke all on function public.eco_add_email(uuid,uuid,integer,text) from public,anon;
grant execute on function public.eco_add_email(uuid,uuid,integer,text) to authenticated;
--> statement-breakpoint
-- Separate request and administrative review. Only a server-side claim can yield a target.
create or replace function public.eco_invitation(p_edition_id uuid,p_person uuid,p_revision integer,p_action text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare p public.eco_people; token uuid;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Sem permissão' using errcode='42501'; end if;
  select u.* into p from public.eco_people u join public.eco_roster r on r.person_id=u.id
    join public.editions e on e.id=r.edition_id and e.is_active
    where r.edition_id=p_edition_id and u.id=p_person and u.revision=p_revision for update of u;
  if not found or p.email is null or p.profile_id is not null then raise exception 'Revise identidade, contato e acesso.'; end if;
  if p_action='cancel' then
    update public.eco_invitations set state='cancelled',decided_by=auth.uid(),decided_at=now()
      where person_id=p.id and state in ('requested','review') returning id into token;
  else
    perform pg_advisory_xact_lock(hashtextextended(lower(p.email),0));
    if exists(select from auth.users where lower(email)=lower(p.email)) or exists(select from public.profiles where lower(email)=lower(p.email))
      then raise exception 'Há um acesso ou convite a conferir.'; end if;
    if p_action='request' then
      insert into public.eco_invitations(edition_id,person_id,revision,state,requested_by)
        values(p_edition_id,p_person,p_revision,'requested',auth.uid()) returning id into token;
    elsif p_action='approve' then
      update public.eco_invitations set state='sending',decided_by=auth.uid(),decided_at=now()
        where edition_id=p_edition_id and person_id=p.id and revision=p_revision and state='requested' returning id into token;
    end if;
  end if;
  if token is null then raise exception 'Revise a solicitação antes de continuar.'; end if;
  return token;
end $$;
revoke all on function public.eco_invitation(uuid,uuid,integer,text) from public,anon;
grant execute on function public.eco_invitation(uuid,uuid,integer,text) to authenticated;
--> statement-breakpoint
-- Names for scheduling come only from the authorized directory. Contact data never enters a snapshot.
grant select on public.activity_people to authenticated;
drop policy if exists read_activity_people on public.activity_people;
create policy read_activity_people on public.activity_people for select to authenticated using (
  public.can_read('agenda') and exists(select from public.activities a where a.id=activity_id and a.edition_id=activity_people.edition_id)
);
create or replace function public.activity_snapshot(p_activity_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public as $$
  select to_jsonb(a) || jsonb_build_object(
    'assignees', coalesce((select jsonb_agg(jsonb_build_object('profile_id', aa.profile_id, 'is_primary', aa.is_primary) order by aa.is_primary desc, aa.profile_id) from public.activity_assignees aa where aa.activity_id = a.id), '[]'::jsonb),
    'people',coalesce((select jsonb_agg(jsonb_build_object('person_id',p.person_id,'is_primary',p.is_primary) order by p.person_id)
      from public.activity_people p where p.activity_id=a.id),'[]'::jsonb),
    'commissions', coalesce((select jsonb_agg(ac.commission_id order by ac.commission_id) from public.activity_commissions ac where ac.activity_id = a.id), '[]'::jsonb)
  ) from public.activities a where a.id = p_activity_id
$$;
-- A version is the atomic endpoint shared by the original save and the new invoker.
-- A missing payload means a legacy/status change: preserve organizational assignments.
create or replace function public.eco_finalize_activity()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  pending jsonb:=nullif(current_setting('indumoveis.activity_people',true),'')::jsonb;
  a public.activities;
  ids uuid[];
  lead_id uuid;
begin
  select * into strict a from public.activities where id=new.activity_id for update;
  if pending is not null then
    if not public.can_write('agenda') or not public.can_read('ecossistema')
      or not guided_sales_security.entity_visible('activity',a.id)
      or new.actor is distinct from auth.uid() or a.version is distinct from new.version
      or (pending->>'edition')::uuid is distinct from a.edition_id
      or not exists(select from public.editions where id=a.edition_id and is_active)
      or (pending->>'activity' is not null and (pending->>'activity')::uuid<>a.id)
      then raise exception 'Sem permissão para esta atribuição' using errcode='42501'; end if;
    lead_id:=(pending->>'primary')::uuid;
    ids:=array(select distinct x::uuid from jsonb_array_elements_text(pending->'ids') x union select lead_id where lead_id is not null);
    if exists(select from unnest(ids) uid where not exists (
      select from public.eco_roster r join public.eco_people p on p.id=r.person_id
      where r.edition_id=a.edition_id and p.id=uid and (
        not exists(select from public.user_roles where user_id=p.profile_id)
        or exists(select from public.activity_people old_link where old_link.activity_id=a.id and old_link.person_id=p.id)
      )
    )) then raise exception 'Participante inválido. Recarregue o diretório.'; end if;
    delete from public.activity_people where activity_id=a.id;
    insert into public.activity_people(edition_id,activity_id,person_id,is_primary)
      select a.edition_id,a.id,uid,coalesce(uid=lead_id,false) from unnest(ids) uid;
  end if;
  if exists(select from public.activity_people op join public.eco_people p on p.id=op.person_id
    where op.activity_id=a.id and ((op.is_primary and a.assignee_id is not null)
      or exists(select from public.activity_assignees aa where aa.activity_id=a.id and
        (aa.profile_id=p.profile_id or (aa.is_primary and op.is_primary))))) then
    raise exception 'Responsabilidade em conflito. Reabra a atividade no editor atualizado.';
  end if;
  new.snapshot:=jsonb_set(new.snapshot,'{people}',(public.activity_snapshot(a.id)->'people'));
  return new;
end $$;
revoke all on function public.eco_finalize_activity() from public,anon,authenticated;
drop trigger if exists finalize_organization on public.activity_versions;
create trigger finalize_organization before insert on public.activity_versions
  for each row execute function public.eco_finalize_activity();
--> statement-breakpoint
create or replace function public.save_activity_v2(
 p_activity_id uuid,p_edition_id uuid,p_title text,p_description text,p_kind text,p_category_id uuid,
 p_start_local timestamp without time zone,p_end_local timestamp without time zone,p_all_day boolean,
 p_location text,p_primary_assignee uuid,p_assignee_ids uuid[],p_commission_ids uuid[],
 p_related_type text,p_related_id uuid,p_expected_version integer,p_idempotency_key text,
 p_person_ids uuid[],p_primary_person uuid
) returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare saved uuid;
begin
 if p_primary_person is not null and p_primary_assignee is not null then raise exception 'Escolha um único responsável.'; end if;
 if p_person_ids is null then raise exception 'Informe os participantes.'; end if;
 perform set_config('indumoveis.activity_people',jsonb_build_object('edition',p_edition_id,'activity',p_activity_id,
   'ids',p_person_ids,'primary',p_primary_person)::text,true);
 saved:=public.save_activity(p_activity_id,p_edition_id,p_title,p_description,p_kind,p_category_id,p_start_local,
   p_end_local,p_all_day,p_location,p_primary_assignee,p_assignee_ids,p_commission_ids,p_related_type,p_related_id,
   p_expected_version,p_idempotency_key);
 perform set_config('indumoveis.activity_people','',true);
 return saved;
end $$;
revoke all on function public.save_activity_v2(uuid,uuid,text,text,text,uuid,timestamp,timestamp,boolean,text,uuid,uuid[],uuid[],text,uuid,integer,text,uuid[],uuid) from public,anon;
grant execute on function public.save_activity_v2(uuid,uuid,text,text,text,uuid,timestamp,timestamp,boolean,text,uuid,uuid[],uuid[],text,uuid,integer,text,uuid[],uuid) to authenticated;
--> statement-breakpoint
-- Profile association requires an individual review. It never changes a login or replays an assignment.
create or replace function public.eco_link_profile(p_edition_id uuid,p_person uuid,p_revision integer,p_profile uuid,p_evidence text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare subject public.eco_people;
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Sem permissão' using errcode='42501'; end if;
  select p.* into subject from public.eco_people p join public.eco_roster r on r.person_id=p.id
    join public.editions e on e.id=r.edition_id and e.is_active
    where r.edition_id=p_edition_id and p.id=p_person and p.revision=p_revision and p.profile_id is null for update of p;
  if not found or nullif(trim(p_evidence),'') is null or not exists(
    select from public.profiles p join auth.users u on p.id=u.id
    where p.id=p_profile and lower(p.email)=lower(subject.email) and lower(u.email)=lower(subject.email)
      and lower(normalize(trim(p.full_name),NFC))=lower(normalize(trim(subject.name),NFC))
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
      and exists(select from public.user_roles where user_id=p.id)
  ) or (select count(*) from auth.users where lower(email)=lower(subject.email))<>1
    or (select count(*) from public.profiles where lower(email)=lower(subject.email))<>1
    or exists(select from public.activity_people op join public.activity_assignees aa using(activity_id)
      where op.person_id=p_person and aa.profile_id=p_profile)
    then raise exception 'Vínculo em revisão'; end if;
  update public.eco_people set profile_id=p_profile,revision=revision+1 where id=p_person;
  insert into public.eco_history(edition_id,actor,person_id,action,source,changes)
    values(p_edition_id,auth.uid(),p_person,'profile',trim(p_evidence),jsonb_build_object('profile',p_profile,'revision',p_revision+1));
end $$;
revoke all on function public.eco_link_profile(uuid,uuid,integer,uuid,text) from public,anon;
grant execute on function public.eco_link_profile(uuid,uuid,integer,uuid,text) to authenticated;
--> statement-breakpoint
create or replace function public.get_eco_attendees(p_edition_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  if not public.can_read('agenda') or not public.can_read('ecossistema') then raise exception 'Sem permissão' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('personId',p.id,'full_name',p.name,
      'id',case when exists(select from public.user_roles where user_id=p.profile_id) then p.profile_id::text else 'person_'||p.id::text end,
      'commissions',array(select distinct m.commission_id from public.eco_memberships m join public.commissions c
        on c.id=m.commission_id and c.edition_id=m.edition_id and c.is_active
        where m.edition_id=p_edition_id and m.person_id=p.id and m.starts_on<=current_date and (m.ends_on is null or m.ends_on>=current_date))
    ) order by p.name,p.id),'[]') from public.eco_people p join public.eco_roster r on r.person_id=p.id
    join public.editions e on e.id=r.edition_id and e.is_active where r.edition_id=p_edition_id);
end $$;
revoke all on function public.get_eco_attendees(uuid) from public,anon;
grant execute on function public.get_eco_attendees(uuid) to authenticated;
