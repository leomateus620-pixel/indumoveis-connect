
-- ===== Push devices =====
create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  fcm_token text not null unique,
  platform text,
  user_agent text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_devices_profile_idx on public.push_devices(profile_id) where revoked_at is null;
grant select, insert, update on public.push_devices to authenticated;
grant all on public.push_devices to service_role;
alter table public.push_devices enable row level security;
create policy "Own devices select" on public.push_devices for select to authenticated using (profile_id = (select auth.uid()));
create policy "Own devices insert" on public.push_devices for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "Own devices update" on public.push_devices for update to authenticated using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

create table public.push_send_log (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid,
  activity_id uuid,
  device_id uuid,
  kind text not null,
  title text,
  status text not null check (status in ('sent','failed','stale_token')),
  error_message text,
  created_at timestamptz not null default now()
);
grant all on public.push_send_log to service_role;
alter table public.push_send_log enable row level security;

-- ===== Notification outbox =====
create table public.notification_events (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null,
  kind text not null check (kind in ('added','changed','cancelled','deleted')),
  actor_id uuid,
  target_profile_id uuid,
  recipients uuid[],
  snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','processing','processed','failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  claimed_at timestamptz
);
create index notification_events_pending_idx on public.notification_events(created_at) where status in ('pending','processing');
grant all on public.notification_events to service_role;
alter table public.notification_events enable row level security;

create table public.notification_deliveries (
  event_id uuid not null references public.notification_events(id) on delete cascade,
  profile_id uuid not null,
  channel text not null,
  created_at timestamptz not null default now(),
  primary key (event_id, profile_id, channel)
);
grant all on public.notification_deliveries to service_role;
alter table public.notification_deliveries enable row level security;

create table public.activity_reminder_deliveries (
  activity_id uuid not null,
  profile_id uuid not null,
  start_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (activity_id, profile_id, start_at)
);
grant all on public.activity_reminder_deliveries to service_role;
alter table public.activity_reminder_deliveries enable row level security;

create table public.activity_assignee_tx_marks (
  txid bigint not null,
  activity_id uuid not null,
  profile_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (txid, activity_id, profile_id)
);
grant all on public.activity_assignee_tx_marks to service_role;
alter table public.activity_assignee_tx_marks enable row level security;

