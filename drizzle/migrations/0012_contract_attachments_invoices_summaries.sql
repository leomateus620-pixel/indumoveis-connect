-- Contratos: até 10 anexos por venda e tipo (contrato / nota fiscal) e resumo de documento. Somente aditiva.
alter table public.guided_sale_attachments
  add column if not exists kind text not null default 'contrato';
do $$ begin
  if not exists (select from pg_constraint where conname = 'guided_sale_attachments_kind_check') then
    alter table public.guided_sale_attachments
      add constraint guided_sale_attachments_kind_check check (kind in ('contrato','nota_fiscal'));
  end if;
end $$;
create index if not exists guided_sale_attachments_deal_kind_idx
  on public.guided_sale_attachments (deal_id, kind);

create or replace function public.guided_attachment_rules(p_kind text, p_name text, p_mime text, p_size bigint)
returns void language plpgsql immutable set search_path = pg_catalog, public as $$
declare ext text := lower(substring(coalesce(p_name,'') from '\.([^.]+)$'));
begin
  if coalesce(btrim(p_name),'') = '' or length(p_name) > 255 then raise exception 'Arquivo sem nome válido.' using errcode='22023'; end if;
  if p_size is null or p_size <= 0 then raise exception 'Arquivo vazio.' using errcode='22023'; end if;
  if p_size > 26214400 then raise exception 'Arquivo acima de 25 MB.' using errcode='22023'; end if;
  if p_kind = 'contrato' then
    if ext is distinct from 'pdf' or p_mime is distinct from 'application/pdf' then
      raise exception 'O contrato deve ser um PDF.' using errcode='22023'; end if;
  elsif p_kind = 'nota_fiscal' then
    if not ((ext = 'pdf' and p_mime = 'application/pdf') or (ext in ('jpg','jpeg') and p_mime = 'image/jpeg')
      or (ext = 'png' and p_mime = 'image/png') or (ext = 'xml' and p_mime in ('application/xml','text/xml'))) then
      raise exception 'A nota fiscal deve ser PDF, JPG, PNG ou XML de NF-e.' using errcode='22023'; end if;
  else
    raise exception 'Tipo de anexo inválido.' using errcode='22023';
  end if;
end $$;

create or replace function public.begin_guided_sale_document(
  p_deal_id uuid, p_kind text, p_name text, p_mime text, p_size bigint, p_idempotency_key uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  actor uuid := public.require_guided_sales_admin();
  sale public.guided_sales;
  storage_key text := 'guided-sale:' || p_idempotency_key::text;
  prior public.documents;
  v_id uuid := gen_random_uuid();
  v_path text;
  used integer;
begin
  if p_idempotency_key is null then raise exception 'Chave do envio ausente.' using errcode='22023'; end if;
  perform public.guided_attachment_rules(p_kind, p_name, p_mime, p_size);
  select * into sale from public.guided_sales where deal_id = p_deal_id;
  if not found then raise exception 'Venda não encontrada.' using errcode='22023'; end if;
  if not exists (select from public.editions where id = sale.edition_id and is_active and not is_historical) then
    raise exception 'A venda precisa pertencer à edição ativa.' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || ':' || storage_key, 0));
  select d.* into prior from public.documents d where d.uploaded_by = actor and d.idempotency_key = storage_key;
  if found then
    if prior.name is distinct from p_name or prior.size_bytes is distinct from p_size
      or prior.mime_type is distinct from p_mime or not exists (
        select from public.guided_sale_attachments a where a.document_id = prior.id and a.kind = p_kind) then
      raise exception 'A chave do arquivo já está em uso. Selecione o arquivo novamente.' using errcode='22023';
    end if;
    return jsonb_build_object('id', prior.id, 'storage_path', prior.storage_path, 'status', prior.status);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('guided-attach:' || p_deal_id::text || ':' || p_kind, 0));
  select count(*) into used from public.guided_sale_attachments where deal_id = p_deal_id and kind = p_kind;
  if used >= 10 then
    raise exception 'Limite de 10 arquivos deste tipo por venda atingido.' using errcode='23514';
  end if;
  v_path := public.doc_safe_path(sale.edition_id, v_id, p_name);
  insert into public.documents(id, root_id, edition_id, name, category, storage_path, mime_type, size_bytes,
    version, uploaded_by, status, is_current, idempotency_key)
  values (v_id, v_id, sale.edition_id, p_name, p_kind, v_path, p_mime, p_size, 1, actor, 'pendente', false, storage_key);
  insert into public.guided_sale_attachments(document_id, edition_id, staged_by, kind)
  values (v_id, sale.edition_id, actor, p_kind);
  return jsonb_build_object('id', v_id, 'storage_path', v_path, 'status', 'pendente');
