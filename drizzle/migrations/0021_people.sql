-- Global identities. No data import, password or business permission in this migration.
create table public.person_access (
  person_id uuid primary key references public.eco_people,
  edition_id uuid not null, operation uuid not null unique default gen_random_uuid(),
  revision int not null, actor uuid not null, approved_role public.app_role not null check(approved_role::text<>'admin'),
  policy jsonb not null, evidence text not null, profile_id uuid unique,
  state text not null default 'creating' check(state in ('creating','linked','sent','collected','review','revoked')),
  expires_at timestamptz not null default now()+interval '15 minutes',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (edition_id,person_id) references public.eco_roster
);
alter table public.person_access enable row level security;
revoke all on public.person_access from public,anon,authenticated;
grant select,update on public.person_access to service_role;
-- Direct reads no longer expose the contacts of all account holders.
create policy profile_private on public.profiles as restrictive for select to authenticated
using(id=auth.uid() or public.has_role(auth.uid(),'admin'));

create function public.identity_eligible(p_profile uuid,p_module text) returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$
 select exists(select from public.user_roles r join auth.users u on u.id=r.user_id
   where u.id=p_profile and u.deleted_at is null and coalesce(u.banned_until<=now(),true)
   and (r.role='admin' or exists(select from public.role_permissions m
       where m.role=r.role and m.module=p_module and m.can_write)))
$$;
revoke all on function public.identity_eligible(uuid,text) from public,anon,authenticated;

create function public.identity_assignment_guard() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare candidate uuid;
begin
 candidate:=(to_jsonb(new)->>tg_argv[0])::uuid;
 if auth.uid() is not null and candidate is not null and
    (tg_op='INSERT' or candidate is distinct from (to_jsonb(old)->>tg_argv[0])::uuid)
    and not public.identity_eligible(candidate,tg_argv[1]) then
   raise exception 'Escolha uma conta habilitada para a operação.' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function public.identity_assignment_guard() from public,anon,authenticated;
create trigger check_inspector before insert or update of inspector_id on public.inspections
 for each row execute function public.identity_assignment_guard('inspector_id','vistorias');
create trigger check_owner before insert or update of owner_id on public.deals
 for each row execute function public.identity_assignment_guard('owner_id','comercial');
