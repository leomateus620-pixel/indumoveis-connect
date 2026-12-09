// Processa a fila de avisos da Agenda e os lembretes de 1 hora. Somente servidor.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { activityPath, buildNotification, resolveRecipients, type ActivitySnapshot } from "./format";
import { pushConfigured, sendPushToProfile } from "./fcm.server";

export async function processNotificationEvents() {
  if (!pushConfigured()) return { skipped: "push_not_configured" };
  const { data: events, error } = await supabaseAdmin.rpc("claim_notification_events", { p_limit: 50 });
  if (error) throw error;
  let sent = 0;
  for (const ev of events ?? []) {
    try {
      let recipients: string[] = [];
      if (ev.kind === "added") recipients = ev.target_profile_id ? [ev.target_profile_id] : [];
      else if (ev.kind === "deleted") recipients = ev.recipients ?? [];
      else {
        const { data: act } = await supabaseAdmin.from("activities").select("created_by, activity_assignees(profile_id)").eq("id", ev.activity_id).maybeSingle();
        recipients = act ? resolveRecipients((act.activity_assignees ?? []).map((a: any) => a.profile_id), act.created_by, ev.actor_id) : [];
      }
      const n = buildNotification(ev.kind as any, ev.snapshot as unknown as ActivitySnapshot);
      for (const profileId of recipients) {
        const { data: claimed } = await supabaseAdmin.from("notification_deliveries")
          .upsert({ event_id: ev.id, profile_id: profileId, channel: "push" }, { onConflict: "event_id,profile_id,channel", ignoreDuplicates: true })
          .select("event_id");
        if (!claimed?.length) continue;
        sent += await sendPushToProfile(profileId, { ...n, path: activityPath(ev.activity_id), activityId: ev.activity_id, kind: ev.kind });
      }
      await supabaseAdmin.from("notification_events").update({ status: "processed", processed_at: new Date().toISOString() }).eq("id", ev.id);
    } catch (e) {
      const failed = ev.attempts >= 5;
      await supabaseAdmin.from("notification_events").update({ status: failed ? "failed" : "pending", last_error: String(e).slice(0, 500) }).eq("id", ev.id);
    }
  }
  return { events: events?.length ?? 0, sent };
}

export async function processReminders() {
  if (!pushConfigured()) return { skipped: "push_not_configured" };
  const { data, error } = await supabaseAdmin.rpc("claim_due_reminders");
  if (error) throw error;
  let sent = 0;
  for (const r of data ?? []) {
    const n = buildNotification("reminder", r as ActivitySnapshot);
    try {
      sent += await sendPushToProfile(r.profile_id, { ...n, path: activityPath(r.activity_id), activityId: r.activity_id, kind: "reminder" });
    } catch (e) {
      console.error("[reminder] falha", String(e));
    }
  }
  return { reminders: data?.length ?? 0, sent };
}
