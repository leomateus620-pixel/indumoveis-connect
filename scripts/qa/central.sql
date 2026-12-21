-- Transactional fixtures. Always rolled back by eco-commercial.mjs.
do $$
declare
 ed uuid:=(select id from editions where is_active); op uuid:=gen_random_uuid(); uid uuid:=gen_random_uuid();
 outsider uuid:=gen_random_uuid(); photo uuid:=gen_random_uuid(); old_photo uuid:=gen_random_uuid(); subject uuid;
 item jsonb:='{"ref":"X01","nome":"Pessoa Sintética","email":"person@example.invalid","tipo":"comissao","cargo_ou_comissao":"Equipe de teste"}';
 review jsonb; policy jsonb; ticket uuid; area uuid; v int; other uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email) values(op,'operator@example.invalid'),(outsider,'other@example.invalid');
 insert into profiles(id,full_name) values(op,'Admin de teste'),(outsider,'Outra Conta');
 insert into user_roles(user_id,role) values(op,'admin'),(outsider,'consulta');
 delete from role_permissions where role='operacao';
 insert into role_permissions(role,module,can_read,can_write) values('operacao','vistorias',true,true);
 perform set_config('request.jwt.claim.sub',op::text,true);
 review:=person_review(op,ed,jsonb_build_array(item))->0;
 subject:=(person_apply(op,ed,item,review->>'version','new','Origem de teste')->>'id')::uuid;
 begin
  perform person_apply(op,ed,item,review->>'version','new','Duplicado');
  raise exception 'Prévia antiga passou';
 exception when serialization_failure then null; end;
 assert (select count(*) from eco_people where id=subject)=1;
 assert (select count(*) from eco_memberships where person_id=subject)=1;
 assert (select profile_id is null from eco_people where id=subject);
 select revision into v from eco_people where id=subject;
 begin
  perform person_change(op,ed,subject,v,'portrait',jsonb_build_object('portrait',photo,'sha256',repeat('a',64),'evidence','teste'));
  raise exception 'Retrato incompleto';
 exception when raise_exception then assert sqlerrm='Retrato incompleto'; end;
 insert into storage.buckets(id,name,public) values('eco-portraits','eco-portraits',false) on conflict do nothing;
 foreach photo in array array[old_photo,photo] loop
  insert into storage.objects(bucket_id,name) values('eco-portraits',photo||'/thumb.webp'),('eco-portraits',photo||'/detail.webp');
  perform person_change(op,ed,subject,v,'portrait',jsonb_build_object('portrait',photo,'sha256',repeat(case when photo=old_photo then 'a' else 'b' end,64),'evidence','teste'));
  v:=v+1;
 end loop;
 select jsonb_object_agg(module,jsonb_build_array(can_read or can_write,can_write)) into policy from role_permissions where role='operacao';
 ticket:=(person_claim(op,ed,subject,v,'operacao',policy,'Aprovado no teste')->>'ticket')::uuid;
 begin perform eco_invitation(ed,subject,v,'request');raise exception 'Convite em paralelo';
 exception when raise_exception then assert sqlerrm='Acesso em conferência'; end;
 insert into auth.users(id,email,raw_app_meta_data,email_confirmed_at) values(uid,'person@example.invalid','{}',now());
 begin perform person_finish(ticket,uid);raise exception 'Vínculo sem origem';
 exception when raise_exception then assert sqlerrm='Acesso em revisão'; end;
 assert not exists(select from user_roles where user_id=uid);
 update auth.users set raw_app_meta_data=jsonb_build_object('central_operation',ticket) where id=uid;
 perform person_finish(ticket,uid);
 perform delivery_transition(ticket,op,'sent');
 insert into inspections(edition_id,space_id,kind,inspector_id) values(ed,(select id from spaces where edition_id=ed limit 1),'entrega',uid);
 begin
  update inspections set inspector_id=subject where inspector_id=uid;
  raise exception 'ID institucional aceito como perfil';
 exception when insufficient_privilege then null;end;
 assert identity_eligible(uid,'vistorias') and not identity_eligible(uid,'comercial');
 assert (select count(*) from jsonb_array_elements(get_eco_attendees(ed)) x where x->>'id'=uid::text)=1;
 assert (select count(*) from get_agenda_people() where id=uid and email is null)=1;
 begin perform delivery_transition(ticket,outsider,'collected');raise exception 'Terceiro retirou';
 exception when raise_exception then assert sqlerrm='Retirada indisponível'; end;
 update person_access set expires_at=now()-interval '1 second' where operation=ticket;
 begin perform delivery_transition(ticket,uid,'collected');raise exception 'Entrega expirada';
 exception when raise_exception then assert sqlerrm='Retirada indisponível'; end;
 update person_access set expires_at=now()+interval '1 minute' where operation=ticket;
 perform delivery_transition(ticket,uid,'collected');
 begin perform delivery_transition(ticket,uid,'collected');raise exception 'Reuso';
 exception when raise_exception then assert sqlerrm='Retirada indisponível'; end;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 set local role authenticated;
 assert (get_identities('self')->0->>'portrait')=photo::text;
 assert (get_identities('self')->0->>'full_name')='Pessoa Sintética';
 assert jsonb_array_length(get_identities('self')->0->'memberships')=1;
 assert (get_identities('vistorias')->0->>'email') is null;
 assert not exists(select from profiles where id<>uid);
 assert eco_can_read_portrait(photo||'/thumb.webp');
 assert not eco_can_read_portrait(old_photo||'/thumb.webp');
 begin perform get_ecosystem(ed);raise exception 'Diretório indevido';exception when insufficient_privilege then null;end;
 begin perform person_directory(ed);raise exception 'Admin indevido';exception when insufficient_privilege then null;end;
 begin perform person_review(op,ed,'[]');raise exception 'Forjou operador';exception when insufficient_privilege then null;end;
 reset role;
 insert into editions(id,name,year,is_active,starts_on,ends_on) values(other,'Outra edição sintética',2099,false,'2099-03-10','2099-03-11');
 insert into eco_roster(edition_id,person_id,source_key,source_version,source_hash,source_ref,created_by) values(other,subject,'history','1','x','history',op);
 insert into eco_portraits(id,person_id,edition_id,sha256,proof,created_by) values(other,subject,other,repeat('e',64),'Outro ano',op);
 assert not eco_can_read_portrait(other||'/thumb.webp');
 perform person_change(op,ed,subject,(select revision from eco_people where id=subject),'edit',
  jsonb_build_object('name','Pessoa Conferida','email','contact@example.invalid','evidence','Atualização de contato'));
 assert (get_identities('self')->0->>'contact')='contact@example.invalid';
 assert (get_identities('self')->0->>'email')='person@example.invalid';
 assert exists(select from jsonb_array_elements(get_identities('vistorias')) x where x->>'full_name'='Pessoa Conferida' and x->>'id'=uid::text);
 assert exists(select from inspections where inspector_id=uid);
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 assert eco_can_read_portrait(photo||'/thumb.webp')=can_read('vistorias');
 assert not exists(select from notification_events where target_profile_id=uid);
 assert not exists(select from google_sync_outbox where profile_id=uid);
end $$;