--> statement-breakpoint
-- Match each module's restrictive row policies as well as its module grant.
create function public.identity_visible(p_module text,p_profile uuid,p_person uuid,ed uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select case
 when p_module='self' then p_profile=auth.uid()
 when p_module='admin' then public.has_role(auth.uid(),'admin')
 when not public.can_read(p_module) then false
 when p_module='agenda' then
   public.can_write('agenda') or exists(select from public.activities a where a.edition_id=ed
    and guided_sales_security.entity_visible('activity',a.id)
    and (a.assignee_id=p_profile or exists(select from public.activity_assignees l where l.activity_id=a.id and l.profile_id=p_profile)
     or exists(select from public.activity_people l where l.activity_id=a.id and l.person_id=p_person)))
 when p_profile is null then false
 when p_module in ('comercial','vistorias') and public.can_write(p_module)
  and public.identity_eligible(p_profile,p_module) then true
 when p_module='comercial' then exists(select from public.deals d where d.edition_id=ed
  and (d.owner_id=p_profile or exists(select from public.deal_events t where t.deal_id=d.id and t.actor=p_profile))
  and guided_sales_security.entity_visible('deal',d.id))
 when p_module='vistorias' then exists(select from public.inspections i where i.edition_id=ed
  and i.inspector_id=p_profile and guided_sales_security.entity_visible('inspection',i.id))
 when p_module='empresas' then exists(select from public.companies c where c.created_by=p_profile
  and guided_sales_security.entity_visible('company',c.id))
 when p_module='contratos' then exists(select from public.contract_versions v join public.contracts c on c.id=v.contract_id
  where c.edition_id=ed and v.created_by=p_profile and guided_sales_security.entity_visible('contract',c.id))
 when p_module='documentos' then exists(select from public.documents d where d.uploaded_by=p_profile
  and d.edition_id=ed and public.can_read_document(d.id))
 when p_module='financeiro' then exists(select from public.payments p join public.installments i on i.id=p.installment_id
  where i.edition_id=ed and p.created_by=p_profile and guided_sales_security.entity_visible('installment',i.id))
 else false end
$$;
revoke all on function public.identity_visible(text,uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.eco_can_read_portrait(object_name text)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select exists(select from public.eco_portraits t join public.editions e on e.id=t.edition_id and e.is_active
   join public.eco_people p on p.id=t.person_id
   where t.retired_at is null and object_name in (t.id::text||'/thumb.webp',t.id::text||'/detail.webp')
   and (public.can_read('ecossistema') or p.profile_id=auth.uid() or exists(
     select from unnest(array['agenda','comercial','empresas','vistorias','documentos','contratos','financeiro']) m
     where public.identity_visible(m,p.profile_id,p.id,e.id))))
$$;

create function public.get_identities(p_module text) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'personId',p.id,'full_name',coalesce(p.name,f.full_name),
  'avatar_url',case when p.id is null then f.avatar_url end,'portrait',t.id,
  'eligible',p_module in ('comercial','vistorias') and public.can_write(p_module) and public.identity_eligible(f.id,p_module))
  ||case when p_module in ('admin','self') then jsonb_build_object(
    'email',coalesce(u.email,f.email),'contact',p.email,'confirmed',u.email_confirmed_at is not null,
    'suspended',u.id is null or u.deleted_at is not null or u.banned_until>now(),
    'memberships',array(select case when m.kind='commission' and m.title='Integra' then c.name
      else concat_ws(' · ',m.title,c.name) end from public.eco_memberships m
      left join public.commissions c on c.id=m.commission_id and c.is_active
      where m.person_id=p.id and m.edition_id=e.id and m.starts_on<=current_date and coalesce(m.ends_on>=current_date,true)
      and (m.commission_id is null or c.id is not null)),
    'pickup',exists(select from public.person_access a where a.profile_id=auth.uid() and a.profile_id=f.id
     and a.state='sent' and a.expires_at>now() and u.email_confirmed_at is not null))
    else '{}'::jsonb end order by coalesce(p.name,f.full_name),f.id),'[]')
 from public.profiles f left join auth.users u on u.id=f.id left join public.eco_people p on p.profile_id=f.id
 left join public.editions e on e.is_active
 left join public.eco_portraits t on t.person_id=p.id and t.edition_id=e.id and t.retired_at is null
 where public.identity_visible(p_module,f.id,p.id,e.id)
$$;
revoke all on function public.get_identities(text) from public,anon;
grant execute on function public.get_identities(text) to authenticated;
--> statement-breakpoint
create or replace function public.get_agenda_people()
returns table(id uuid,full_name text,email text)
language sql stable security definer set search_path=pg_catalog,public as $$
 select f.id,coalesce(p.name,f.full_name)::text,null::text from public.profiles f left join public.eco_people p on p.profile_id=f.id
 join public.editions e on e.is_active
 where public.identity_visible('agenda',f.id,p.id,e.id) and exists(select from public.user_roles r where r.user_id=f.id)
 and not exists(select from auth.users u where u.id=f.id and (u.deleted_at is not null or u.banned_until>now()))
 order by 2,1
$$;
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
    if not public.can_write('agenda') or not public.can_read('agenda')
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
create or replace function public.get_eco_attendees(p_edition_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  if not public.can_read('agenda') then raise exception 'Sem permissão' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('personId',p.id,'portrait',(select id from public.eco_portraits where person_id=p.id and edition_id=p_edition_id and retired_at is null),'full_name',p.name,
      'id',case when exists(select from public.user_roles where user_id=p.profile_id) then p.profile_id::text else 'person_'||p.id::text end,
      'commissions',array(select distinct m.commission_id from public.eco_memberships m join public.commissions c
        on c.id=m.commission_id and c.edition_id=m.edition_id and c.is_active
        where m.edition_id=p_edition_id and m.person_id=p.id and m.starts_on<=current_date and (m.ends_on is null or m.ends_on>=current_date))
    ) order by p.name,p.id),'[]') from public.eco_people p join public.eco_roster r on r.person_id=p.id
    join public.editions e on e.id=r.edition_id and e.is_active where r.edition_id=p_edition_id and public.identity_visible('agenda',p.profile_id,p.id,p_edition_id));
