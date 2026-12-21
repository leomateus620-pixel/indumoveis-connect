-- Ensaio reversível da regularização da Área Externa, dos encargos e da retirada do P8-08.
-- Somente em banco local descartável. Os valores abaixo reproduzem o controle conferido.
do $$
declare ed uuid:=(select id from editions where is_active);
begin
 -- Linhas individuais do controle (as conjuntas ficam de fora: nunca recebem preço por unidade).
 insert into external_control_quotes(edition_id,source_sha256,source_name,sheet,source_row,source_code,
   lot_numbers,space_ids,area_m2,rate_cents,quoted_cents,formula)
 select ed,'198ecc5692c96decf75ec9644e28ce105dee309594de71223192606699b69403','Controle de ensaio.xlsx','Área Externa',
   r.source_row,l.lot_number::text,array[l.lot_number],array[l.space_id],227,1700,385900,format('=F%s*H%s',r.source_row,r.source_row)
 from (values(45,45),(46,46),(47,47),(48,48),(58,56),(59,57),(60,58),(61,59),(62,60),(63,61),(64,62),(65,63)) r(n,source_row)
 join commercial_external_space_links l on l.edition_id=ed and l.lot_number=r.n;
 create temp table qa_before on commit drop as
   select (select jsonb_agg(to_jsonb(s) order by id) from spaces s) spaces,
     (select jsonb_agg(to_jsonb(r) order by rule_key) from commercial_pricing_rules r) rules,
     (select jsonb_agg(to_jsonb(g) order by lot_number) from commercial_external_geometry g) geometry,
     (select coalesce(jsonb_agg(to_jsonb(c) order by id),'[]') from contracts c) contracts,
     (select coalesce(jsonb_agg(to_jsonb(i) order by id),'[]') from installments i) installments,
     (select jsonb_agg(jsonb_build_array(space_id,gross_cents,pricing_state) order by space_id) from commercial_inventory_v
       where pavilion_number in (1,3,12,13,14) or segment_key='external') others;
end $$;
-- @@REGULARIZATION@@
do $$
declare
 ed uuid:=(select id from editions where is_active); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 l58 uuid; l59 uuid; l02 uuid; l16 uuid; l09 uuid; l41 uuid; p8 uuid; p801 uuid;
 f record; lots jsonb; q jsonb; pay jsonb; buyer jsonb; saved jsonb; view jsonb; attachment jsonb; done jsonb;
 deal uuid; contract uuid; snap qa_before;