-- ===== Google Calendar =====
create table public.google_calendar_connections (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  google_email text,
  google_subject text,
  secondary_calendar_id text,
  scopes_granted text[],
  status text not null default 'waiting_authorization' check (status in ('waiting_authorization','preparing_calendar','synchronizing','connected','reconnect_required','error','disconnecting')),
  error_code text,
  connection_generation integer not null default 1,
  access_token_ciphertext text, access_token_iv text, access_token_tag text,
  refresh_token_ciphertext text, refresh_token_iv text, refresh_token_tag text,
  token_expires_at timestamptz,
  backfill_total integer not null default 0,
  backfill_done integer not null default 0,
  last_sync_at timestamptz,
  connected_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant all on public.google_calendar_connections to service_role;
alter table public.google_calendar_connections enable row level security;

create table public.google_calendar_oauth_attempts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  state_hash text not null unique,
  return_origin text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
grant all on public.google_calendar_oauth_attempts to service_role;
alter table public.google_calendar_oauth_attempts enable row level security;

create table public.google_calendar_event_map (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null,
  google_calendar_id text not null,
  google_event_id text not null,
  content_hash text,
  last_synced_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (profile_id, activity_id)
);
grant all on public.google_calendar_event_map to service_role;
alter table public.google_calendar_event_map enable row level security;

create table public.google_sync_outbox (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null,
  operation text not null default 'upsert' check (operation in ('upsert','delete')),
  status text not null default 'queued' check (status in ('queued','in_flight','completed','failed','dead_letter','reconnect_required','cancelled')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  connection_generation integer not null,
  is_initial_backfill boolean not null default false,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index google_sync_outbox_dedupe on public.google_sync_outbox(profile_id, activity_id, connection_generation) where status = 'queued';
create index google_sync_outbox_ready on public.google_sync_outbox(next_attempt_at) where status in ('queued','in_flight');
grant all on public.google_sync_outbox to service_role;
alter table public.google_sync_outbox enable row level security;

-- ===== Helpers =====
create or replace function public.enqueue_google_sync(p_profile uuid, p_activity uuid, p_operation text default 'upsert', p_backfill boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_gen integer;
begin
  if p_profile is null or p_activity is null then return; end if;
  select connection_generation into v_gen from public.google_calendar_connections
   where profile_id = p_profile and status in ('synchronizing','connected');
  if v_gen is null then return; end if;
  insert into public.google_sync_outbox(profile_id, activity_id, operation, connection_generation, is_initial_backfill)
  values (p_profile, p_activity, p_operation, v_gen, p_backfill)
  on conflict (profile_id, activity_id, connection_generation) where status = 'queued'
  do update set operation = excluded.operation, next_attempt_at = least(public.google_sync_outbox.next_attempt_at, now()), updated_at = now();
end $$;

create or replace function public.activity_notify_snapshot(a public.activities)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', a.title, 'start_at', a.start_at, 'end_at', a.end_at, 'all_day', a.all_day,
    'location', a.location, 'timezone', (select timezone from public.editions e where e.id = a.edition_id));
$$;

create or replace function public.trg_activity_assignees_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_found boolean; v_act public.activities;
begin
  if tg_op = 'DELETE' then
    insert into public.activity_assignee_tx_marks(txid, activity_id, profile_id)
    values (txid_current(), old.activity_id, old.profile_id) on conflict do nothing;
    perform public.enqueue_google_sync(old.profile_id, old.activity_id);
    return old;
  end if;
  delete from public.activity_assignee_tx_marks
   where txid = txid_current() and activity_id = new.activity_id and profile_id = new.profile_id
   returning true into v_found;
  if not coalesce(v_found, false) then
    select * into v_act from public.activities where id = new.activity_id;
    if v_act.id is not null and v_act.status = 'aberta' and new.profile_id is distinct from auth.uid() then
      insert into public.notification_events(activity_id, kind, actor_id, target_profile_id, snapshot)
      values (new.activity_id, 'added', auth.uid(), new.profile_id, public.activity_notify_snapshot(v_act));
    end if;
  end if;
  perform public.enqueue_google_sync(new.profile_id, new.activity_id);
  return new;
end $$;

create trigger activity_assignees_notify
after insert or delete on public.activity_assignees
for each row execute function public.trg_activity_assignees_notify();

create or replace function public.trg_activities_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record; v_recipients uuid[];
begin
  if tg_op = 'INSERT' then
    perform public.enqueue_google_sync(new.created_by, new.id);
    return new;
  end if;
  if tg_op = 'DELETE' then
    select array_agg(distinct p) into v_recipients from (
      select profile_id p from public.activity_assignees where activity_id = old.id
      union select old.created_by) s where p is not null and p is distinct from auth.uid();
    if old.status <> 'cancelada' and coalesce(array_length(v_recipients,1),0) > 0 then
      insert into public.notification_events(activity_id, kind, actor_id, recipients, snapshot)
      values (old.id, 'deleted', auth.uid(), v_recipients, public.activity_notify_snapshot(old));
    end if;
    for r in select profile_id p from public.activity_assignees where activity_id = old.id
             union select old.created_by
             union select profile_id from public.google_calendar_event_map where activity_id = old.id loop
      perform public.enqueue_google_sync(r.p, old.id, 'delete');
    end loop;
    return old;
  end if;
  -- UPDATE
  if new.status = 'cancelada' and old.status <> 'cancelada' then
    insert into public.notification_events(activity_id, kind, actor_id, snapshot)
    values (new.id, 'cancelled', auth.uid(), public.activity_notify_snapshot(new));
  elsif new.status = 'aberta' and (new.title, new.start_at, new.end_at, new.all_day, new.location)
        is distinct from (old.title, old.start_at, old.end_at, old.all_day, old.location) then
    insert into public.notification_events(activity_id, kind, actor_id, snapshot)
    values (new.id, 'changed', auth.uid(), public.activity_notify_snapshot(new));
  end if;
  if (new.title, new.description, new.start_at, new.end_at, new.all_day, new.location, new.status, new.created_by)
     is distinct from (old.title, old.description, old.start_at, old.end_at, old.all_day, old.location, old.status, old.created_by) then
    for r in select profile_id p from public.activity_assignees where activity_id = new.id
             union select new.created_by union select old.created_by
             union select profile_id from public.google_calendar_event_map where activity_id = new.id loop
      perform public.enqueue_google_sync(r.p, new.id);
    end loop;
  end if;
  return new;
end $$;

create trigger activities_notify_iu after insert or update on public.activities
for each row execute function public.trg_activities_notify();
create trigger activities_notify_bd before delete on public.activities
for each row execute function public.trg_activities_notify();

-- ===== Worker RPCs (service role only) =====
create or replace function public.claim_notification_events(p_limit integer default 50)
returns setof public.notification_events language plpgsql security definer set search_path = public as $$
begin
  update public.notification_events set status = 'pending' where status = 'processing' and claimed_at < now() - interval '5 minutes';
  delete from public.activity_assignee_tx_marks where created_at < now() - interval '1 hour';
  return query
  update public.notification_events e set status = 'processing', claimed_at = now(), attempts = e.attempts + 1
  where e.id in (select id from public.notification_events where status = 'pending' order by created_at limit p_limit for update skip locked)
  returning e.*;
end $$;

create or replace function public.claim_due_reminders()
returns table(activity_id uuid, profile_id uuid, start_at timestamptz, title text, location text, all_day boolean, timezone text)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select a.id, a.start_at, a.title, a.location, a.all_day, e.timezone, a.created_by from public.activities a
    join public.editions e on e.id = a.edition_id
    where a.status = 'aberta' and a.start_at > now() and a.start_at <= now() + interval '60 minutes'
  ), rec as (
    select d.id, x.p, d.start_at from due d
    cross join lateral (select aa.profile_id p from public.activity_assignees aa where aa.activity_id = d.id union select d.created_by) x
    where x.p is not null
  ), ins as (
    insert into public.activity_reminder_deliveries(activity_id, profile_id, start_at)
    select id, p, start_at from rec on conflict do nothing returning activity_reminder_deliveries.activity_id, activity_reminder_deliveries.profile_id
  )
  select ins.activity_id, ins.profile_id, d.start_at, d.title, d.location, d.all_day, d.timezone
  from ins join due d on d.id = ins.activity_id;
end $$;

create or replace function public.claim_google_sync_batch(p_limit integer default 25)
returns setof public.google_sync_outbox language plpgsql security definer set search_path = public as $$
begin
  update public.google_sync_outbox set status = 'queued', updated_at = now()
   where status = 'in_flight' and claimed_at < now() - interval '5 minutes'
     and not exists (select 1 from public.google_sync_outbox o2 where o2.profile_id = google_sync_outbox.profile_id and o2.activity_id = google_sync_outbox.activity_id and o2.connection_generation = google_sync_outbox.connection_generation and o2.status = 'queued');
  return query
  update public.google_sync_outbox o set status = 'in_flight', claimed_at = now(), attempts = o.attempts + 1, updated_at = now()
  where o.id in (select id from public.google_sync_outbox where status = 'queued' and next_attempt_at <= now() order by next_attempt_at limit p_limit for update skip locked)
  returning o.*;
end $$;

create or replace function public.google_eligible_activity_ids(p_profile uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select a.id from public.activities a
  where a.start_at is not null and a.status <> 'cancelada'
    and (a.created_by = p_profile or exists (select 1 from public.activity_assignees aa where aa.activity_id = a.id and aa.profile_id = p_profile));
$$;

-- ===== User-facing RPCs =====
create or replace function public.get_my_google_calendar_status()
returns table(status text, google_email text, secondary_calendar_id text, error_code text, backfill_total integer, backfill_done integer, last_sync_at timestamptz, connected_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.status, c.google_email, c.secondary_calendar_id, c.error_code, c.backfill_total, c.backfill_done, c.last_sync_at, c.connected_at
  from public.google_calendar_connections c where c.profile_id = auth.uid();
$$;

create or replace function public.register_push_device(p_token text, p_platform text, p_user_agent text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if coalesce(length(p_token),0) < 20 or length(p_token) > 4096 then raise exception 'Token inválido'; end if;
  insert into public.push_devices(profile_id, fcm_token, platform, user_agent)
  values (auth.uid(), p_token, left(p_platform, 40), left(p_user_agent, 400))
  on conflict (fcm_token) do update set profile_id = auth.uid(), platform = excluded.platform, user_agent = excluded.user_agent,
    revoked_at = null, last_seen_at = now(), updated_at = now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.revoke_push_device(p_token text)
returns void language sql security definer set search_path = public as $$
  update public.push_devices set revoked_at = now(), updated_at = now() where fcm_token = p_token and profile_id = auth.uid();
$$;

revoke execute on function public.enqueue_google_sync(uuid,uuid,text,boolean) from public, anon, authenticated;
revoke execute on function public.activity_notify_snapshot(public.activities) from public, anon, authenticated;
revoke execute on function public.trg_activity_assignees_notify() from public, anon, authenticated;
revoke execute on function public.trg_activities_notify() from public, anon, authenticated;
revoke execute on function public.claim_notification_events(integer) from public, anon, authenticated;
revoke execute on function public.claim_due_reminders() from public, anon, authenticated;
revoke execute on function public.claim_google_sync_batch(integer) from public, anon, authenticated;
revoke execute on function public.google_eligible_activity_ids(uuid) from public, anon, authenticated;
grant execute on function public.enqueue_google_sync(uuid,uuid,text,boolean) to service_role;
grant execute on function public.claim_notification_events(integer) to service_role;
grant execute on function public.claim_due_reminders() to service_role;
grant execute on function public.claim_google_sync_batch(integer) to service_role;
grant execute on function public.google_eligible_activity_ids(uuid) to service_role;
revoke execute on function public.get_my_google_calendar_status() from public, anon;
revoke execute on function public.register_push_device(text,text,text) from public, anon;
revoke execute on function public.revoke_push_device(text) from public, anon;
grant execute on function public.get_my_google_calendar_status() to authenticated;
grant execute on function public.register_push_device(text,text,text) to authenticated;
grant execute on function public.revoke_push_device(text) to authenticated;