end $$;
--> statement-breakpoint
-- Only the authenticated server can supply an operator. No browser-supplied actor.
create function public.person_operator(op uuid,ed uuid) returns void
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if not exists(select from auth.users u where u.id=op and u.deleted_at is null and coalesce(u.banned_until<=now(),true))
 or not public.has_role(op,'admin') or not exists(select from public.editions where id=ed and is_active)
 then raise exception 'Confira o administrador e a edição ativa.' using errcode='42501'; end if;
end $$;
revoke all on function public.person_operator(uuid,uuid) from public,anon,authenticated;

create function public.person_review(op uuid,ed uuid,items jsonb) returns jsonb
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
    'external',nm is not null and (exists(select from public.companies where position(nm in lower(concat_ws(' ',legal_name,trade_name)))>0)
     or exists(select from public.company_import_rows where position(nm in lower(source_values::text))>0)
     or exists(select from public.historical_sale_rows where position(nm in lower(payload::text))>0)
     or exists(select from public.company_participations where position(nm in lower(registration_snapshot::text))>0)
     or exists(select from public.contacts where position(nm in lower(name))>0)),
    'roles',array(select role from public.user_roles where user_id=coalesce(subject.profile_id,profiles_found[1]) order by role),
    'photo',(select sha256 from public.eco_portraits where person_id=subject.id and edition_id=ed and retired_at is null),
    'assigned',exists(select from public.eco_memberships where person_id=subject.id and edition_id=ed and origin=src and ends_on is null));
  result:=result||jsonb_build_array(snapshot||jsonb_build_object('version',encode(sha256(convert_to((snapshot||item)::text,'UTF8')),'hex')));
 end loop;
 return result;
end $$;
revoke all on function public.person_review(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.person_review(uuid,uuid,jsonb) to service_role;

create function public.person_apply(op uuid,ed uuid,item jsonb,expected text,unit text,evidence text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare review jsonb; subject uuid; area uuid; src text:='central-'||(item->>'ref'); label text:=item->>'cargo_ou_comissao';
 kind_id text:=case item->>'tipo' when 'cargo' then 'office' when 'cargo_externo' then 'entity' else 'commission' end;
 added int:=0; v int; changed int:=0;
begin
 perform public.person_operator(op,ed);
 perform pg_advisory_xact_lock(hashtextextended('central:'||ed,0));
 perform 1 from public.editions where id=ed and is_active for share;
 if not found then raise exception 'Edição alterada'; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(item->>'email'),0));
 lock table public.commissions in share row exclusive mode;
 perform 1 from public.eco_people where lower(normalize(trim(name),NFC))=lower(normalize(trim(item->>'nome'),NFC)) or lower(email)=lower(item->>'email') for update;
 review:=public.person_review(op,ed,jsonb_build_array(item))->0;
 if expected is distinct from review->>'version' or review->>'block' is not null or nullif(trim(evidence),'') is null
  then raise exception 'Linha alterada ou pendente. Confira novamente.' using errcode='40001'; end if;
 if unit='new' then
  if item->>'tipo'<>'comissao' or exists(select from public.commissions where edition_id=ed and lower(trim(name))=lower(trim(label)))
  then raise exception 'Revise o catálogo'; end if;
  insert into public.commissions(edition_id,slug,name) values(ed,lower(src),label) returning id into area;
 elsif unit='entity' and kind_id='entity' then area:=null;
 elsif unit is not null then
  select id into strict area from public.commissions where edition_id=ed and id=unit::uuid and is_active;
 end if;
 if item->>'ref'='L12' then
   if area is null then raise exception 'Confirme a comissão'; end if;
 elsif item->>'nome' is not null then
  subject:=(review->>'person')::uuid;
  if subject is null then
   insert into public.eco_people(name,email) values(item->>'nome',item->>'email') returning id into subject;
   added:=1;
  end if;
  insert into public.eco_roster(edition_id,person_id,source_key,source_version,source_hash,source_ref,review,created_by)
   values(ed,subject,src,'central-v1',encode(sha256(convert_to(item::text,'UTF8')),'hex'),item->>'ref',unit is null,op)
   on conflict(edition_id,person_id) do nothing;
  if unit is not null and not (review->>'assigned')::boolean then
   insert into public.eco_memberships(edition_id,person_id,commission_id,kind,title,origin,evidence,created_by)
    values(ed,subject,area,kind_id,case when kind_id='commission' then 'Integra' else label end,src,evidence,op)
    on conflict do nothing;
   get diagnostics changed=row_count;
   update public.eco_roster set review=false where edition_id=ed and person_id=subject and source_key=src;
  end if;
  update public.eco_people set revision=revision+changed where id=subject returning revision into v;
 end if;
 insert into public.eco_history(edition_id,actor,person_id,action,source,changes)
 values(ed,op,subject,'apply',src,jsonb_build_object('title',label,'unit',area,'new',added,'membership',changed,'evidence',evidence,'revision',v));
 return jsonb_build_object('id',subject,'revision',v,'new',added,'membership',changed);
