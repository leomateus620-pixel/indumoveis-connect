// O cron materializa intenções e drena também entregas deixadas por jobs anteriores.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { activityPath, buildNotification, resolveRecipients } from "./format";
import { pushConfigured, sendToDevice } from "./fcm.server";
import { agendaJobRpc } from "./rpc.server";

type ClaimedEvent = {
  id: string;
  kind: string;
  actor_id: string | null;
  activity_id: string;
  claimed_at: string | null;
  target_profile_id: string | null;
  recipients: string[] | null;
};

async function prepareEvent(event: ClaimedEvent) {
  let profiles: string[];
  if (event.kind === "added" || event.kind === "deleted") {
    const ids = event.kind === "added" ? [event.target_profile_id] : (event.recipients ?? []);
    profiles = resolveRecipients(ids, null, event.actor_id);
  } else {
    const { data, error } = await supabaseAdmin
      .from("activities")
      .select("created_by, activity_assignees(profile_id)")
      .eq("id", event.activity_id)
      .maybeSingle();
    if (error) throw error;
    profiles = data
      ? resolveRecipients(
          data.activity_assignees.map((row) => row.profile_id),
          data.created_by,
          event.actor_id,
        )
      : [];
  }
  return agendaJobRpc("prepare_agenda_event", {
    p_event: event.id,
    p_claimed_at: event.claimed_at,
    p_profiles: profiles,
  });
}

async function deliver(job: { id: string; lease_id: string }) {
  const key = { p_id: job.id, p_lease: job.lease_id };
  const [target] = await agendaJobRpc("start_agenda_push", key);
  if (!target) return "skipped";
  const { activity_id: activityId, kind } = target;
  const n = buildNotification(kind, target.snapshot);
  const outcome = await sendToDevice(target.fcm_token, {
    ...n,
    activityId,
    kind,
    path: activityPath(activityId),
    tag: job.id,
  });
  return agendaJobRpc("finish_agenda_push", {
    ...key,
    p_status: outcome.status,
    p_receipt: outcome.status === "accepted" ? outcome.receipt : null,
    p_reason: outcome.status !== "accepted" ? outcome.reason : null,
    p_retry_seconds: outcome.status === "retry" ? (outcome.retryAfter ?? 0) : 0,
  });
}

async function drain(reminders: boolean) {
  const result = { accepted: 0, retry: 0, terminal: 0, skipped: 0, unconfirmed: 0 };
  // Limitar a concorrência e o tempo no cron. Somente o lote em voo tem uma concessão.
  const deadline = Date.now() + 18_000;
  for (let i = 0; i < 12 && Date.now() < deadline; i++) {
    const jobs = await agendaJobRpc("claim_agenda_push_batch", {
      p_reminders: reminders,
      p_limit: 8,
    });
    if (!jobs.length) break;
    const outcomes = await Promise.allSettled(jobs.map(deliver));
    for (const outcome of outcomes) {
      if (outcome.status === "rejected" || outcome.value === "stale_lease") result.unconfirmed++;
      else result[outcome.value]++;
    }
    if (jobs.length < 8) break;
  }
  return result;
}

export async function processNotificationEvents() {
  if (!pushConfigured()) return { skipped: "push_not_configured" };
  const { data: events, error } = await supabaseAdmin.rpc("claim_notification_events", {
    p_limit: 50,
  });
  if (error) throw error;
  let queued = 0,
    failed = 0;
  for (const event of events ?? []) {
    try {
      queued += await prepareEvent(event);
    } catch {
      failed++;
      // Se a conexão cair após o COMMIT, um evento já processado não volta à fila.
      const { error: releaseError } = await supabaseAdmin
        .from("notification_events")
        .update({
          status: event.attempts >= 5 ? "failed" : "pending",
          last_error: "event_preparation_failed",
        })
        .eq("id", event.id)
        .eq("status", "processing")
        .eq("claimed_at", event.claimed_at!);
      if (releaseError) throw releaseError;
    }
  }
  return { events: events?.length ?? 0, queued, failed, ...(await drain(false)) };
}

export async function processReminders() {
  if (!pushConfigured()) return { skipped: "push_not_configured" };
  const { data, error } = await supabaseAdmin.rpc("claim_due_reminders");
  if (error) throw error;
  return { reminders: data?.length ?? 0, ...(await drain(true)) };
}
