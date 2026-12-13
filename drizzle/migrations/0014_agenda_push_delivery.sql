-- Uma reserva por destinatário/canal passa a produzir, na mesma transação,
-- trabalho durável por dispositivo. As reservas legadas não são reenviadas.
create table public.agenda_push_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.notification_events(id) on delete cascade,
  activity_id uuid not null,
  profile_id uuid not null,
  channel text not null default 'push' check(channel='push'),
  device_id uuid,
  start_at timestamptz,
  kind text not null check(kind in ('added','changed','deleted','cancelled','reminder')),
  status text not null default 'pending' check(status in ('pending','processing','retry','accepted','terminal','skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_id uuid,
  lease_until timestamptz,
  attempted_at timestamptz,
  accepted_at timestamptz,
  provider_receipt text,
  reason text,
  created_at timestamptz not null default now(),
  check ((kind='reminder' and event_id is null and start_at is not null)
      or (kind<>'reminder' and event_id is not null and start_at is null)),
  check ((status='processing') = (lease_id is not null and lease_until is not null)),
  check ((status='accepted') = (accepted_at is not null and provider_receipt is not null))
);
alter table public.agenda_push_deliveries enable row level security;
revoke all on public.agenda_push_deliveries from public,anon,authenticated;
grant select on public.agenda_push_deliveries to service_role;
create unique index agenda_push_event_uidx on public.agenda_push_deliveries
  (event_id,profile_id,channel,device_id) nulls not distinct where event_id is not null;
create unique index agenda_push_reminder_uidx on public.agenda_push_deliveries
  (activity_id,profile_id,start_at,channel,device_id) nulls not distinct where event_id is null;
create index agenda_push_due_idx on public.agenda_push_deliveries
  (next_attempt_at,created_at) where status in ('pending','processing','retry');
create index agenda_added_recipient_idx on public.notification_events
  (activity_id,target_profile_id,created_at) where kind='added';
--> statement-breakpoint
-- Equivalente a can_read('agenda') para o destinatário. A sessão do cron
-- usa o papel de serviço, portanto não pode avaliar auth.uid() em seu lugar.
create or replace function public.can_receive_activity(p_profile uuid,p_activity uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
  select public.has_role(p_profile,'admin') or (
    exists(select 1 from public.user_roles ur join public.role_permissions rp on rp.role=ur.role
           where ur.user_id=p_profile and rp.module='agenda' and (rp.can_read or rp.can_write))
    and not guided_sales_security.entity_is_private('activity',p_activity)
  )
$$;
revoke execute on function public.can_receive_activity(uuid,uuid) from public,anon,authenticated;
grant execute on function public.can_receive_activity(uuid,uuid) to service_role;
--> statement-breakpoint
create or replace function public.google_eligible_activity_ids(p_profile uuid)
returns setof uuid language sql stable security definer set search_path=pg_catalog,public as $$
  select a.id from public.activities a where a.start_at is not null and a.status<>'cancelada'
    and (a.created_by=p_profile or exists(select from public.activity_assignees aa
      where aa.activity_id=a.id and aa.profile_id=p_profile))
    and public.can_receive_activity(p_profile,a.id)
$$;
--> statement-breakpoint
-- Para a exclusão, a classificação da origem deixa de estar disponível
-- depois do COMMIT. A fila só armazena o indicador, sem ID do vínculo.
create or replace function public.activity_notify_snapshot(a public.activities)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select jsonb_build_object('title',a.title,'start_at',a.start_at,'end_at',a.end_at,'all_day',a.all_day,
    'location',a.location,'timezone',(select timezone from public.editions e where e.id=a.edition_id),
    'private',guided_sales_security.entity_is_private(a.related_type,a.related_id))
$$;
--> statement-breakpoint
create or replace function public.enqueue_agenda_devices()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_event uuid; v_activity uuid; v_start timestamptz; v_kind text;
begin
  if tg_table_name='notification_deliveries' then
    if new.channel<>'push' then return new; end if;
    v_event:=new.event_id;
    select e.activity_id,e.kind into strict v_activity,v_kind
      from public.notification_events e where e.id=v_event;
  else
    v_activity:=new.activity_id;
    v_start:=new.start_at;
    v_kind:='reminder';
  end if;
  insert into public.agenda_push_deliveries(event_id,activity_id,profile_id,device_id,start_at,kind,status,reason)
    select v_event,v_activity,new.profile_id,d.id,v_start,v_kind,
      case when d.id is null then 'skipped' else 'pending' end,
      case when d.id is null then 'no_device' end
    from (values(1)) seed(n)
    left join public.push_devices d on d.profile_id=new.profile_id and d.revoked_at is null
  on conflict do nothing;
  return new;
end $$;
revoke execute on function public.enqueue_agenda_devices() from public,anon,authenticated;
create trigger agenda_event_devices after insert on public.notification_deliveries
  for each row execute function public.enqueue_agenda_devices();
create trigger agenda_reminder_devices after insert on public.activity_reminder_deliveries
  for each row execute function public.enqueue_agenda_devices();
--> statement-breakpoint
-- O evento é processado quando a fila por dispositivo é materializada.
-- O estado accepted pertence somente à entrega, depois da resposta do FCM.
create or replace function public.prepare_agenda_event(p_event uuid,p_claimed_at timestamptz,p_profiles uuid[])
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare ev public.notification_events; affected integer;
begin
  select * into ev from public.notification_events where id=p_event and status='processing'
    and claimed_at=p_claimed_at for update;
  if not found then return 0; end if;
  insert into public.notification_deliveries(event_id,profile_id,channel)
    select distinct ev.id,recipient,'push' from unnest(p_profiles) recipient
    where recipient is not null and recipient is distinct from ev.actor_id
    on conflict do nothing;
  get diagnostics affected=row_count;
  update public.notification_events set status='processed',processed_at=now(),last_error=null where id=ev.id;
  return affected;
end $$;
revoke execute on function public.prepare_agenda_event(uuid,timestamptz,uuid[]) from public,anon,authenticated;
grant execute on function public.prepare_agenda_event(uuid,timestamptz,uuid[]) to service_role;
--> statement-breakpoint
create or replace function public.claim_agenda_push_batch(p_reminders boolean,p_limit integer default 8)
returns table(id uuid,lease_id uuid)
language sql security definer set search_path=pg_catalog,public as $$
  with batch as (
    select d.id from public.agenda_push_deliveries d
      where (d.kind='reminder')=p_reminders
        and ((d.status in ('pending','retry') and d.next_attempt_at<=now())
          or (d.status='processing' and d.lease_until<=now()))
      order by d.next_attempt_at,d.created_at,d.id
      limit least(greatest(p_limit,1),50) for update skip locked
  )
  update public.agenda_push_deliveries d set status='processing',lease_id=gen_random_uuid(),
      lease_until=now()+interval '2 minutes',attempted_at=null
    from batch where batch.id=d.id returning d.id,d.lease_id
$$;
revoke execute on function public.claim_agenda_push_batch(boolean,integer) from public,anon,authenticated;
grant execute on function public.claim_agenda_push_batch(boolean,integer) to service_role;
--> statement-breakpoint
-- Revalidação imediatamente antes do envio. O token não é copiado para a
-- fila e nunca é devolvido se o dispositivo foi revogado ou mudou de dono.
create or replace function public.start_agenda_push(p_id uuid,p_lease uuid)
returns table(activity_id uuid, kind text, snapshot jsonb, fcm_token text)
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  d public.agenda_push_deliveries;
  ev public.notification_events;
  a public.activities;
  registered text;
  assigned boolean;
  reason_code text;
begin
  select * into d from public.agenda_push_deliveries q where q.id=p_id and q.lease_id=p_lease
    and q.status='processing' and q.lease_until>now() and q.attempted_at is null for update;
  if not found then return; end if;
  select device.fcm_token into registered from public.push_devices device
    where device.id=d.device_id and device.profile_id=d.profile_id and device.revoked_at is null;
  if d.event_id is not null then select * into strict ev from public.notification_events e where e.id=d.event_id; end if;
  select * into a from public.activities x where x.id=d.activity_id;
  assigned:=exists(select 1 from public.activity_assignees aa
    where aa.activity_id=d.activity_id and aa.profile_id=d.profile_id);
  if registered is null then reason_code:='device_revoked';
  elsif not public.can_receive_activity(d.profile_id,d.activity_id) then reason_code:='no_access';
  elsif ev.actor_id=d.profile_id then reason_code:='actor';
  elsif d.kind='deleted' then
    if a.id is not null or not coalesce(d.profile_id=any(ev.recipients),false) then reason_code:='not_recipient';
    elsif coalesce((ev.snapshot->>'private')::boolean,true) and not public.has_role(d.profile_id,'admin') then reason_code:='no_access';
    end if;
  elsif a.id is null then reason_code:='activity_missing';
  elsif d.kind='added' and (not assigned or ev.target_profile_id is distinct from d.profile_id)
    then reason_code:='not_assigned';
  elsif d.kind='added' and exists (
    select 1 from public.notification_events later where later.activity_id=d.activity_id
    and later.kind='added' and later.target_profile_id=d.profile_id and later.created_at>ev.created_at
  ) then reason_code:='superseded';
  elsif not assigned and a.created_by is distinct from d.profile_id then reason_code:='not_recipient';
  elsif a.status::text is distinct from (case when d.kind='cancelled' then 'cancelada' else 'aberta' end)
    then reason_code:='status_changed';
  elsif d.kind='reminder' and (a.start_at is distinct from d.start_at or d.start_at<=now() or d.start_at>now()+interval '60 minutes')
    then reason_code:='outside_window';
  end if;
  if reason_code is not null then
    update public.agenda_push_deliveries set status='skipped',reason=reason_code,lease_id=null,lease_until=null where id=d.id;
    return;
  end if;
  update public.agenda_push_deliveries set attempted_at=now(),attempts=attempts+1,lease_until=now()+interval '2 minutes'
    where id=d.id;
  return query select d.activity_id,d.kind,
    case when d.kind='deleted' then ev.snapshot else public.activity_notify_snapshot(a) end,registered;
end $$;
revoke execute on function public.start_agenda_push(uuid,uuid) from public,anon,authenticated;
grant execute on function public.start_agenda_push(uuid,uuid) to service_role;
--> statement-breakpoint
-- A confirmação com a mesma concessão é atômica. Um worker atrasado não
-- pode desfazer o aceite de outro. Nada no log contém corpo, título ou token.
create or replace function public.finish_agenda_push(
  p_id uuid,p_lease uuid,p_status text,p_receipt text,p_reason text,p_retry_seconds integer
) returns text language plpgsql security definer set search_path=pg_catalog,public as $$
declare d public.agenda_push_deliveries; outcome text; delay_seconds integer;
begin
  select * into d from public.agenda_push_deliveries q where q.id=p_id and q.lease_id=p_lease
    and q.status='processing' and q.attempted_at is not null for update;
  if not found then return 'stale_lease'; end if;
  if p_status not in ('accepted','terminal','retry','stale_token') or p_status is null then raise exception 'Resultado de envio inválido'; end if;
  if p_status='accepted' and nullif(trim(p_receipt),'') is null then raise exception 'Falta a confirmação do provedor'; end if;
  outcome:=case when p_status='stale_token' or (p_status='retry' and d.attempts>=6) then 'terminal' else p_status end;
  delay_seconds:=greatest(coalesce(p_retry_seconds,0),60*(2^least(5,d.attempts-1))::int) + floor(random()*10)::int;
  if p_status='stale_token' then
    update public.push_devices set revoked_at=now(),updated_at=now()
      where id=d.device_id and profile_id=d.profile_id and revoked_at is null and last_seen_at<=d.attempted_at;
  end if;
  update public.agenda_push_deliveries set
    status=outcome,reason=case when outcome<>'accepted' then left(p_reason,64) end,
    lease_id=null,lease_until=null,
    next_attempt_at=case when outcome='retry' then now()+make_interval(secs=>delay_seconds) else next_attempt_at end,
    accepted_at=case when outcome='accepted' then now() end,
    provider_receipt=case when outcome='accepted' then left(p_receipt,300) end
    where id=d.id;
  insert into public.push_send_log(profile_id,activity_id,device_id,kind,status,error_message)
    values(d.profile_id,d.activity_id,d.device_id,d.kind,
      case p_status when 'accepted' then 'sent' when 'stale_token' then 'stale_token' else 'failed' end,
      case when outcome<>'accepted' then left(p_reason,64) end);
  return outcome;
end $$;
revoke execute on function public.finish_agenda_push(uuid,uuid,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.finish_agenda_push(uuid,uuid,text,text,text,integer) to service_role;
--> statement-breakpoint
-- Consultar somente o token apresentado pelo próprio dispositivo, por POST.
-- Não expor tokens de outros aparelhos ou colocar o token na URL.
create or replace function public.get_my_agenda_push_active(p_token text)
returns boolean language sql stable security invoker set search_path=pg_catalog,public as $$
  select exists(select 1 from public.push_devices
    where profile_id=auth.uid() and fcm_token=p_token and revoked_at is null)
$$;
revoke execute on function public.get_my_agenda_push_active(text) from public,anon;
grant execute on function public.get_my_agenda_push_active(text) to authenticated;
