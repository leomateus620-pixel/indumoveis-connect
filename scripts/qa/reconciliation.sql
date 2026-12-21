do $$
declare ed uuid:=(select id from editions where is_active); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); u uuid; v uuid; opt uuid; q jsonb; z jsonb; opts jsonb; alt jsonb; pay jsonb; saved jsonb; attachment jsonb; buyer jsonb;
begin
insert into auth.users(id) values(a),(b);
insert into user_roles(user_id,role) values(a,'admin'),(b,'consulta');
perform set_config('request.jwt.claim.sub',a::text,true);
select space_id into u from commercial_external_space_links where lot_number=2;
select space_id into v from commercial_external_space_links where lot_number=45;
select public.get_reconciled_lots(ed,null,true) into q;
assert jsonb_array_length(q)=(select count(*) from commercial_inventory_v where edition_id=ed);
assert jsonb_array_length(q)=565; -- current seed (P8-08 retirado), no invented geometry for the extra code
assert (select count(*) from jsonb_array_elements(q) x where x?'physical')=68;
select public.preview_guided_sale(ed,array[u]) into z;
assert z->'lots'->0->'choice'->>'id'='policy';
insert into commercial_price_options(edition_id,space_id,policy_version,label,source,evidence,valid_from,approved_at,approved_by,fixed_cents)
values(ed,u,1,'A','Teste','Ata',(statement_timestamp() at time zone 'America/Sao_Paulo')::date,now(),a,10000) returning id into opt;
begin perform public.preview_guided_sale(ed,array[u]); raise exception 'Ausência de opção ignorada'; exception when sqlstate '22023' then null; end;
opts:=jsonb_build_object(u::text,jsonb_build_object('choiceId',opt));
alt:=public.preview_guided_sale(ed,array[u],opts);
assert alt->>'totalCents'='10000';
assert alt->'lots'->0->'choice'->>'id'=opt::text;
assert public.preview_guided_sale(ed,array[u],jsonb_build_object(u::text,jsonb_build_object('choiceId','policy')))->>'totalCents'=z->>'totalCents';
update commercial_price_options set fixed_cents=20000 where id=opt;
assert public.preview_guided_sale(ed,array[u],opts)->>'quoteFingerprint'<>alt->>'quoteFingerprint';
assert alt->>'totalCents'='10000';
update commercial_price_options set valid_from=null where id=opt;
assert public.preview_guided_sale(ed,array[u])->'lots'->0->'choice'->>'id'='policy';
begin perform public.preview_guided_sale(ed,array[u],opts); raise exception 'Aceitou vigência ausente'; exception when serialization_failure then null; end;
begin perform public.preview_guided_sale(ed,array[v]); raise exception 'Sem preço'; exception when sqlstate '22023' then null; end;
opts:=jsonb_build_object(v::text,jsonb_build_object('amountCents',9000,'reason','Ata exemplo'));
begin
 perform public.preview_guided_sale(ed,array[v],opts);
 raise exception 'Valor manual liberou o Salão sem tarifa';
exception when sqlstate '22023' then null; end;
select space_id into v from commercial_external_space_links where edition_id=ed and lot_number=4;
opts:=jsonb_build_object(v::text,jsonb_build_object('amountCents',9000,'reason','Ata exemplo'));
z:=public.preview_guided_sale(ed,array[v],opts,jsonb_build_object('method','pix','mode','a_vista','firstDueOn',current_date+1,'installmentCount',1,'discountModality','cash_full','discountEvidence','Ata','appliedBaseCents',10000,'applicationEvidence','Recibo'));
assert z->'discountApplication'->>'amountCents'='1000' and z->>'totalCents'='9000';
begin
 perform public.preview_guided_sale(ed,array[v],opts,jsonb_build_object('method','pix','mode','a_vista','firstDueOn',current_date+1,'installmentCount',1,'discountModality','cash_full','discountEvidence','Ata','appliedBaseCents',11000,'applicationEvidence','Recibo'));
 raise exception 'Base divergente';
exception when others then if sqlerrm='Base divergente' then raise; end if; end;
z:=public.preview_guided_sale(ed,array[v],opts,jsonb_build_object('method','pix','mode','a_vista','firstDueOn',current_date+1,'installmentCount',1,'discountModality','eligible_member','discountEvidence','Ata','appliedBaseCents',10000,'applicationEvidence','Recibo'));
assert z->'discountApplication'->>'state'='applied';
z:=public.preview_guided_sale(ed,array[v],opts,jsonb_build_object('method','boleto','mode','parcelado','firstDueOn',current_date+1,'installmentCount',2,'discountModality','installments_on_time','discountEvidence','Ata'));
assert z->'discountApplication'->>'state'='conditional' and z->>'totalCents'='9000';
pay:=jsonb_build_object('method','pix','mode','a_vista','firstDueOn',current_date+1,'installmentCount',1);
buyer:='{"trade_name":"Ensaio de versão","legal_name":"Comércio de Teste","tax_id":"11222333000181","representative_name":"Pessoa Exemplo","email":"example@example.invalid"}';
update commercial_price_options set valid_from=current_date-1 where id=opt;
opts:=jsonb_build_object(u::text,jsonb_build_object('choiceId',opt));
alt:=public.preview_guided_sale(ed,array[u],opts,pay);
update commercial_price_options set fixed_cents=25000 where id=opt;
begin
 perform save_guided_sale(ed,array[u],opts,pay,alt->>'quoteFingerprint',null,buyer,gen_random_uuid());
 raise exception 'Cotação vencida aceita';
exception when serialization_failure then null; end;
alt:=public.preview_guided_sale(ed,array[u],opts,pay);
attachment:=public.begin_guided_sale_attachment(ed,'simulacao.pdf','application/pdf',42,gen_random_uuid());
insert into storage.objects(bucket_id,name,metadata) values('documents',attachment->>'storage_path','{"mimetype":"application/pdf","size":42}');
saved:=save_guided_sale(ed,array[u],opts,pay,alt->>'quoteFingerprint',null,buyer,gen_random_uuid(),'Ensaio',(attachment->>'id')::uuid);
update commercial_price_options set fixed_cents=30000 where id=opt;
q:=get_reconciled_sale(ed,(saved->>'dealId')::uuid);
assert q is not null and q->'priceChoices'->0->'choice'->>'id'=opt::text and q->>'spaceCents'='25000';
perform set_config('request.jwt.claim.sub',b::text,true);
q:=public.get_reconciled_lots(ed,'external',true);
assert not exists(select from jsonb_array_elements(q) x where x ?|array['priceOptions','control','regularCents','grossCents','dealId']);
end $$;