end $$;

create or replace function public.attach_guided_sale_document(p_deal_id uuid, p_attachment_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  actor uuid := public.require_guided_sales_admin();
  sale public.guided_sales;
  attachment public.guided_sale_attachments;
  doc public.documents;
  used integer;
begin
  select * into sale from public.guided_sales where deal_id = p_deal_id for update;
  if not found then raise exception 'Venda não encontrada.' using errcode='22023'; end if;
  select * into attachment from public.guided_sale_attachments where document_id = p_attachment_id for update;
  if not found or attachment.edition_id <> sale.edition_id then
    raise exception 'O arquivo precisa pertencer à edição da venda.' using errcode='22023'; end if;
  if attachment.deal_id = sale.deal_id then
    return jsonb_build_object('id', attachment.document_id, 'kind', attachment.kind, 'status', 'ativo'); end if;
  if attachment.deal_id is not null or attachment.staged_by <> actor then
    raise exception 'Use um arquivo enviado por você para esta venda.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('guided-attach:' || sale.deal_id::text || ':' || attachment.kind, 0));
  select count(*) into used from public.guided_sale_attachments
    where deal_id = sale.deal_id and kind = attachment.kind;
  if used >= 10 then
    raise exception 'Limite de 10 arquivos deste tipo por venda atingido.' using errcode='23514'; end if;
  select * into strict doc from public.documents where id = p_attachment_id for update;
  if doc.root_id <> doc.id or doc.uploaded_by <> actor or doc.status <> 'pendente'
    or doc.category is distinct from attachment.kind then
    raise exception 'Envie o arquivo pelo menu Contratos.' using errcode='22023'; end if;
  perform public.guided_attachment_rules(attachment.kind, doc.name, doc.mime_type, doc.size_bytes);
  if exists (select from public.document_links where document_id = doc.id) then
    raise exception 'O arquivo já pertence a outro registro.' using errcode='22023'; end if;
  update public.guided_sale_attachments set deal_id = sale.deal_id, attached_by = actor, attached_at = now()
    where document_id = doc.id;
  perform public.finalize_document_upload(doc.id);
  insert into public.document_links(document_id, entity_type, entity_id) values
    (doc.id, 'deal', sale.deal_id), (doc.id, 'contract', sale.contract_id);
  if attachment.kind = 'nota_fiscal' and sale.company_id is not null then
    insert into public.document_links(document_id, entity_type, entity_id)
      values (doc.id, 'company', sale.company_id) on conflict do nothing;
  end if;
  return jsonb_build_object('id', doc.id, 'kind', attachment.kind, 'status', 'ativo');
end $$;

create or replace function public.attach_guided_sale_contract(p_deal_id uuid, p_attachment_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.require_guided_sales_admin();
  if exists (select from public.guided_sale_attachments where document_id = p_attachment_id and kind <> 'contrato') then
    raise exception 'Este arquivo é uma nota fiscal, não o contrato.' using errcode='22023'; end if;
  perform public.attach_guided_sale_document(p_deal_id, p_attachment_id);
end $$;

create or replace function public.commercial_sale_document_state(p_deal_id uuid, p_document_id uuid, p_status contract_status)
returns text language sql stable set search_path = pg_catalog, public as $$
  select case when p_document_id is not null then 'attested'
    when p_status='assinado' then 'signed'
    when exists(select from public.guided_sale_attachments where deal_id=p_deal_id and kind='contrato') then 'document_review'
    else 'pending_document' end
$$;

create or replace function public.get_sale_attachment_counts(p_edition_id uuid)
returns table(deal_id uuid, contracts integer, invoices integer)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  perform public.require_guided_sales_admin();
  return query select a.deal_id, (count(*) filter (where a.kind='contrato'))::integer,
      (count(*) filter (where a.kind='nota_fiscal'))::integer
    from public.guided_sale_attachments a
    where a.edition_id = p_edition_id and a.deal_id is not null group by a.deal_id;
end $$;

create table if not exists public.document_summaries (
  root_id uuid primary key references public.documents(id),
  kind text not null check (kind in ('contrato','nota_fiscal')),
  status text not null default 'fila' check (status in ('fila','lendo','pronto','falhou','ilegivel')),
  model text,
  source_hash text,
  fields jsonb not null default '{}'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  error text,
  generated_at timestamptz,
  generated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
create index if not exists document_summaries_generated_by_idx on public.document_summaries(generated_by);
alter table public.document_summaries enable row level security;
drop policy if exists "summaries read" on public.document_summaries;
create policy "summaries read" on public.document_summaries for select to authenticated
  using (public.can_read_document(root_id));
revoke all on public.document_summaries from anon, authenticated;
grant select on public.document_summaries to authenticated;
grant all on public.document_summaries to service_role;

revoke execute on function public.begin_guided_sale_document(uuid,text,text,text,bigint,uuid) from public, anon;
revoke execute on function public.attach_guided_sale_document(uuid,uuid) from public, anon;
revoke execute on function public.get_sale_attachment_counts(uuid) from public, anon;
grant execute on function public.begin_guided_sale_document(uuid,text,text,text,bigint,uuid) to authenticated;
grant execute on function public.attach_guided_sale_document(uuid,uuid) to authenticated;
grant execute on function public.get_sale_attachment_counts(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.attest_historical_sale(p_deal_id uuid, p_attachment_id uuid, p_signed_on date, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := public.require_guided_sales_admin();
  sale public.guided_sales;
  edition uuid;
  document_id uuid;
  reviewed_at timestamptz := clock_timestamp();
  note text := nullif(btrim(p_note),'');
begin
  select edition_id into edition from public.guided_sales where deal_id=p_deal_id and origin='historical';
  perform public.lock_guided_sale_edition(edition);
  select * into sale from public.guided_sales where deal_id=p_deal_id and origin='historical' for update;
  if not found or not exists(select from public.deals where id=p_deal_id and status='contratada')
    or note is null or length(note)>1000 or p_signed_on is null
    or p_signed_on>(select (reviewed_at at time zone timezone)::date from public.editions where id=edition) then
    raise exception 'Informe a data e a evidência da assinatura do contrato histórico.' using errcode='22023';
  end if;
  if sale.signed_at is not null then
    if sale.signed_by=actor and sale.signature_note=note and exists(select from public.historical_sales
      where deal_id=p_deal_id and actual_signed_on=p_signed_on) and (p_attachment_id is null or exists(
        select from public.guided_sale_attachments a join public.documents d on d.root_id=a.document_id
        where a.document_id=p_attachment_id and a.deal_id=p_deal_id and a.kind='contrato' and d.id=sale.signature_document_id)) then
      return public.guided_sale_result(p_deal_id);
    end if;
    raise exception 'Esta venda já tem assinatura registrada.' using errcode='23505';
  end if;
  if p_attachment_id is not null then perform public.attach_guided_sale_contract(p_deal_id,p_attachment_id); end if;
  select d.id into document_id from public.guided_sale_attachments a
    join public.documents root on root.id=a.document_id
    join public.documents d on d.root_id=root.id and d.is_current
    join storage.objects o on o.bucket_id='documents' and o.name=d.storage_path
    where a.deal_id=p_deal_id and a.kind='contrato' and d.status='ativo' and d.mime_type='application/pdf'
      and (p_attachment_id is null or a.document_id=p_attachment_id)
    order by a.attached_at desc,a.document_id desc limit 1 for share of root,d;
  if document_id is null then raise exception 'Anexe o PDF assinado para registrar a conferência.' using errcode='22023'; end if;

  update public.guided_sales set signed_at=reviewed_at,signed_by=actor,signature_note=note,
    signature_document_id=document_id where deal_id=p_deal_id;
  update public.historical_sales set actual_signed_on=p_signed_on where deal_id=p_deal_id;
  update public.contracts set status='assinado',signed_at=reviewed_at,signature_note=note where id=sale.contract_id;
  return public.guided_sale_result(p_deal_id);
end $function$;

CREATE OR REPLACE FUNCTION public.complete_guided_sale(p_deal_id uuid, p_signature_note text, p_attachment_id uuid DEFAULT NULL::uuid, p_payment jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := public.require_guided_sales_admin();
  sale public.guided_sales;
  deal public.deals;
  contract public.contracts;
  signed_note text := nullif(btrim(p_signature_note), '');
  verified jsonb;
  normalized_payment jsonb;
  current_terms integer;
  existing_edition uuid;
  signed_document_id uuid;
  expected_space_ids uuid[];
begin
  if signed_note is null or length(signed_note) > 1000 then
    raise exception 'Registre como a assinatura do contrato foi obtida.' using errcode = '22023';
  end if;
  select edition_id into existing_edition from public.guided_sales where deal_id = p_deal_id;
  perform public.lock_guided_sale_edition(existing_edition);
  select * into sale from public.guided_sales where deal_id = p_deal_id for update;
  if not found then raise exception 'Venda não encontrada.' using errcode = '22023'; end if;
  select * into strict deal from public.deals where id = p_deal_id for update;
  select * into strict contract from public.contracts where id = sale.contract_id for update;
  if deal.status = 'contratada' and contract.status = 'assinado' then
    if sale.signature_note is distinct from signed_note or sale.signed_by is distinct from actor
      or (p_attachment_id is not null and not exists (
        select from public.guided_sale_attachments where document_id = p_attachment_id and deal_id = sale.deal_id and kind = 'contrato'
      ))
    then raise exception 'Esta venda já tem assinatura registrada.' using errcode = '23505'; end if;
    return public.guided_sale_result(sale.deal_id);
  end if;
  if deal.status <> 'reservada' or contract.status <> 'elaboracao'
    or not exists (select from public.editions where id = sale.edition_id and is_active and not is_historical)
  then raise exception 'A venda não está aguardando assinatura na edição ativa.' using errcode = '22023'; end if;

  select array_agg((lot->>'id')::uuid order by (lot->>'id')::uuid)
    into expected_space_ids from jsonb_array_elements(sale.quote->'lots') as lots(lot);
  perform from public.spaces where edition_id = sale.edition_id and id = any(expected_space_ids)
    order by id for update;
  if expected_space_ids is distinct from (
      select array_agg(space_id order by space_id) from public.contract_spaces where contract_id = sale.contract_id
    ) or exists (
      select from unnest(expected_space_ids) as requested(space_id)
      left join public.commercial_lot_facts_v f
        on f.edition_id = sale.edition_id and f.space_id = requested.space_id
      where f.commercial_status is distinct from 'reservado' or f.active_deal_id is distinct from sale.deal_id
    )
  then raise exception 'Os lotes da reserva mudaram. Confira a situação no mapa antes de concluir.'
    using errcode = '40001'; end if;

  if p_attachment_id is not null then
    perform public.attach_guided_sale_contract(p_deal_id, p_attachment_id);
  end if;
  select d.id into signed_document_id
  from public.guided_sale_attachments a
  join public.documents root on root.id = a.document_id
  join public.documents d on d.root_id = root.id and d.is_current
  join storage.objects o on o.bucket_id = 'documents' and o.name = d.storage_path
  where a.deal_id = sale.deal_id and a.kind = 'contrato' and d.status = 'ativo' and d.mime_type = 'application/pdf'
    and (p_attachment_id is null or p_attachment_id = a.document_id)
  order by a.attached_at desc, a.document_id desc limit 1
  for share of root, d;
  if signed_document_id is null then
    raise exception 'Anexe o contrato assinado em PDF para concluir a venda.' using errcode = '22023';
  end if;

  verified := public.guided_sale_payment(sale.edition_id, contract.pricing_policy_version,
    sale.quote->>'segmentKey', deal.total_cents, coalesce(p_payment, sale.payment));
  normalized_payment := verified->'payment';
  select coalesce(max(version), 0) into current_terms from public.commercial_contract_terms
  where edition_id = sale.edition_id and contract_id = sale.contract_id;
  if normalized_payment is distinct from sale.payment or current_terms = 0 then
    perform public.record_contract_pricing_terms(sale.contract_id, current_terms,
      normalized_payment->>'discountModality', normalized_payment->>'discountEvidence',
      array(select jsonb_array_elements_text(normalized_payment->'feeKeys')), normalized_payment->>'feeEvidence', null);
  end if;

  update public.guided_sales set payment = normalized_payment, payment_schedule = verified->'schedule',
    signed_at = now(), signed_by = actor, signature_note = signed_note,
    signature_document_id = signed_document_id where deal_id = sale.deal_id;
  perform public.set_contract_status(sale.contract_id, 'emitido', null);
  perform public.set_contract_status(sale.contract_id, 'assinado', signed_note);
  perform public.generate_installments(sale.contract_id, (normalized_payment->>'installmentCount')::integer,
    (normalized_payment->>'firstDueOn')::date, (normalized_payment->>'intervalMonths')::integer);
  return public.guided_sale_result(sale.deal_id);
end $function$;

CREATE OR REPLACE FUNCTION public.guard_guided_sale_signature()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  sale public.guided_sales;
begin
  select * into sale from public.guided_sales where contract_id = old.id;
  if not found then return new; end if;
  if old.edition_id is distinct from new.edition_id or old.company_id is distinct from new.company_id
    or old.deal_id is distinct from new.deal_id or old.created_by is distinct from new.created_by
    or old.total_cents is distinct from new.total_cents or old.deal_snapshot is distinct from new.deal_snapshot
  then raise exception 'A identidade e a cotação da venda ficam registradas no histórico.' using errcode = '42501'; end if;
  if old.status is distinct from new.status and new.status in ('emitido', 'assinado')
    and (sale.signed_by is distinct from auth.uid() or sale.signed_at is null
      or (new.status = 'assinado' and sale.signature_note is distinct from new.signature_note)
      or not exists (
        select from public.guided_sale_attachments a
        join public.documents d on d.id = a.document_id
        join public.document_links l on l.document_id = d.id
        where a.deal_id = sale.deal_id and a.kind = 'contrato' and d.status = 'ativo' and d.mime_type = 'application/pdf'
          and l.entity_type = 'contract' and l.entity_id = sale.contract_id
      ))
  then raise exception 'Anexe o contrato e registre a assinatura pelo Modo Comercialização.' using errcode = '42501'; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.get_guided_sale_core(p_deal_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  result jsonb;
begin
  perform public.require_guided_sales_admin();
  select public.guided_sale_result(s.deal_id) || jsonb_build_object(
    'editionId', s.edition_id, 'createdBy', s.created_by, 'createdAt', s.created_at,
    'createdByName', p.full_name, 'quote', s.quote, 'payment', s.payment,
    'schedule', s.payment_schedule,
    'company', s.company_snapshot,
    'signature', case when s.signed_at is not null then jsonb_build_object(
      'signedBy', s.signed_by, 'signedAt', s.signed_at, 'note', s.signature_note,
      'documentId', s.signature_document_id
    ) end,
    'attachments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', current_doc.id, 'rootId', a.document_id, 'name', current_doc.name, 'createdAt', current_doc.created_at,
        'storagePath', current_doc.storage_path, 'mimeType', current_doc.mime_type, 'kind', a.kind
      ) order by a.attached_at, a.document_id)
      from public.guided_sale_attachments a
      join public.documents current_doc on current_doc.root_id = a.document_id and current_doc.is_current
        and current_doc.status = 'ativo'
      where a.deal_id = s.deal_id and a.kind = 'contrato' and public.can_read_document(current_doc.id)
    ), '[]'::jsonb),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', current_doc.id, 'rootId', a.document_id, 'name', current_doc.name, 'createdAt', current_doc.created_at,
        'storagePath', current_doc.storage_path, 'mimeType', current_doc.mime_type, 'kind', a.kind
      ) order by a.attached_at, a.document_id)
      from public.guided_sale_attachments a
      join public.documents current_doc on current_doc.root_id = a.document_id and current_doc.is_current
        and current_doc.status = 'ativo'
      where a.deal_id = s.deal_id and a.kind = 'nota_fiscal' and public.can_read_document(current_doc.id)
    ), '[]'::jsonb)
  ) into result from public.guided_sales s
  left join public.profiles p on p.id = s.created_by
  where s.deal_id = p_deal_id;
  return result;
end $function$;