end $$;
revoke all on function public.person_apply(uuid,uuid,jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.person_apply(uuid,uuid,jsonb,text,text,text) to service_role;
--> statement-breakpoint
create function public.person_directory(ed uuid) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 perform public.person_operator(auth.uid(),ed);
 return jsonb_build_object('people',(select coalesce(jsonb_agg(jsonb_build_object(
  'id',p.id,'name',p.name,'email',p.email,'revision',p.revision,'profile',p.profile_id,'portrait',t.id,
  'ref',r.source_ref,'review',r.review,'invitation',i.state,'delivery',case when a.state in ('sent','linked','creating') and a.expires_at<=now() then 'expired' else a.state end,
  'links',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'title',m.title,'kind',m.kind,'area',m.commission_id,'since',m.starts_on)
   order by m.title) from public.eco_memberships m where m.edition_id=ed and m.person_id=p.id and m.starts_on<=current_date and coalesce(m.ends_on>=current_date,true)),'[]')
 ) order by p.name),'[]') from public.eco_people p left join public.eco_roster r on r.person_id=p.id and r.edition_id=ed
 left join public.eco_portraits t on t.edition_id=ed and t.person_id=p.id and t.retired_at is null
 left join public.person_access a on a.person_id=p.id
 left join public.eco_invitations i on i.person_id=p.id and i.state<>'cancelled'),
 'areas',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name),'[]') from public.commissions where edition_id=ed and is_active));
end $$;
revoke all on function public.person_directory(uuid) from public,anon;
grant execute on function public.person_directory(uuid) to authenticated;

create function public.person_change(op uuid,ed uuid,subject uuid,expected int,action_key text,info jsonb)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare p public.eco_people; nm text:=normalize(trim(info->>'name'),NFC); mail text:=nullif(trim(info->>'email'),'');
 area uuid:=(info->>'area')::uuid; img uuid:=(info->>'portrait')::uuid; evidence text:=trim(info->>'evidence');
