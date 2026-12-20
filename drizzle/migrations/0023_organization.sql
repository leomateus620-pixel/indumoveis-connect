-- Positions persist independently of their occupants. No inferred edges or institutional seed.
create table public.eco_positions (
 id uuid primary key default gen_random_uuid(), edition_id uuid not null,
 commission_id uuid not null, designation text check(designation in ('president','vice')),
 unique(edition_id,id), unique(edition_id,designation),
 foreign key(edition_id,commission_id) references public.commissions(edition_id,id)
);
alter table public.eco_memberships add column position_id uuid,
 add constraint eco_position_scope foreign key(edition_id,position_id) references public.eco_positions(edition_id,id),
 add constraint only_office_position check(position_id is null or kind='office');
create unique index eco_position_holder on public.eco_memberships(edition_id,position_id) where position_id is not null and ends_on is null;
create index eco_position_unit on public.eco_positions(edition_id,commission_id);
create index eco_position_history on public.eco_memberships(edition_id,position_id);

create table public.eco_relations (
 id uuid primary key default gen_random_uuid(),edition_id uuid not null references public.editions(id),
 parent_area uuid,parent_position uuid,child_area uuid,child_position uuid,
 kind text not null default 'command' check(kind='command'), display_order integer not null check(display_order>=0),
 evidence text not null check(length(trim(evidence)) between 6 and 400),
 confirmed_by uuid not null, starts_at timestamptz not null default transaction_timestamp(),
 ends_at timestamptz, ended_by uuid,check(ends_at is null or ends_at>=starts_at),
 check(num_nonnulls(parent_area,parent_position)=1 and num_nonnulls(child_area,child_position)=1),
 foreign key(edition_id,parent_area) references public.commissions(edition_id,id),
 foreign key(edition_id,child_area) references public.commissions(edition_id,id),
 foreign key(edition_id,parent_position) references public.eco_positions(edition_id,id),
 foreign key(edition_id,child_position) references public.eco_positions(edition_id,id)
);
create unique index eco_edge on public.eco_relations(edition_id,parent_area,parent_position,child_area,child_position) nulls not distinct where ends_at is null;
create index eco_edge_child on public.eco_relations(edition_id,child_area);
create index eco_edge_parent_position on public.eco_relations(edition_id,parent_position);
create index eco_edge_child_position on public.eco_relations(edition_id,child_position);
alter table public.eco_positions enable row level security;
alter table public.eco_relations enable row level security;
revoke all on public.eco_positions,public.eco_relations from public,anon,authenticated,service_role;
--> statement-breakpoint
-- The graph has a stable key for command and a separate, visible ID for today's holder.
create function public.eco_org_nodes(ed uuid) returns table(node text,stable_key text,area_id uuid,position_id uuid,designation text)
language sql stable security definer set search_path=pg_catalog,public as $$
 select 'area:'||c.id,'area:'||c.id,c.id,null::uuid,null::text from public.commissions c where c.edition_id=ed and c.is_active
 union all
 select 'office:'||m.id,'position:'||s.id,null::uuid,s.id,s.designation from public.eco_positions s
 join public.eco_memberships m on m.position_id=s.id and m.edition_id=ed and m.commission_id=s.commission_id
 join public.commissions c on c.id=m.commission_id and c.is_active
 where s.edition_id=ed and m.starts_on<=current_date and m.ends_on is null
$$;
revoke all on function public.eco_org_nodes(uuid) from public,anon,authenticated;
create function public.eco_org_view(ed uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 with nodes as materialized(select * from public.eco_org_nodes(ed))
 select jsonb_build_object('leadership',coalesce((select jsonb_object_agg(designation,split_part(node,':',2)) from nodes where designation is not null),'{}'),
 'relations',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'from',a.node,'to',b.node,'order',r.display_order)
   order by r.display_order,r.id) from public.eco_relations r
   join nodes a on a.area_id=r.parent_area or a.position_id=r.parent_position
   join nodes b on b.area_id=r.child_area or b.position_id=r.child_position
   where r.edition_id=ed and r.starts_at<=now() and coalesce(r.ends_at>now(),true)),'[]'))
