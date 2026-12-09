create or replace function public.claim_due_reminders()
returns table(activity_id uuid, profile_id uuid, start_at timestamptz, title text, location text, all_day boolean, timezone text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
  with due as (
    select a.id as d_id, a.start_at as d_start, a.title as d_title, a.location as d_location, a.all_day as d_all_day, e.timezone as d_tz, a.created_by as d_creator
    from public.activities a
    join public.editions e on e.id = a.edition_id
    where a.status = 'aberta' and a.start_at > now() and a.start_at <= now() + interval '60 minutes'
  ), rec as (
    select d.d_id as r_id, x.p as r_profile, d.d_start as r_start from due d
    cross join lateral (select aa.profile_id as p from public.activity_assignees aa where aa.activity_id = d.d_id union select d.d_creator) x
    where x.p is not null
  ), ins as (
    insert into public.activity_reminder_deliveries as ard (activity_id, profile_id, start_at)
    select r.r_id, r.r_profile, r.r_start from rec r on conflict do nothing
    returning ard.activity_id as i_activity, ard.profile_id as i_profile
  )
  select ins.i_activity, ins.i_profile, d.d_start, d.d_title, d.d_location, d.d_all_day, d.d_tz
  from ins join due d on d.d_id = ins.i_activity;
end $$;
revoke execute on function public.claim_due_reminders() from public, anon, authenticated;
grant execute on function public.claim_due_reminders() to service_role;