-- Uma instrução SELECT. Executar em uma sessão administrativa autenticada,
-- dentro de BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY ... ROLLBACK.
-- Não seleciona um usuário, não eleva privilégios, não cria objetos.
-- Saída restrita: os IDs visíveis abaixo servem para corrigir o cadastro.
with edition as materialized (
  select id, name from public.editions where is_active
    and public.has_role(auth.uid(), 'admin')
    and public.can_read('mapa') and public.can_read('comercial')
), payload as materialized (
  select id, name, public.get_commercial_details(id,null) as details,
    public.get_map_lots(id,null) as map,
    public.get_commercial_overview(id) as overview
  from edition
), listed as materialized (
  select p.id as edition_id, (lot->>'id')::uuid as id, lot
  from payload p, jsonb_array_elements(p.details->'lots') lot
), mapped as materialized (
  select p.id as edition_id, (lot->>'id')::uuid as id,
    lot-'saleGroupKey' as lot, lot->>'saleGroupKey' as group_key
  from payload p, jsonb_array_elements(p.map) lot
), states as materialized (
  select s.edition_id,s.id,s.commercial_status,s.active_deal_id,s.is_demo
  from public.space_status_v s join edition e on s.edition_id=e.id
), paired as (
  select edition_id,id,l.lot as a,m.lot as b
  from listed l full join mapped m using(edition_id,id)
), failures as (
  select edition_id,id,case when a is null then 'extra no mapa' else 'ausente no mapa' end field
    from paired where a is null or b is null
  union all
  select edition_id,id,k from paired, lateral jsonb_object_keys(a||b) as keys(k)
    where a->k is distinct from b->k
  union all
  select edition_id,id,'repetido na lista' from listed group by edition_id,id having count(*)>1
  union all
  select edition_id,id,'repetido no mapa' from mapped group by edition_id,id having count(*)>1
  union all
  select edition_id,id,'situação ou venda ativa' from listed l left join states s using(edition_id,id)
    where l.lot->>'status' is distinct from s.commercial_status
       or l.lot#>>'{deal,id}' is distinct from s.active_deal_id::text
  union all
  select edition_id,id,'vínculo visual ausente ou ambíguo' from mapped
    where (lot->>'environmentId' is null)=(lot->>'geometryId' is null)
  union all
  select edition_id,id,'vínculo de venda' from mapped
    where (lot->>'status'='vendido') is distinct from (group_key is not null)
       or (lot->>'status'='vendido' and lot#>>'{deal,id}' is null)
  union all
  select m.edition_id,m.id,'agrupamento inconsistente'
    from mapped m join mapped other on other.edition_id=m.edition_id and m.id<>other.id
      and m.group_key is not null and other.group_key is not null
      and ((m.group_key=other.group_key)<>(m.lot#>>'{deal,id}'=other.lot#>>'{deal,id}'))
), scopes as (
  select p.id as edition_id,'overall'::text as segment,p.overview->'overall' as totals from payload p
  union all
  select p.id,s->>'key',s from payload p,jsonb_array_elements(p.overview->'segments') s
), stats as (
  select q.edition_id,q.segment,q.totals,jsonb_build_object(
    'total',count(l.id),
    'sold',count(*) filter(where lot->>'status'='vendido'),
    'available',count(*) filter(where lot->>'status'='disponivel'),
    'reserved',count(*) filter(where lot->>'status'='reservado'),
    'negotiating',count(*) filter(where lot->>'status'='em_negociacao'),
    'blocked',count(*) filter(where lot->>'status'='bloqueado'),
    'areaKnownCount',count(lot->>'areaM2'),
    'knownAreaM2',sum((lot->>'areaM2')::numeric),
    'soldAreaM2',case when count(lot->>'areaM2')>0 and count(*) filter(where lot->>'status'='vendido')=0 then 0
      else sum((lot->>'areaM2')::numeric) filter(where lot->>'status'='vendido') end
    ) || case when q.totals ? 'grossCents' then jsonb_build_object(
    'pricedCount',count(lot->>'grossCents'),
    'grossCents',sum((lot->>'grossCents')::bigint),
    'availablePricedCount',count(lot->>'grossCents') filter(where lot->>'status'='disponivel'),
    'availableGrossCents',case when count(lot->>'grossCents')>0 and count(*) filter(where lot->>'status'='disponivel')=0 then 0
      else sum((lot->>'grossCents')::bigint) filter(where lot->>'status'='disponivel') end
    ) else '{}'::jsonb end as actual
  from scopes q left join listed l on l.edition_id=q.edition_id
    and (q.segment='overall' or q.segment=l.lot->>'segmentKey')
  group by q.edition_id,q.segment,q.totals
)
select jsonb_build_object(
  'edition',p.name,'editionId',p.id,'at',transaction_timestamp(),'snapshot',txid_current_snapshot()::text,
  'readOnly',current_setting('transaction_read_only'),'profile','admin','scope','todas as situações',
  'list',jsonb_array_length(p.details->'lots'),'map',jsonb_array_length(p.map),
  'sales',jsonb_array_length(p.details->'sales'),
  'groups',(select count(distinct group_key) from mapped where edition_id=p.id),
  'differences',(select coalesce(jsonb_agg(to_jsonb(f)-'edition_id' order by id),'[]') from
    (select edition_id,id,array_agg(distinct field order by field) as fields from failures
      where edition_id=p.id group by edition_id,id) f),
  'segments',(select jsonb_object_agg(segment,actual) from stats where edition_id=p.id),
  'metrics',(select coalesce(jsonb_agg(jsonb_build_object('segment',segment,'field',k)),'[]')
    from stats, lateral jsonb_object_keys(actual) keys(k)
    where edition_id=p.id and totals->k is distinct from actual->k),
  'outside',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'demo',s.is_demo)),'[]') from states s
    where s.edition_id=p.id and not exists(select from listed l where l.edition_id=s.edition_id and l.id=s.id)),
  'review',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'segment',lot->>'segmentKey','code',lot->>'code',
    'area',lot->>'areaM2' is null or (lot->>'areaPending')::boolean,
    'price',case when lot ? 'grossCents' then lot->>'grossCents' is null end,
    'corner',lot->>'cornerState'='pending','available',lot->>'status'='disponivel')
    order by lot->>'segmentKey',lot->>'code'),'[]')
    from listed where edition_id=p.id and (lot->>'areaM2' is null or (lot->>'areaPending')::boolean
      or (lot ? 'grossCents' and lot->>'grossCents' is null) or lot->>'cornerState'='pending'))
) as report
from payload p;