begin
 insert into auth.users(id) values(a),(b);
 insert into user_roles(user_id,role) values(a,'admin'),(b,'consulta');
 perform set_config('request.jwt.claim.sub',a::text,true);
 select * into snap from qa_before;
 select space_id into l58 from commercial_external_space_links where edition_id=ed and lot_number=58;
 select space_id into l59 from commercial_external_space_links where edition_id=ed and lot_number=59;
 select space_id into l02 from commercial_external_space_links where edition_id=ed and lot_number=2;
 select space_id into l16 from commercial_external_space_links where edition_id=ed and lot_number=16;
 select space_id into l09 from commercial_external_space_links where edition_id=ed and lot_number=9;
 select space_id into l41 from commercial_external_space_links where edition_id=ed and lot_number=41;
 select id into p8 from spaces where edition_id=ed and code='P8-08';
 select id into p801 from spaces where edition_id=ed and code='P8-01';

 -- 1. Doze preços oficiais, auditados, sem tocar regras, áreas ou os demais lotes.
 assert (select count(*) from commercial_fixed_price_imports where edition_id=ed and sheet='Área Externa'
   and import_reference='Controle Espaços Indumóveis 2027(1).xlsx' and amount_cents=385900 and area_m2=227)=12;
 assert (select count(*) from audit_log where table_name='commercial_fixed_prices' and changes->>'migration'='0028')=12;
 assert (select source_row from commercial_fixed_price_imports where code='EXT-58')=56;
 assert (select source_row from commercial_fixed_price_imports where code='EXT-65')=63;
 assert (select jsonb_agg(to_jsonb(s) order by id) from spaces s)=snap.spaces;
 assert (select jsonb_agg(to_jsonb(r) order by rule_key) from commercial_pricing_rules r)=snap.rules;
 assert (select jsonb_agg(to_jsonb(g) order by lot_number) from commercial_external_geometry g)=snap.geometry;
 assert (select jsonb_agg(jsonb_build_array(space_id,gross_cents,pricing_state) order by space_id) from commercial_inventory_v
   where pavilion_number in (1,3,12,13,14) or segment_key='external')=snap.others;
 assert (select regular_cents is null and corner_cents is null from commercial_pricing_rules where rule_key='auto_58_65');
 for f in select * from commercial_lot_facts_v where edition_id=ed and space_id in (l58,l59) loop
   assert f.area_m2=227 and f.gross_cents=385900 and f.pricing_state='priced' and f.pricing_basis='fixed'
     and f.commercial_status='disponivel';
 end loop;
 -- EXT-58 é esquina sem revisão formal neste banco: o preço oficial não pode ser bloqueado por isso.
 assert (select corner_state from commercial_lot_facts_v where space_id=l58)='corner';
 assert not exists(select from commercial_corner_reviews where edition_id=ed and lot_number=58);
 lots:=get_reconciled_lots(ed,null,true);
 assert (select count(*) from jsonb_array_elements(lots) x where (x->>'id')::uuid in (l58,l59)
   and x->'saleBlock'='null'::jsonb and x->>'pricingBasis'='fixed' and x->>'grossCents'='385900')=2;

 -- 3. Preço já cadastrado preservado.
 assert (select gross_cents=385700 and pricing_basis='per_m2' from commercial_lot_facts_v where space_id=l02);
 assert (select gross_cents=345100 and pricing_basis='per_m2' from commercial_lot_facts_v where space_id=l16);

 -- 4. Exceções reais continuam fora: linhas conjuntas sem valor por unidade e 69/70 fora do estoque.
 assert (select count(*) from commercial_lot_facts_v where edition_id=ed and segment_key in ('external','automobile')
   and lot_code in ('09','36','37','41','42','43','44','49','50') and gross_cents is null)=9;
 assert not exists(select from commercial_fixed_prices fp join commercial_external_space_links l
   on l.space_id=fp.space_id where l.lot_number in (9,36,37,41,42,43,44,49,50));
 assert not exists(select from commercial_external_geometry where lot_number in (69,70));
 begin perform preview_guided_sale(ed,array[l09]); raise exception 'EXT-09 liberado';
 exception when sqlstate '22023' then null; end;
 begin perform preview_guided_sale(ed,array[l41],jsonb_build_object(l41::text,jsonb_build_object('amountCents',100,'reason','Teste')));
   raise exception 'EXT-41 liberado';
 exception when sqlstate '22023' then null; end;

 -- 2. Venda de dois lotes com PPCI externo e limpeza externa: cada taxa uma vez por contrato.
 pay:=jsonb_build_object('method','boleto','mode','parcelado','firstDueOn',current_date+1,'installmentCount',3,
   'feeKeys',jsonb_build_array('external_ppci','external_cleaning'),'feeEvidence','Política 2027, taxas do expositor');
 q:=preview_guided_sale(ed,array[l58,l59],'{}',pay);
 assert q->>'totalCents'='771800' and q->>'spaceTotalCents'='771800' and q->>'feesTotalCents'='110000'
   and q->>'grandTotalCents'='881800' and jsonb_array_length(q->'fees')=2;
 assert (select jsonb_agg(x->>'key' order by x->>'key') from jsonb_array_elements(q->'fees') x)='["external_cleaning","external_ppci"]';
 assert (select bool_and(x->>'amountCents'='55000') from jsonb_array_elements(q->'fees') x);
 assert (select sum((x->>'amountCents')::bigint) from jsonb_array_elements(q->'schedule') x)=881800;
 assert (select jsonb_agg((x->>'amountCents')::bigint order by (x->>'number')::int) from jsonb_array_elements(q->'schedule') x)='[293933,293933,293934]';
 assert (select jsonb_agg(x->>'key' order by x->>'key') from jsonb_array_elements(q->'feeOptions') x)
   ='["external_cleaning","external_ppci","provisional_license"]';
 assert (select bool_and(x->>'agreedCents'='385900' and x->'choice'->>'id'='policy') from jsonb_array_elements(q->'lots') x);
 -- Sem taxa nada é cobrado automaticamente.
 assert preview_guided_sale(ed,array[l58,l59],'{}',pay-'feeKeys'-'feeEvidence')->>'grandTotalCents'='771800';
 begin perform preview_guided_sale(ed,array[l58],'{}',pay||'{"feeKeys":["internal_cleaning"]}'); raise exception 'Taxa interna aceita';
 exception when sqlstate '22023' then null; end;
 begin perform preview_guided_sale(ed,array[l58],'{}',pay||'{"feeKeys":["external_ppci","external_ppci"]}'); raise exception 'Taxa duplicada';
 exception when sqlstate '22023' then null; end;
 -- Pavilhão interno: limpeza interna e alvará, nunca PPCI externo.
 assert (select jsonb_agg(x->>'key' order by x->>'key') from jsonb_array_elements(
   preview_guided_sale(ed,array[p801])->'feeOptions') x)='["internal_cleaning","provisional_license"]';

 buyer:='{"trade_name":"Ensaio de encargos","legal_name":"Comércio de Teste","tax_id":"11222333000181","representative_name":"Pessoa Exemplo","email":"example@example.invalid"}';
 saved:=save_guided_sale(ed,array[l58,l59],'{}',pay,q->>'quoteFingerprint',null,buyer,gen_random_uuid());
 deal:=(saved->>'dealId')::uuid; contract:=(saved->>'contractId')::uuid;
 assert (select total_cents from deals where id=deal)=771800;
 assert (select count(*)=2 and bool_and(price_cents=385900) from deal_spaces where deal_id=deal);
 assert (select total_cents from contracts where id=contract)=881800;
 assert (select jsonb_array_length(fees)=2 and version=1 from commercial_contract_terms where contract_id=contract);
 -- Reabrir o pagamento: encargos lidos do que foi gravado, sem apagar nem duplicar.
 view:=get_guided_sale(deal);
 assert view->'charges'->>'spaceTotalCents'='771800' and view->'charges'->>'feesTotalCents'='110000'
   and view->'charges'->>'grandTotalCents'='881800' and jsonb_array_length(view->'charges'->'fees')=2;
 assert view->'payment'->'feeKeys'='["external_cleaning","external_ppci"]'::jsonb;
 assert (select sum((x->>'amountCents')::bigint) from jsonb_array_elements(view->'schedule') x)=881800;
 -- O total do contrato não aceita outro valor que não espaços + encargos registrados.
 begin update contracts set total_cents=771800 where id=contract; raise exception 'Total alterado';
 exception when insufficient_privilege then null; end;

 attachment:=begin_guided_sale_attachment(ed,'contrato.pdf','application/pdf',42,gen_random_uuid());
 insert into storage.objects(bucket_id,name,metadata) values('documents',attachment->>'storage_path','{"mimetype":"application/pdf","size":42}');
 -- Na assinatura a mesma condição é mantida: nenhuma nova versão de termos, nenhuma taxa repetida.
 done:=complete_guided_sale(deal,'Assinado em ensaio',(attachment->>'id')::uuid,null);
 assert done->>'status'='contratada';
 assert (select count(*) from commercial_contract_terms where contract_id=contract)=1;
 assert (select total_cents from contracts where id=contract)=881800;
 assert (select count(*)=3 and sum(amount_cents)=881800 from installments where contract_id=contract);
 assert (select jsonb_agg(amount_cents order by number) from installments where contract_id=contract)='[293933,293933,293934]';
 view:=get_guided_sale(deal);
 assert view->'charges'->>'grandTotalCents'='881800' and jsonb_array_length(view->'charges'->'fees')=2;
 assert (select contract_cents=881800 and space_cents=771800 from commercial_sale_records_v where id=deal);
 assert (select (x->>'grossCents')::bigint=881800 and (x->>'spaceCents')::bigint=771800
   and jsonb_array_length(x->'agreedFees')=2 from jsonb_array_elements(get_finance_ledger(ed)->'contracts') x
   where (x->>'id')::uuid=contract);

 -- Trocar a taxa na assinatura regrava os termos e o total acompanha (segunda venda).
 select space_id into l58 from commercial_external_space_links where edition_id=ed and lot_number=60;
 q:=preview_guided_sale(ed,array[l58],'{}',pay);
 saved:=save_guided_sale(ed,array[l58],'{}',pay,q->>'quoteFingerprint',null,
   buyer||'{"tax_id":"11444777000161","trade_name":"Segundo ensaio"}',gen_random_uuid());
 deal:=(saved->>'dealId')::uuid; contract:=(saved->>'contractId')::uuid;
 assert (select total_cents from contracts where id=contract)=385900+110000;
 attachment:=begin_guided_sale_attachment(ed,'contrato-2.pdf','application/pdf',42,gen_random_uuid());
 insert into storage.objects(bucket_id,name,metadata) values('documents',attachment->>'storage_path','{"mimetype":"application/pdf","size":42}');
 perform complete_guided_sale(deal,'Assinado em ensaio',(attachment->>'id')::uuid,
   pay||'{"feeKeys":["external_ppci"],"mode":"a_vista","installmentCount":1}');
 assert (select total_cents from contracts where id=contract)=385900+55000;
 assert (select total_cents from deals where id=deal)=385900;
 assert (select count(*)=1 and sum(amount_cents)=440900 from installments where contract_id=contract);
 assert (select count(*) from commercial_contract_terms where contract_id=contract)=2;
 assert jsonb_array_length(get_guided_sale(deal)->'charges'->'fees')=1;

 -- 5. Contratos e parcelas anteriores intactos.
 assert (select coalesce(jsonb_agg(to_jsonb(c) order by id),'[]') from contracts c where id not in
   (select contract_id from guided_sales where created_by=a))=snap.contracts;
 assert snap.installments='[]' or (select jsonb_agg(to_jsonb(i) order by id) from installments i
   where contract_id not in (select contract_id from guided_sales where created_by=a))=snap.installments;

 -- 6. P8-08 fora de estoque, mapa, planta, indicadores e seletores; recusado no servidor.
 assert (select count(*)=6 and sum(area_m2)=394.70 from commercial_inventory_v where edition_id=ed and pavilion_number=8);
 assert not exists(select from commercial_lot_facts_v where space_id=p8);
 assert not exists(select from space_status_v where id=p8);
 assert (select count(*) from space_status_v where code like 'P8-%')=6;
 assert (select (x->>'total')::int=6 from jsonb_array_elements(get_commercial_overview(ed)->'segments') x where x->>'key'='p8');
 assert not exists(select from jsonb_array_elements(get_commercial_lots(ed,'p8')) x where (x->>'id')::uuid=p8);
 assert jsonb_array_length(get_commercial_lots(ed,'p8'))=6 and jsonb_array_length(get_map_lots(ed,'p8'))=6;
 assert jsonb_array_length(get_commercial_details(ed,'p8')->'lots')=6;
 view:=get_pavilion_interior(ed,8);
 assert view->>'revision'='3' and jsonb_array_length(view->'environments')=6 and jsonb_array_length(view->'architecture')=6;
 assert (select jsonb_agg(x->>'code' order by x->>'code') from jsonb_array_elements(view->'environments') x)
   ='["01","03","04","05","06","07"]';
 assert exists(select from jsonb_array_elements(view->'architecture') x where x->>'id'='p8:main-entrance' and x->>'label'='Entrada do pavilhão');
 assert (select count(*) from jsonb_object_keys(get_pavilion_interior_commercial(ed,(view->>'databasePlanId')::uuid,3,8)))=6;
 assert jsonb_array_length(get_pavilion_interior(ed,8,2)->'environments')=7; -- revisões anteriores intactas
 assert (select count(*) from pavilion_plan_revisions where pavilion_number=8)=3;
 assert (select jsonb_agg(code order by code) from spaces where code like 'P8-%')
   ='["P8-01","P8-03","P8-04","P8-05","P8-06","P8-07","P8-08"]'; -- nada renumerado ou apagado
 begin perform preview_guided_sale(ed,array[p8]); raise exception 'P8-08 cotado';
 exception when sqlstate '22023' then assert sqlerrm like '%P8-08%retirada%'; end;
 begin perform save_guided_sale(ed,array[p8],'{}',pay,'x',null,buyer,gen_random_uuid()); raise exception 'P8-08 vendido';
 exception when sqlstate '22023' then null; end;
 begin perform save_deal(null,ed,(select company_id from deals where id=deal),a,null,null,array[p8],array[100::bigint],null);
   raise exception 'P8-08 negociado';
 exception when sqlstate '22023' then assert sqlerrm like '%P8-08%'; end;
 begin insert into deal_spaces(deal_id,space_id,price_cents) values(deal,p8,100); raise exception 'Vínculo direto aceito';
 exception when sqlstate '22023' then null; end;
 begin insert into contract_spaces(contract_id,space_id) values(contract,p8); raise exception 'Vínculo de contrato aceito';
 exception when sqlstate '22023' then null; end;

 -- Perfil de consulta não enxerga valores nem escreve.
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin perform preview_guided_sale(ed,array[l59]); raise exception 'Consulta cotou';
 exception when insufficient_privilege then null; end;
 assert not has_table_privilege('authenticated','commercial_fixed_price_imports','select');
 assert not has_table_privilege('authenticated','commercial_space_retirements','insert');
end $$;
