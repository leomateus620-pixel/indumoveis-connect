-- Additive map projection: delegate validation and sensitive-field masking.
create function public.get_map_lots(p_edition_id uuid, p_segment text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_lots jsonb := public.get_commercial_lots(p_edition_id, p_segment);
begin
  return (
    select coalesce(jsonb_agg(
      case when f.space_id is not null then
        item.lot || jsonb_build_object(
          'status', 'vendido',
          'saleGroupKey', md5(p_edition_id::text || ':' || f.active_deal_id::text)
        )
      else item.lot end
      order by item.position
    ), '[]'::jsonb)
    from jsonb_array_elements(v_lots) with ordinality as item(lot, position)
    left join public.commercial_lot_facts_v f
      on f.edition_id = p_edition_id
      and f.space_id = (item.lot ->> 'id')::uuid
      and f.commercial_status = 'vendido'
      and f.active_deal_id is not null
      and exists (
        select 1 from public.deals d
        where d.id = f.active_deal_id and d.edition_id = f.edition_id
      )
  );
end
$function$;

revoke all on function public.get_map_lots(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.get_map_lots(uuid, text) to authenticated;

-- Record the installed definition and ACL statements in the legacy history too.
insert into supabase_migrations.schema_migrations(version, name, statements)
values (
  '20261204041500',
  'map_lots',
  array[
    pg_get_functiondef('public.get_map_lots(uuid,text)'::regprocedure),
    'revoke all on function public.get_map_lots(uuid, text) from public, anon, authenticated, service_role;',
    'grant execute on function public.get_map_lots(uuid, text) to authenticated;'
  ]
);
