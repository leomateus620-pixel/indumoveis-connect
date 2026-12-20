-- Private, short-lived handoff between a verified connector batch and the Storage worker.
-- No object is readable through the application before person_change activates it.
create table public.person_portrait_transfer (
 id uuid primary key, edition_id uuid not null, person_id uuid not null, revision integer not null,
 actor uuid not null, original_hash text not null check(original_hash ~ '^[a-f0-9]{64}$'),
 thumb_hash text not null, detail_hash text not null,
 thumb text not null, detail text not null,
 expires_at timestamptz not null default now()+interval '2 hours',
 foreign key(edition_id,person_id) references public.eco_roster,
 unique(edition_id,person_id),
 check(length(thumb)<100000 and length(detail)<500000),
 check(encode(sha256(decode(thumb,'base64')),'hex')=thumb_hash and
       encode(sha256(decode(detail,'base64')),'hex')=detail_hash)
);
alter table public.person_portrait_transfer enable row level security;
revoke all on public.person_portrait_transfer from public,anon,authenticated,service_role;
grant select,delete on public.person_portrait_transfer to service_role;
revoke all on public.person_access from public,anon,authenticated,service_role;
grant select on public.person_access to service_role;
create index person_access_roster on public.person_access(edition_id,person_id);
alter policy profile_private on public.profiles using(id=(select auth.uid()) or (select public.has_role(auth.uid(),'admin')));
--> statement-breakpoint
-- For an existing account a confirmed provider and current email are mandatory.
-- A freshly claimed account can receive an OTP only after the atomic link.
create function public.guard_profile_connection() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if new.profile_id is not null and new.profile_id is distinct from old.profile_id then
  if not exists(select from auth.users u where u.id=new.profile_id and lower(u.email)=lower(new.email)
    and (u.email_confirmed_at is not null or exists(select from public.person_access a where a.person_id=new.id
     and a.state in ('creating','review') and a.actor=auth.uid() and u.raw_app_meta_data->>'central_operation'=a.operation::text)))
    or exists(select from auth.identities where lower(identity_data->>'email')=lower(new.email) and user_id<>new.profile_id)
    or exists(select from public.eco_invitations where person_id=new.id and state in ('requested','sending'))
    then raise exception 'Confirme a conta e conclua o convite antes de vincular.'; end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_profile_connection() from public,anon,authenticated;
create trigger guard_profile_connection before update of profile_id on public.eco_people
 for each row execute function public.guard_profile_connection();
--> statement-breakpoint
-- Approximate matches are review hints only. Never use folded text for a join.
create function public.person_hint(t text) returns text language sql immutable strict set search_path=pg_catalog as $$
 select translate(lower(normalize(trim(t),NFC)),'áàãâäéèêëíìîïóòõôöúùûüç','aaaaaeeeeiiiiooooouuuuc')
$$;
revoke all on function public.person_hint(text) from public,anon,authenticated;
create or replace function public.person_review(op uuid,ed uuid,items jsonb) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare item jsonb; result jsonb:='[]'; snapshot jsonb; nm text; mail text; src text; subject public.eco_people;
 profiles_found uuid[]; people_found uuid[]; conflict text; matches jsonb; prior uuid; area text;