begin
 perform public.person_operator(op,ed);
 if nullif(evidence,'') is null then raise exception 'Informe a evidência'; end if;
 perform pg_advisory_xact_lock(hashtextextended('central:'||ed,0));
 if subject is not null then
  select * into strict p from public.eco_people where id=subject and revision=expected for update;
  if exists(select from public.person_access where person_id=p.id and state in ('creating','linked','sent') and expires_at>now())
  or exists(select from public.eco_invitations where person_id=p.id and state in ('requested','sending')) then raise exception 'Conclua a solicitação pendente'; end if;
 end if;
 if action_key in ('new','edit') then
  if mail is not null then perform pg_advisory_xact_lock(hashtextextended(lower(mail),0)); end if;
  if nm is null or position(' ' in nm)<2 or exists(select from public.eco_people where id is distinct from subject and
      (lower(email)=lower(mail) or lower(normalize(trim(name),NFC))=lower(nm))) or
     (mail is not null and lower(p.email) is distinct from lower(mail) and (
      exists(select from auth.users where id is distinct from p.profile_id and lower(email)=lower(mail))
      or exists(select from auth.identities where user_id is distinct from p.profile_id and lower(identity_data->>'email')=lower(mail))
      or exists(select from public.profiles where id is distinct from p.profile_id and lower(email)=lower(mail))
      or exists(select from public.contacts where lower(email)=lower(mail))
      or exists(select from public.companies where lower(email)=lower(mail)))) then
     raise exception 'Confira nome completo, homônimos e contato.'; end if;
  if action_key='new' and subject is null then
   insert into public.eco_people(name,email) values(nm,mail) returning id into subject;
  elsif action_key='edit' and subject is not null then
   update public.eco_people set name=nm,email=mail where id=subject;
  else raise exception 'Operação inválida'; end if;
 elsif subject is null then raise exception 'Pessoa obrigatória';
 end if;
 insert into public.eco_roster(edition_id,person_id,source_key,source_version,source_hash,source_ref,created_by)
 values(ed,subject,'admin-'||subject,'1',encode(sha256(convert_to(info::text,'UTF8')),'hex'),'manual',op)
 on conflict(edition_id,person_id) do nothing;
 if action_key='add' then
  if area is not null and not exists(select from public.commissions where id=area and edition_id=ed and is_active) then raise exception 'Área indisponível'; end if;
  insert into public.eco_memberships(edition_id,person_id,commission_id,kind,title,origin,evidence,created_by)
  values(ed,subject,area,info->>'kind',trim(info->>'title'),'admin',evidence,op);
  update public.eco_roster set review=false where edition_id=ed and person_id=subject;
 elsif action_key='end' then
  update public.eco_memberships set ends_on=current_date where id=(info->>'link')::uuid and person_id=subject and edition_id=ed and ends_on is null;
  if not found then raise exception 'Vínculo alterado'; end if;
 elsif action_key='portrait' then
  if (select count(distinct name) from storage.objects where bucket_id='eco-portraits'
     and name in (img::text||'/thumb.webp',img::text||'/detail.webp'))<>2 then raise exception 'Retrato incompleto'; end if;
  update public.eco_portraits set retired_at=now() where person_id=subject and edition_id=ed and retired_at is null;
  insert into public.eco_portraits(id,person_id,edition_id,sha256,proof,created_by)
  values(img,subject,ed,info->>'sha256',evidence,op);
 elsif action_key not in ('new','edit') then raise exception 'Operação inválida'; end if;
 update public.eco_people set revision=revision+1 where id=subject;
 insert into public.eco_history(edition_id,actor,person_id,action,source,changes)
 values(ed,op,subject,action_key,'admin',info||jsonb_build_object('previous',expected));
 return subject;
