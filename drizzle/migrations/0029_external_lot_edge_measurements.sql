-- Cotas lineares confirmadas na prancha V1 para os 47 lotes externos padrão da edição 2027.
-- Apenas medidas de apresentação: área declarada, preço, disponibilidade, vendas e contratos não mudam.
-- Os lotes 14, 28 e 57 e os 18 lotes em envelopes conjuntos não recebem frente nem lateral.
do $$
declare
  ed constant uuid := '49af7d79-9bef-4981-9ecd-ddf64928036e';
  sha constant text := '5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0';
  plan constant text := 'V1 - Mapa parque Externo (10).pdf';
  -- Registro feito pela migração, sem conta individual de conferente.
  recorder constant uuid := '00000000-0000-0000-0000-000000000000';
  item record;
  cota record;
  latest record;
  sid uuid;
  lot_code text;
  before_state text;
  after_state text;
  n_ok integer;
begin
  perform from public.editions where id = ed and year = 2027;
  if not found then raise exception 'Edição 2027 não conferida.'; end if;

  select md5(concat_ws('|',
    (select string_agg(concat_ws(':', s.id, s.code, s.area_m2, s.list_price_cents, s.blocked), ',' order by s.id) from public.spaces s),
    (select string_agg(concat_ws(':', g.lot_number, g.declared_area_m2, g.observed_classification, g.evidence), ',' order by g.lot_number)
      from public.commercial_external_geometry g where g.edition_id = ed),
    (select string_agg(concat_ws(':', f.space_id, f.amount_cents), ',' order by f.space_id) from public.commercial_fixed_prices f),
    (select string_agg(r::text, ',' order by r::text) from public.commercial_pricing_rules r),
    (select string_agg(concat_ws(':', d.id, d.status, d.total_cents), ',' order by d.id) from public.deals d),
    (select string_agg(concat_ws(':', ds.deal_id, ds.space_id, ds.price_cents), ',' order by ds.deal_id, ds.space_id) from public.deal_spaces ds),
    (select string_agg(concat_ws(':', c.id, c.status, c.total_cents), ',' order by c.id) from public.contracts c)
  )) into before_state;

  for item in
    select n, r.block, r.street, r.face, r.area, r.side
    from (values
      (int4range(1, 9),   'I', 'Rua Argentina', 'Sul',   203, 18.0),
      (int4range(11, 14), 'D', 'Rua Argentina', 'Sul',   203, 18.0),
      (int4range(15, 23), 'I', 'Rua Uruguai',   'Norte', 203, 18.0),
      (int4range(23, 28), 'D', 'Rua Uruguai',   'Norte', 203, 18.0),
      (int4range(29, 31), 'J', 'Rua Uruguai',   'Sul',   227, 20.1),
      (int4range(45, 49), 'J', 'Rua Brasil',    'Norte', 227, 20.1),
      (int4range(51, 57), 'E', 'Rua Brasil',    'Norte', 227, 20.1),
      (int4range(58, 66), 'L', 'Rua Brasil',    'Sul',   227, 20.1),
      (int4range(66, 69), 'F', 'Rua Brasil',    'Sul',   227, 20.1)
    ) r(span, block, street, face, area, side)
    cross join lateral generate_series(lower(r.span), upper(r.span) - 1) n
    order by n
  loop
    select l.space_id, s.code into sid, lot_code
    from public.commercial_external_geometry g
    join public.commercial_external_space_links l on l.edition_id = g.edition_id and l.lot_number = g.lot_number
    join public.spaces s on s.id = l.space_id and s.edition_id = g.edition_id
    where g.edition_id = ed and g.lot_number = item.n and g.source_sha256 = sha
      and g.declared_area_m2 = item.area and s.area_m2 = item.area
      and g.evidence->>'document' = plan and g.evidence->>'block' = item.block
      and g.evidence->>'frontage' = item.street and g.evidence->>'original_envelope_id' is null;
    if not found then
      raise exception 'Lote externo % não confere com a quadra %, a % e a área de % m².', item.n, item.block, item.street, item.area;
    end if;

    for cota in
      select * from (values
        ('frontage', 11.3::numeric, 'Frente'),
        ('side', item.side::numeric, 'Lateral')
      ) c(axis, value, label)
    loop
      select m.value, m.status into latest from public.external_measurements m
        where m.edition_id = ed and m.space_id = sid and m.axis = cota.axis
        order by m.revision desc, m.part desc limit 1;
      if found then
        if latest.status = 'confirmed' and latest.value = cota.value
          and (select count(distinct m.part) from public.external_measurements m
            where m.edition_id = ed and m.space_id = sid and m.axis = cota.axis) = 1 then
          continue;
        end if;
        raise exception '% já possui outra medida de % registrada.', lot_code, lower(cota.label);
      end if;
      insert into public.external_measurements(edition_id, space_id, revision, axis, part, value, status,
        source, locator, evidence, verified_by)
      values (ed, sid, 1, cota.axis, 1, cota.value, 'confirmed', plan,
        format('p. 1 · Quadra %s · face %s · %s', item.block, item.face, item.street),
        format('%s de %s m no módulo da quadra %s (A = %s m², 11,3 × %s m), com a frente voltada para a %s. Área declarada de %s m² mantida.',
          cota.label, replace(trim(trailing '.' from trim(trailing '0' from cota.value::text)), '.', ','), item.block, item.area,
          replace(trim(trailing '.' from trim(trailing '0' from item.side::text)), '.', ','), item.street, item.area),
        recorder);
      insert into public.audit_log(table_name, record_id, action, actor, changes)
      values ('external_measurements', sid::text, 'INSERT', null, jsonb_build_object(
        'edition_id', ed, 'edition_year', 2027, 'space_id', sid, 'code', lot_code, 'lot_number', item.n,
        'axis', cota.axis, 'value', cota.value, 'status', 'confirmed', 'block', item.block, 'face', item.face,
        'street', item.street, 'declared_area_m2', item.area, 'plan', plan, 'plan_sha256', sha, 'page', 1,
        'migration', '0029'));
    end loop;
  end loop;

  select count(*) into n_ok from (
    select m.space_id from public.external_measurements m
    join public.commercial_external_space_links l on l.edition_id = m.edition_id and l.space_id = m.space_id
    where m.edition_id = ed and m.status = 'confirmed' and m.part = 1 and m.revision = 1
      and ((m.axis = 'frontage' and m.value = 11.3)
        or (m.axis = 'side' and m.value = case when l.lot_number <= 28 then 18.0 else 20.1 end))
    group by m.space_id having count(*) = 2) done;
  if n_ok <> 47 then raise exception 'Esperados 47 lotes com frente e lateral, encontrados %.', n_ok; end if;

  if exists (
    select from public.external_measurements m
    join public.commercial_external_space_links l on l.edition_id = m.edition_id and l.space_id = m.space_id
    join public.commercial_external_geometry g on g.edition_id = l.edition_id and g.lot_number = l.lot_number
    where m.edition_id = ed and m.axis in ('frontage', 'side')
      and (l.lot_number in (14, 28, 57) or g.evidence->>'original_envelope_id' is not null)) then
    raise exception 'Uma exceção documental recebeu frente ou lateral.';
  end if;

  select md5(concat_ws('|',
    (select string_agg(concat_ws(':', s.id, s.code, s.area_m2, s.list_price_cents, s.blocked), ',' order by s.id) from public.spaces s),
    (select string_agg(concat_ws(':', g.lot_number, g.declared_area_m2, g.observed_classification, g.evidence), ',' order by g.lot_number)
      from public.commercial_external_geometry g where g.edition_id = ed),
    (select string_agg(concat_ws(':', f.space_id, f.amount_cents), ',' order by f.space_id) from public.commercial_fixed_prices f),
    (select string_agg(r::text, ',' order by r::text) from public.commercial_pricing_rules r),
    (select string_agg(concat_ws(':', d.id, d.status, d.total_cents), ',' order by d.id) from public.deals d),
    (select string_agg(concat_ws(':', ds.deal_id, ds.space_id, ds.price_cents), ',' order by ds.deal_id, ds.space_id) from public.deal_spaces ds),
    (select string_agg(concat_ws(':', c.id, c.status, c.total_cents), ',' order by c.id) from public.contracts c)
  )) into after_state;
  if after_state is distinct from before_state then
    raise exception 'Áreas, preços, vendas ou contratos mudaram durante o registro das medidas.';
  end if;
end $$;