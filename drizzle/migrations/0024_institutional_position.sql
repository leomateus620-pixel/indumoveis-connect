-- A top-level institutional office can have a holder without belonging to a commission.
alter table public.eco_positions alter column commission_id drop not null;
alter table public.eco_positions drop constraint eco_positions_designation_check,
 add constraint eco_positions_designation_check check(designation in ('ccp','president','vice')),
 add constraint eco_institutional_scope check((designation is not distinct from 'ccp')=(commission_id is null));
alter table public.eco_memberships drop constraint eco_memberships_check1,
 add constraint eco_memberships_check1 check(
  (kind='entity' and commission_id is null) or (kind<>'entity' and commission_id is not null)
  or (kind='office' and position_id is not null and commission_id is null));
--> statement-breakpoint
create or replace function public.eco_org_nodes(ed uuid) returns table(node text,stable_key text,area_id uuid,position_id uuid,designation text)
language sql stable security definer set search_path=pg_catalog,public as $$
 select 'area:'||c.id,'area:'||c.id,c.id,null::uuid,null::text from public.commissions c where c.edition_id=ed and c.is_active
 union all
 select 'office:'||m.id,'position:'||s.id,null::uuid,s.id,s.designation from public.eco_positions s
 join public.eco_memberships m on m.position_id=s.id and m.edition_id=ed and m.commission_id is not distinct from s.commission_id
 left join public.commissions c on c.id=m.commission_id and c.is_active
 where s.edition_id=ed and (c.id is not null or s.designation='ccp') and m.starts_on<=current_date and m.ends_on is null
$$;
create or replace function public.eco_organization(op uuid,ed uuid,task text,info jsonb) returns jsonb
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
    and (kind='office' or (kind='entity' and designation_key='ccp')) and ends_on is null and starts_on<=current_date for update;
   if designation_key is not null then
    if (designation_key='ccp' and m.commission_id is not null)
    or (designation_key<>'ccp' and not exists(select from public.commissions where id=m.commission_id and is_active and is_coordinating))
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
   update public.eco_memberships set kind='office',position_id=position_key where id=m.id;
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
 values(ed,op,m.person_id,task,'organograma',info||jsonb_build_object('previousKind',m.kind,'relation',relate,'position',position_key));
 return public.eco_org_view(ed);
end $$;
