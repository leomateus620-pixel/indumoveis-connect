do $$
declare ed uuid:=(select id from editions where is_active); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 central uuid:=(select id from commissions where edition_id=ed and is_coordinating);
 area uuid:=(select id from commissions where edition_id=ed and not is_coordinating limit 1);
 other uuid:=gen_random_uuid(); top_id uuid; top_holder uuid; subject uuid; m uuid; result jsonb; relation jsonb; item jsonb;
begin
 insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values(a,'a@example.invalid','{}',now()),(b,'b@example.invalid','{"full_name":"Líder de Teste"}',now());
 insert into profiles(id,email,full_name) values(a,'a@example.invalid','Admin Local'),(b,'b@example.invalid','Líder de Teste');
 insert into user_roles(user_id,role) values(a,'admin'),(b,'operacao');
 perform set_config('request.jwt.claim.sub',a::text,true);
 subject:=adopt_existing_profile(a,ed,b,'Líder de Teste','Aprovação sintética');
 perform person_change(a,ed,subject,(select revision from eco_people where id=subject),'add',
   jsonb_build_object('kind','office','title','Liderança','area',central,'evidence','Teste de vínculo'));
 select id into strict m from eco_memberships where person_id=subject;
 item:=jsonb_build_object('membership',m,'designation','president','evidence','Comprovação sintética');
 perform manage_ecosystem(ed,'position',item);
 assert get_ecosystem(ed)->'leadership'->>'president'=m::text;
 relation:=jsonb_build_object('from','office:'||m,'to','area:'||central,'evidence','Ato sintético');
 perform manage_ecosystem(ed,'preview',relation);
 assert jsonb_array_length(get_ecosystem(ed)->'relations')=0;
 perform manage_ecosystem(ed,'confirm',relation);
 perform manage_ecosystem(ed,'confirm',jsonb_build_object('from','area:'||central,'to','area:'||area,'evidence','Ato sintético'));
 begin perform manage_ecosystem(ed,'confirm',jsonb_build_object('from','area:'||area,'to','office:'||m,'evidence','Ato sintético'));
 raise exception 'Ciclo aceito'; exception when raise_exception then assert sqlerrm='A relação fecharia um ciclo.';end;
 begin perform manage_ecosystem(ed,'confirm',relation);raise exception 'Duplicada';exception when raise_exception then assert sqlerrm='Relação já confirmada.';end;
 begin perform manage_ecosystem(other,'confirm',relation);raise exception 'Edição errada';exception when insufficient_privilege then null;end;
 result:=get_ecosystem(ed);
 assert jsonb_array_length(result->'relations')=2;
 perform manage_ecosystem(ed,'end',jsonb_build_object('id',result->'relations'->0->>'id','evidence','Encerramento de teste'));
 assert jsonb_array_length(get_ecosystem(ed)->'relations')=1;
 top_holder:=person_change(a,ed,null,0,'new','{"name":"Presidência Institucional","evidence":"Teste isolado"}');
 perform person_change(a,ed,top_holder,(select revision from eco_people where id=top_holder),'add',
   '{"kind":"entity","title":"Titular do conselho","evidence":"Ato institucional sintético"}');
 select id into strict top_id from eco_memberships where person_id=top_holder;
 perform manage_ecosystem(ed,'position',jsonb_build_object('membership',top_id,'designation','ccp','evidence','Confirmação de teste'));
 perform manage_ecosystem(ed,'confirm',jsonb_build_object('from','office:'||top_id,'to','office:'||m,'order',0,'evidence','Nível institucional'));
 assert get_ecosystem(ed)->'leadership'->>'ccp'=top_id::text;
 assert exists(select from eco_memberships where id=top_id and kind='office' and commission_id is null);
 assert exists(select from jsonb_array_elements(get_ecosystem(ed)->'relations') x where x->>'from'='office:'||top_id and x->>'to'='office:'||m);
 begin perform manage_ecosystem(ed,'confirm',jsonb_build_object('from','office:'||m,'to','office:'||top_id,'evidence','Teste de ciclo'));
 raise exception 'Ciclo no conselho'; exception when raise_exception then assert sqlerrm='A relação fecharia um ciclo.';end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 set local role authenticated;
 begin perform manage_ecosystem(ed,'view','{}');raise exception 'Acesso alheio';exception when insufficient_privilege then null;end;
 begin perform eco_organization(a,ed,'view','{}');raise exception 'Operador forjado';exception when insufficient_privilege then null;end;
 reset role;
 assert (select count(*) from user_roles where user_id=b)=1;
end $$;