$$;
revoke all on function public.eco_org_view(uuid) from public,anon,authenticated;

create function public.eco_organization(op uuid,ed uuid,task text,info jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare a record;b record;m public.eco_memberships; position_key uuid; relate uuid;
 proof text:=trim(info->>'evidence'); designation_key text:=info->>'designation'; prior uuid;
begin
 perform public.person_operator(op,ed);
 perform pg_advisory_xact_lock(hashtextextended('organization:'||ed,0));
 perform 1 from public.editions where id=ed and is_active for share;
 if not found then raise exception 'Edição alterada.'; end if;
 if task='view' then return public.eco_org_view(ed)||jsonb_build_object('history',coalesce((
   select jsonb_agg(jsonb_build_object('id',r.id,'evidence',r.evidence,'since',r.starts_at,'end',r.ends_at,
   'parent',coalesce('area:'||r.parent_area,'position:'||r.parent_position),
   'child',coalesce('area:'||r.child_area,'position:'||r.child_position)) order by r.starts_at desc)
   from public.eco_relations r where r.edition_id=ed),'[]')); end if;
 if task<>'preview' and coalesce(length(proof),0) not between 6 and 400 then raise exception 'Informe a fonte da decisão.'; end if;
 if task='position' then
   select * into strict m from public.eco_memberships where id=(info->>'membership')::uuid and edition_id=ed
    and kind='office' and ends_on is null and starts_on<=current_date for update;
   if designation_key is not null then
    if not exists(select from public.commissions where id=m.commission_id and is_active and is_coordinating)
     then raise exception 'Confira a unidade de coordenação.';end if;
    select id into position_key from public.eco_positions where edition_id=ed and designation=designation_key;
   end if;
   if position_key is null then
    insert into public.eco_positions(edition_id,commission_id,designation) values(ed,m.commission_id,designation_key)
     returning id into position_key;
   end if;
   if m.position_id is not null and m.position_id<>position_key then raise exception 'Cargo já identificado.';end if;
   select person_id into prior from public.eco_memberships where position_id=position_key and ends_on is null and id<>m.id;
   if prior is not null then raise exception 'Encerre a ocupação anterior antes da troca.';end if;
   update public.eco_memberships set position_id=position_key where id=m.id;
   update public.eco_people set revision=revision+1 where id=m.person_id;
 elsif task in ('confirm','preview') then
   select * into strict a from public.eco_org_nodes(ed) where node=info->>'from';
   select * into strict b from public.eco_org_nodes(ed) where node=info->>'to';
   if exists(
     with recursive path(k) as (
       select b.stable_key
       union
       select coalesce('area:'||r.child_area,'position:'||r.child_position)
        from path join public.eco_relations r on path.k=coalesce('area:'||r.parent_area,'position:'||r.parent_position)
        where r.edition_id=ed and r.ends_at is null
     ) select from path where k=a.stable_key
   ) then raise exception 'A relação fecharia um ciclo.'; end if;
   if exists(select from public.eco_relations where edition_id=ed and ends_at is null and
    coalesce('area:'||parent_area,'position:'||parent_position)=a.stable_key and coalesce('area:'||child_area,'position:'||child_position)=b.stable_key)
    then raise exception 'Relação já confirmada.';end if;
   if task='preview' then return jsonb_build_object('from',a.node,'to',b.node);end if;
   insert into public.eco_relations(edition_id,parent_area,parent_position,child_area,child_position,display_order,evidence,confirmed_by)
    values(ed,a.area_id,a.position_id,b.area_id,b.position_id,coalesce((info->>'order')::integer,0),proof,op) returning id into relate;
 elsif task='end' then
   update public.eco_relations set ends_at=now(),ended_by=op where id=(info->>'id')::uuid and edition_id=ed and ends_at is null returning id into strict relate;
 else raise exception 'Ação inválida.';end if;
 insert into public.eco_history(edition_id,actor,person_id,action,source,changes)
 values(ed,op,m.person_id,task,'organograma',info||jsonb_build_object('relation',relate,'position',position_key));
 return public.eco_org_view(ed);
end $$;
revoke all on function public.eco_organization(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.eco_organization(uuid,uuid,text,jsonb) to service_role;
create function public.manage_ecosystem(ed uuid,task text,info jsonb) returns jsonb
language sql security definer set search_path=pg_catalog,public as $$
 select public.eco_organization(auth.uid(),ed,task,info)
$$;
revoke all on function public.manage_ecosystem(uuid,text,jsonb) from public,anon;
grant execute on function public.manage_ecosystem(uuid,text,jsonb) to authenticated;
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
    select id,slug,name,is_coordinating from public.commissions where edition_id=p_edition_id and is_active
  ), people as (
    select p.id,p.name,p.email,p.revision,p.profile_id,r.review,photo.id as portrait,i.state
      from public.eco_roster r join public.eco_people p on p.id=r.person_id
      left join public.eco_portraits photo on photo.edition_id=r.edition_id and photo.person_id=p.id and photo.retired_at is null
      left join public.eco_invitations i on i.edition_id=r.edition_id and i.person_id=p.id and i.state<>'cancelled'
      where r.edition_id=p_edition_id
  ), links as (
    select m.id,m.person_id as "personId",m.commission_id as "commissionId",m.title,m.kind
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
  return doc || public.eco_org_view(p_edition_id);
end $$;
create function public.person_link_checked(op uuid,p_edition_id uuid,p_person uuid,p_revision integer,p_profile uuid,p_evidence text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare subject public.eco_people;
begin
  if not public.has_role(op,'admin') then raise exception 'Sem permissão' using errcode='42501'; end if;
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
    values(p_edition_id,op,p_person,'profile',trim(p_evidence),jsonb_build_object('profile',p_profile,'revision',p_revision+1));
end $$;

revoke all on function public.person_link_checked(uuid,uuid,uuid,integer,uuid,text) from public,anon,authenticated,service_role;
create or replace function public.eco_link_profile(p_edition_id uuid,p_person uuid,p_revision integer,p_profile uuid,p_evidence text)
returns void language sql security definer set search_path=pg_catalog,public as $$
 select public.person_link_checked(auth.uid(),p_edition_id,p_person,p_revision,p_profile,p_evidence)
$$;
-- Adopt an already verified legacy account without changing its provider, permissions or password.
create function public.adopt_existing_profile(op uuid,ed uuid,account uuid,expected_name text,evidence text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare f public.profiles; subject uuid; v integer;
begin
 perform public.person_operator(op,ed);
 select p.* into strict f from public.profiles p join auth.users u on u.id=p.id
 where p.id=account and u.deleted_at is null and coalesce(u.banned_until<=now(),true)
 and u.email_confirmed_at is not null and lower(p.email)=lower(u.email) and p.full_name=expected_name
 and lower(normalize(trim(u.raw_user_meta_data->>'full_name'),NFC))=lower(normalize(trim(p.full_name),NFC))
 and exists(select from public.user_roles where user_id=p.id) for update of p;
 if length(coalesce(trim(evidence),''))<6 then raise exception 'Confirme a referência';end if;
 if exists(select from public.eco_people where profile_id=f.id) then raise exception 'Conta já cadastrada';end if;
 subject:=public.person_change(op,ed,null,0,'new',jsonb_build_object('name',f.full_name,'email',null,'evidence',evidence));
 if exists(select from public.contacts where lower(email)=lower(f.email))
 or exists(select from public.eco_people where lower(email)=lower(f.email))
 or exists(select from auth.identities where user_id<>f.id and lower(identity_data->>'email')=lower(f.email))
 then raise exception 'Contato em revisão';end if;
 update public.eco_people set email=f.email,revision=revision+1 where id=subject returning revision into v;
 perform public.person_link_checked(op,ed,subject,v,account,evidence);
 return subject;
end $$;
revoke all on function public.adopt_existing_profile(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.adopt_existing_profile(uuid,uuid,uuid,text,text) to service_role;