end $$;
revoke all on function public.person_change(uuid,uuid,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.person_change(uuid,uuid,uuid,integer,text,jsonb) to service_role;

-- Claim and invitation serialize on the person and contact in the same order.
create function public.guard_person_invite() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if new.state in ('requested','sending') and exists(select from public.person_access where person_id=new.person_id)
 then raise exception 'Acesso em conferência'; end if;
 return new;
end $$;
revoke all on function public.guard_person_invite() from public,anon,authenticated;
create trigger guard_person_invite before insert or update on public.eco_invitations
for each row execute function public.guard_person_invite();

create function public.person_claim(op uuid,ed uuid,subject uuid,expected int,scope public.app_role,approved jsonb,evidence text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare p public.eco_people; ticket uuid;
begin
 perform public.person_operator(op,ed);
 select * into strict p from public.eco_people where id=subject and revision=expected and profile_id is null and email is not null for update;
 perform pg_advisory_xact_lock(hashtextextended(lower(p.email),0));
 if scope='admin' or length(coalesce(trim(evidence),''))<6 or approved is null or approved is distinct from
    (select jsonb_object_agg(module,jsonb_build_array(can_read or can_write,can_write)) from public.role_permissions where role=scope)
   or exists(select from public.eco_invitations where person_id=p.id and state<>'cancelled')
   or exists(select from auth.users where lower(email)=lower(p.email))
   or exists(select from auth.identities where lower(identity_data->>'email')=lower(p.email))
   or exists(select from public.profiles where lower(email)=lower(p.email))
   or exists(select from public.contacts where lower(email)=lower(p.email))
   or exists(select from public.companies where lower(email)=lower(p.email))
   then raise exception 'Revise contato, acesso e escopo.'; end if;
 insert into public.person_access(person_id,edition_id,revision,actor,approved_role,policy,evidence)
 values(subject,ed,expected,op,scope,approved,evidence) returning operation into ticket;
 insert into public.eco_history(edition_id,actor,person_id,action,source,changes)
 values(ed,op,subject,'claim','admin',jsonb_build_object('role',scope,'operation',ticket));
 return jsonb_build_object('ticket',ticket,'name',p.name,'email',p.email);
end $$;
revoke all on function public.person_claim(uuid,uuid,uuid,integer,public.app_role,jsonb,text) from public,anon,authenticated;
grant execute on function public.person_claim(uuid,uuid,uuid,integer,public.app_role,jsonb,text) to service_role;

create function public.person_finish(ticket uuid,account uuid) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare a public.person_access; p public.eco_people;
begin
 select * into strict a from public.person_access where operation=ticket and actor=auth.uid() and state in ('creating','review') for update;
 perform public.person_operator(auth.uid(),a.edition_id);
 select * into strict p from public.eco_people where id=a.person_id and revision=a.revision and profile_id is null for update;
 if not exists(select from auth.users where id=account and lower(email)=lower(p.email) and raw_app_meta_data->>'central_operation'=ticket::text)
   or exists(select from public.user_roles where user_id=account)
   or a.policy is distinct from (select jsonb_object_agg(module,jsonb_build_array(can_read or can_write,can_write)) from public.role_permissions where role=a.approved_role)
   then raise exception 'Acesso em revisão'; end if;
 insert into public.profiles(id,email,full_name) values(account,p.email,p.name) on conflict(id) do nothing;
 insert into public.user_roles(user_id,role) values(account,a.approved_role);
 perform public.eco_link_profile(a.edition_id,p.id,p.revision,account,a.evidence);
 update public.person_access set profile_id=account,state='linked',updated_at=now() where operation=ticket;
end $$;
revoke all on function public.person_finish(uuid,uuid) from public,anon;
grant execute on function public.person_finish(uuid,uuid) to authenticated;
--> statement-breakpoint
-- The encrypted delivery itself lives outside PostgreSQL. Transitions contain no secret.
create function public.delivery_transition(ticket uuid,actor_id uuid,next_state text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare a public.person_access;
begin
 select * into strict a from public.person_access where operation=ticket for update;
 if next_state='collected' then
   if a.state<>'sent' or a.expires_at<=now() or a.profile_id is distinct from actor_id or
    not exists(select from auth.users u join public.eco_people p on p.profile_id=u.id
      where u.id=actor_id and p.id=a.person_id and lower(u.email)=lower(p.email) and u.email_confirmed_at is not null
      and u.deleted_at is null and coalesce(u.banned_until<=now(),true) and u.raw_app_meta_data->>'central_operation'=ticket::text)
    then raise exception 'Retirada indisponível'; end if;
 else
   perform public.person_operator(actor_id,a.edition_id);
   if not ((a.state='linked' and next_state='sent' and a.expires_at>now())
       or (a.state in ('creating','linked','sent') and next_state in ('revoked','review'))
       or (a.state='review' and next_state='revoked'))
    then raise exception 'Transição indisponível'; end if;
 end if;
 update public.person_access set state=next_state,updated_at=now() where operation=ticket;
 insert into public.eco_history(edition_id,actor,person_id,action,source,changes)
 values(a.edition_id,actor_id,a.person_id,next_state,'delivery',jsonb_build_object('operation',ticket));
 return a.person_id;
end $$;
revoke all on function public.delivery_transition(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.delivery_transition(uuid,uuid,text) to service_role;
grant select on public.eco_portraits,public.eco_people,public.eco_invitations to service_role;
grant update(state) on public.eco_invitations to service_role;
