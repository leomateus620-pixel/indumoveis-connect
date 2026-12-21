-- Synthetic, reversible fixture. The numbers below are generated test inputs.
do $$
declare
 ed uuid:=(select id from editions where is_active); actor uuid:=gen_random_uuid(); visitor uuid:=gen_random_uuid();
 run_id uuid:=gen_random_uuid(); plan jsonb; result jsonb; snap jsonb; inv jsonb; guest jsonb; rec record;
 hash text:='198ecc5692c96decf75ec9644e28ce105dee309594de71223192606699b69403';
begin
 insert into auth.users(id) values(actor),(visitor);
 insert into user_roles(user_id,role) values(actor,'admin'),(visitor,'consulta');
 perform set_config('request.jwt.claim.sub',actor::text,true);
 assert (select count(*) from commercial_lot_facts_v where edition_id=ed and gross_cents is null)=26;
 assert not has_function_privilege('authenticated','reconcile_commercial_2027(uuid,uuid,jsonb,uuid)','execute');
 assert not has_function_privilege('authenticated','append_commercial_review(uuid,integer,integer,text,text,uuid)','execute');
 assert not has_table_privilege('authenticated','commercial_hold_resolutions','select');
 assert not has_table_privilege('anon','commercial_control_evidence','select');
 select jsonb_agg(to_jsonb(s) order by id) into snap from spaces s where edition_id=ed;
 insert into external_control_quotes(edition_id,source_sha256,source_name,sheet,source_row,source_code,
   lot_numbers,space_ids,area_m2,rate_cents,quoted_cents,formula)
 select ed,hash,'Ensaio','Área Externa',row_id,codes,ns,ids,m2,100,m2*100,format('=F%s*H%s',row_id,row_id)
 from (
   select row_number() over(order by grp)::int+6 row_id,string_agg(n::text,' e ' order by n) codes,
     array_agg(n order by n) ns,array_agg(sid order by n) ids,sum(m2)+case when grp=41 then 24 else 0 end m2
   from (select l.lot_number n,l.space_id sid,g.declared_area_m2 m2,
      case when l.lot_number in(10,36,38,40,42,44,50,56) then l.lot_number-1 else l.lot_number end grp
      from commercial_external_space_links l join commercial_external_geometry g using(edition_id,lot_number)
      where l.edition_id=ed) items group by grp
 ) lines;
 assert (select count(*)=60 and sum(writes)=26 and bool_and(ready) from commercial_2027_review_v where edition_id=ed);
 select jsonb_object_agg(source_row,token) into plan from commercial_2027_review_v where edition_id=ed and writes>0;
 update external_control_quotes set source_code='09 e 10' where edition_id=ed and source_row=15;
 assert (select bool_and(verified) from commercial_checked_quotes_v where source_row=15);
 result:=reconcile_commercial_2027(ed,run_id,plan);
 assert exists(select from jsonb_array_elements(result) x where x->>'row'='15' and x?'error');
 assert (select count(*) from commercial_corner_reviews where edition_id=ed)=24;
 assert not exists(select from commercial_corner_reviews where lot_number in(9,10));
 select jsonb_object_agg(source_row,token) into plan from commercial_2027_review_v where edition_id=ed and writes>0;
 result:=reconcile_commercial_2027(ed,run_id,plan);
 assert result->0->>'writes'='2';
 assert (select sum(writes)=0 and bool_and(ready) from commercial_2027_review_v);
 assert (select count(*) from commercial_lot_facts_v where edition_id=ed and gross_cents is null)=23;
 assert (select count(*) from commercial_lot_facts_v where edition_id=ed and corner_state='corner')=19;
 assert (select count(*) from commercial_lot_facts_v where edition_id=ed and corner_state='regular')=49;
 assert (select jsonb_agg(to_jsonb(s) order by id) from spaces s where edition_id=ed)=snap;
 assert not exists(select from commercial_lot_facts_v where edition_id=ed and geometry_id is not null and lot_code='69');
 assert (select count(*) from commercial_lot_facts_v where edition_id=ed and lot_code='69')=3;
 assert not exists(select from commercial_inventory_v where pavilion_number is not null and corner_state is not null);
 assert (select count(*) from commercial_inventory_v where segment_key in ('p8','p13') and area_pending and gross_cents is null)=2;
 for rec in select * from commercial_lot_facts_v where geometry_id is not null and edition_id=ed loop
   assert rec.segment_key=case when rec.lot_code between '43' and '50' or rec.lot_code between '58' and '65' then 'automobile' else 'external' end;
   if rec.lot_code in ('14','28') then assert rec.area_m2=243; end if;
   if rec.lot_code in ('09','36','37','41','42') or rec.segment_key='automobile' then
     assert rec.gross_cents is null and rec.tariff_cents is null;
     begin
       perform preview_guided_sale(ed,array[rec.space_id],jsonb_build_object(rec.space_id::text,jsonb_build_object('amountCents',100,'reason','Teste')));
       raise exception 'Acordo manual indevido';
     exception when invalid_parameter_value then null; end;
   elsif rec.lot_code in ('35','38','57','68') then assert rec.gross_cents=385900;
   elsif rec.lot_code='10' then assert rec.gross_cents=385700; end if;
 end loop;
 inv:=get_reconciled_lots(ed,null,true);
 assert (select count(*) from jsonb_array_elements(inv) x where x->'control'?'members')=68;
 assert (select bool_and((x->'control'->>'physicalArea')::int=454 and (x->'control'->>'area')::int=478 and x->>'grossCents' is null)
  from jsonb_array_elements(inv) x where x->'physical'->>'number' in('41','42'));
 assert (select count(*) from jsonb_array_elements(get_commercial_details(ed,null)->'lots') x
   join jsonb_array_elements(inv) y on x->>'id'=y->>'id' where x->'control' is not distinct from y->'control'
   and x->'grossCents' is not distinct from y->'grossCents')=565;
 -- Roll back this subtransaction only. The compensating review follows the same immutable path.
 begin
   select jsonb_object_agg(source_row,token) into plan from commercial_2027_review_v where edition_id=ed and source_row in (15,55);
   result:=reconcile_commercial_2027(ed,gen_random_uuid(),plan,run_id);
   assert (select sum((i->>'writes')::int)=3 from jsonb_array_elements(result) i);
   assert (select count(*)=2 from commercial_inventory_v where segment_key='external' and lot_code in ('09','10') and corner_state='pending' and gross_cents is null);
   assert (select corner_state='corner' from commercial_inventory_v where segment_key='external' and lot_code='57');
   result:=reconcile_commercial_2027(ed,gen_random_uuid(),plan,run_id);
   assert (select bool_and(i?'error') from jsonb_array_elements(result) i);
   raise exception 'Fim do teste de compensação' using errcode='P7201';
 exception when sqlstate 'P7201' then null; end;
 perform set_config('request.jwt.claim.sub',visitor::text,true);
 guest:=public.get_reconciled_lots(ed,null,true);
 assert not exists(select from jsonb_array_elements(guest) x where x ?|array['control','grossCents','scenarioCents','regularCents','areaReference','priceOptions','saleBlock']);
 begin perform review_commercial_corner(ed,9,1,'regular','Teste');raise exception 'Acesso indevido';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 begin perform review_commercial_corner(ed,9,0,'regular','Teste');raise exception 'Revisão obsoleta';exception when serialization_failure then null;end;
 assert review_commercial_corner(ed,9,1,'corner','Teste')=1;
 update commercial_pricing_rules set regular_cents=100 where edition_id=ed and segment_key='automobile';
 assert (select count(*) from commercial_inventory_v where segment_key='automobile' and gross_cents is null)=4;
 update commercial_pricing_rules set regular_cents=null,corner_cents=200 where edition_id=ed and segment_key='automobile';
 assert (select count(*) from commercial_inventory_v where segment_key='automobile' and gross_cents is null)=12;
 update commercial_pricing_rules set corner_cents=null where edition_id=ed and segment_key='automobile';
 begin
   perform resolve_commercial_hold(ed,l.space_id,1,g.source_sha256,1,'area','Ensaio')
    from commercial_external_space_links l join commercial_external_geometry g using(edition_id,lot_number)
    where l.lot_number=42;
   raise exception 'Liberou área sem medição';
 exception when invalid_parameter_value then null; end;
 perform resolve_commercial_hold(ed,l.space_id,1,g.source_sha256,1,'corner','Aprovação simulada')
    from commercial_external_space_links l join commercial_external_geometry g using(edition_id,lot_number)
    where l.lot_number in (9,36,37,42);
 assert (select count(*) from commercial_lot_facts_v where edition_id=ed and gross_cents is null)=20;
 assert (select gross_cents is null from commercial_lot_facts_v where segment_key='external' and lot_code='42');
 update external_control_quotes set formula='=F15+H15' where source_row=15;
 assert (select not bool_or(verified) from commercial_checked_quotes_v where source_row=15);
 update external_control_quotes set source_sha256=repeat('a',64) where source_row=7;
 assert (select not verified from commercial_checked_quotes_v where source_row=7);
 insert into external_control_quotes select edition_id,repeat('b',64),source_name,sheet,source_row,source_code,
   lot_numbers,space_ids,area_m2,closed_m2,rate_cents,quoted_cents,formula,recorded_at from external_control_quotes where source_row=44;
 assert (select count(*)=4 and not bool_or(verified) from commercial_checked_quotes_v where source_row=44);
 assert (select count(*) from jsonb_array_elements(get_reconciled_lots(ed,null,true)) x where x->'control'->>'conflict'='true')=5;
end $$;