begin
 perform public.person_operator(op,ed);
 for item in select value from jsonb_array_elements(items) loop
  nm:=lower(normalize(trim(item->>'nome'),NFC)); mail:=lower(trim(item->>'email'));
  src:='central-'||(item->>'ref');
  area:=case when item->>'ref' in ('L01','L02') then 'Comissão Central' else item->>'cargo_ou_comissao' end;
  select person_id into prior from public.eco_roster where edition_id=ed and source_key=src;
  people_found:=array(select id from public.eco_people where id=prior or lower(normalize(trim(name),NFC))=nm or lower(email)=mail order by id);
  select * into subject from public.eco_people where id=people_found[1];
  profiles_found:=array(select id from auth.users where lower(email)=mail or lower(normalize(trim(raw_user_meta_data->>'full_name'),NFC))=nm
   union select id from public.profiles where lower(email)=mail or lower(normalize(trim(full_name),NFC))=nm
   union select user_id from auth.identities where lower(identity_data->>'email')=mail or lower(normalize(trim(identity_data->>'full_name'),NFC))=nm order by 1);
  conflict:=case
    when item->>'ref'='L10' then 'Completar identidade'
    when item->>'ref'='L03' then 'Sem ocupante'
    when cardinality(people_found)>1 then 'Mais de uma pessoa'
    when subject.id is not null and (lower(normalize(trim(subject.name),NFC)) is distinct from nm or
      (mail is not null and lower(subject.email) is distinct from mail) or (prior is null and mail is null))
      then 'Conferir nome e contato existentes'
    when exists(select from public.eco_invitations i where i.person_id=subject.id and i.state<>'cancelled') then 'Convite em aberto'
    when cardinality(profiles_found)>1 or (cardinality(profiles_found)=1 and profiles_found[1] is distinct from subject.profile_id
      and not exists(select from auth.users u join public.profiles f on u.id=f.id
       where f.id=profiles_found[1] and lower(f.email)=mail and lower(u.email)=mail and u.deleted_at is null
       and coalesce(u.banned_until<=now(),true) and u.email_confirmed_at is not null
       and lower(normalize(trim(f.full_name),NFC))=nm and not exists(select from public.eco_people where profile_id=f.id)))
      then 'Conta ou provedor em revisão'
    when exists(select from public.contacts where lower(email)=mail) or exists(select from public.companies where lower(email)=mail)
      then 'Contato externo coincidente'
    end;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'active',is_active) order by id),'[]') into matches
   from public.commissions where edition_id=ed and (lower(normalize(trim(name),NFC))=lower(normalize(trim(area),NFC))
   or name=item->>'rotulo_catalogo_para_conferir');
  snapshot:=jsonb_build_object('ref',item->>'ref','person',subject.id,'revision',subject.revision,'account',coalesce(subject.profile_id,profiles_found[1]),
    'linked',subject.profile_id is not null,'known',prior is not null,'block',conflict,'areas',matches,
    'similar',nm is not null and (exists(select from public.eco_people where public.person_hint(name)=public.person_hint(nm) and lower(normalize(trim(name),NFC))<>nm)
      or exists(select from public.profiles where public.person_hint(full_name)=public.person_hint(nm) and lower(normalize(trim(full_name),NFC))<>nm)),
    'external',nm is not null and (exists(select from public.companies where position(public.person_hint(nm) in public.person_hint(concat_ws(' ',legal_name,trade_name)))>0)
     or exists(select from public.company_import_rows where position(public.person_hint(nm) in public.person_hint(source_values::text))>0)
     or exists(select from public.historical_sale_rows where position(public.person_hint(nm) in public.person_hint(payload::text))>0)
     or exists(select from public.company_participations where position(public.person_hint(nm) in public.person_hint(registration_snapshot::text))>0)
     or exists(select from public.contacts where position(public.person_hint(nm) in public.person_hint(name))>0)),
    'roles',array(select role from public.user_roles where user_id=coalesce(subject.profile_id,profiles_found[1]) order by role),
    'photo',(select sha256 from public.eco_portraits where person_id=subject.id and edition_id=ed and retired_at is null),
    'assigned',exists(select from public.eco_memberships where person_id=subject.id and edition_id=ed and origin=src and ends_on is null));
  result:=result||jsonb_build_array(snapshot||jsonb_build_object('version',encode(sha256(convert_to((snapshot||item)::text,'UTF8')),'hex')));
 end loop;
 return result;
end $$;
revoke all on function public.person_review(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.person_review(uuid,uuid,jsonb) to service_role;

