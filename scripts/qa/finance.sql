-- Run only from scripts/qa/finance.mjs on an isolated cluster. Whole example rolls back.
do $$
declare
  ed uuid:=(select id from public.editions where is_active);
  admin_id uuid:=gen_random_uuid(); operator_id uuid:=gen_random_uuid(); viewer_id uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid(); buyer uuid; sale uuid; contract uuid; batch uuid; source_id uuid; sid uuid;
  req uuid:=gen_random_uuid(); payment_key uuid; plan jsonb; expected bigint; r record; result jsonb;
  original jsonb; other_contract uuid; other_sale uuid; item uuid; inv jsonb; cancelled uuid;
  first_day date:=(select first_document_due from commercial_pricing_policies where edition_id=ed and version=1);
begin
  assert not has_table_privilege('authenticated','public.finance_receipt_log','SELECT');
  assert not has_table_privilege('authenticated','public.finance_contracts_v','SELECT');
  assert not has_function_privilege('anon','public.get_finance_ledger(uuid)','EXECUTE');
  assert not has_function_privilege('anon','public.finance_receive_installment(uuid,uuid,uuid,date,bigint,bigint,bigint,text,text)','EXECUTE');
  insert into auth.users(id) values(admin_id),(operator_id),(viewer_id),(outsider);
  insert into user_roles(user_id,role) values(admin_id,'admin'),(operator_id,'financeiro'),(viewer_id,'comercial'),(outsider,'consulta');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  insert into companies(legal_name,trade_name) values('Demonstração','Demonstração') returning id into buyer;
  insert into deals(edition_id,company_id,status,total_cents) values(ed,buyer,'contratada',9900000) returning id into sale;
  insert into contracts(edition_id,deal_id,number,company_id,total_cents) values(ed,sale,'Ensaio',buyer,10000000) returning id into contract;
  select space_id into sid from commercial_external_space_links where edition_id=ed and lot_number=45;
  insert into deal_spaces(deal_id,space_id,price_cents) values(sale,sid,9900000);
  insert into contract_spaces(contract_id,space_id) values(contract,sid);
  insert into guided_sales(deal_id,edition_id,contract_id,company_id,idempotency_key,payload_fingerprint,quote,company_snapshot,payment,payment_schedule,origin)
   values(sale,ed,contract,buyer,gen_random_uuid(),'test','{}','{}','{}','[]','historical');
  insert into historical_sale_batches(edition_id,file_sha256,p8_collective_confirmed,row_count)
    values(ed,repeat('e',64),false,1) returning id into batch;
  insert into historical_sale_rows(edition_id,batch_id,sheet,source_row,payload,deal_id)
    values(ed,batch,'Teste',1,'{}',sale) returning id into source_id;
  insert into historical_sales(deal_id,edition_id,source_row_id,business_key,content_signature,fees)
    values(sale,ed,source_id,'test','{}','{"ppci":55000,"financeira":45000}');
  select to_jsonb(v) into original from commercial_sale_records_v v where v.id=sale;
  select jsonb_agg(jsonb_build_object('amountCents',1000000,'dueOn',(first_day+make_interval(months=>i))::date) order by i)
    into plan from generate_series(0,9) i;
  result:=public.get_finance_ledger(ed)->'contracts'->0;
  assert result->>'kind'='sale' and result->'installments'='[]'::jsonb and result->>'grossCents'='10000000';
  assert result->'units'->0->>'segment'='automobile' and result->'fees'->>'ppci'='55000';
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  begin perform get_finance_ledger(ed); raise exception 'Financeiro visível sem permissão'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',operator_id::text,true);
  assert public.get_finance_ledger(ed)->'contracts'='[]'::jsonb;
  begin perform finance_schedule_sale(ed,contract,req,plan,'Teste'); raise exception 'Exposição de venda guiada'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  begin perform finance_schedule_sale(ed,contract,req,plan-'0'::int,'Teste'); raise exception 'Aceitou soma incorreta'; exception when invalid_parameter_value then null; end;
  perform finance_schedule_sale(ed,contract,req,plan,'Teste');
  perform finance_schedule_sale(ed,contract,req,plan,'Teste');
  assert (select count(*) from installments where contract_id=contract)=10;
  for r in select * from installments where contract_id=contract order by number loop
    payment_key:=gen_random_uuid();
    begin
      perform finance_receive_installment(ed,r.id,payment_key,r.due_date,0,901000,99000,'PIX',null);
      raise exception 'Desconto ignorou taxas';
    exception when invalid_parameter_value then null; end;
    perform finance_receive_installment(ed,r.id,payment_key,r.due_date,0,900000,100000,'PIX',null);
    perform finance_receive_installment(ed,r.id,payment_key,r.due_date,0,900000,100000,'PIX',null);
    begin
      perform register_payment(r.id,100000,r.due_date,'PIX',null,gen_random_uuid()::text);
      raise exception 'Desconto cobrado novamente';
    exception when unique_violation then null; end;
    expected:=10000000-100000*r.number;
    assert (select 10000000-sum(discount_cents) from finance_receipt_log where edition_id=ed)=expected;
    assert (select count(*) from payments where installment_id=r.id)=1;
    assert (select status from installments where id=r.id)='paga';
  end loop;
  assert (select sum(amount_cents) from payments)=9000000;
  assert original=(select to_jsonb(v) from commercial_sale_records_v v where v.id=sale);
  assert (select total_cents from contracts where id=contract)=10000000;
  assert (select sum(amount_cents) from installments where contract_id=contract)=10000000;
  assert (select sum((x->>'discountCents')::bigint) from jsonb_array_elements(get_finance_ledger(ed)->'contracts'->0->'installments') x)=1000000;
  insert into deals(edition_id,company_id,status,total_cents) values(ed,buyer,'contratada',30015) returning id into other_sale;
  insert into contracts(edition_id,deal_id,number,company_id,total_cents,status,signed_at)
    values(ed,other_sale,'Outra área',buyer,30015,'assinado',now()) returning id into other_contract;
  insert into installments(edition_id,contract_id,number,due_date,amount_cents)
    select ed,other_contract,n,first_day+n,10005 from generate_series(1,3)n;
  select id into item from installments where contract_id=other_contract and number=1;
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  assert jsonb_array_length(get_finance_ledger(ed)->'contracts')=1;
  begin perform finance_receive_installment(ed,item,gen_random_uuid(),first_day,0,9004,1001,null,null);
    raise exception 'Leitor conseguiu quitar'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',operator_id::text,true);
  perform finance_receive_installment(ed,item,gen_random_uuid(),first_day,0,2000,0,null,null);
  begin perform finance_receive_installment(ed,item,gen_random_uuid(),first_day,0,7004,1001,null,null);
    raise exception 'Aceitou saldo antigo'; exception when serialization_failure then null; end;
  perform finance_receive_installment(ed,item,gen_random_uuid(),first_day,2000,7004,1001,null,null);
  assert (select status from installments where id=item)='paga';
  select id into item from installments where contract_id=other_contract and number=2;
  begin perform finance_receive_installment(ed,item,gen_random_uuid(),first_day+3,0,9004,1001,null,null);
    raise exception 'Aceitou desconto fora do prazo'; exception when invalid_parameter_value then null; end;
  perform finance_receive_installment(ed,item,gen_random_uuid(),first_day+3,0,10005,0,null,null);
  assert (select discount_cents from finance_receipt_log where installment_id=item)=0;
  select id into item from installments where contract_id=other_contract and number=3;
  insert into commercial_contract_terms(edition_id,policy_version,contract_id,company_id,space_ids,version,
      discount_modality,discount_basis_points,fees,recorded_by)
    values(ed,1,other_contract,buyer,'{}',1,'eligible_member',1000,'[]',admin_id);
  begin perform finance_receive_installment(ed,item,gen_random_uuid(),first_day,0,9004,1001,null,null);
    raise exception 'Benefícios acumulados'; exception when invalid_parameter_value then null; end;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_contract_status(other_contract,'cancelado','Teste');
  begin perform finance_receive_installment(ed,item,gen_random_uuid(),first_day,0,10005,0,null,null);
    raise exception 'Baixa após cancelamento'; exception when serialization_failure then null; end;
  assert (select count(*) from payments p join installments i on i.id=p.installment_id where i.contract_id=other_contract)=3;
end $$;
