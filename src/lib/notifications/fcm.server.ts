// Envio FCM HTTP v1 com conta de serviço (FIREBASE_SERVICE_ACCOUNT_JSON). Somente servidor.
import { createSign } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const FCM_PROJECT = "indumoveis-connect";
let cached: { token: string; exp: number } | null = null;

export function pushConfigured() {
  return !!process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
}

const b64u = (v: string | Buffer) => Buffer.from(v).toString("base64url");

async function accessToken(): Promise<string> {
  if (cached && cached.exp - 60_000 > Date.now()) return cached.token;
  const sa = JSON.parse(process.env["FIREBASE_SERVICE_ACCOUNT_JSON"] ?? "{}") as { client_email?: string; private_key?: string };
  if (!sa.client_email || !sa.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON inválido");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64u(
    JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }),
  )}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }),
  });
  if (!res.ok) throw new Error(`Token FCM falhou [${res.status}]`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

export async function sendPushToProfile(
  profileId: string,
  msg: { title: string; body: string; path: string; activityId: string; kind: string },
) {
  const { data: devices } = await supabaseAdmin
    .from("push_devices").select("id, fcm_token").eq("profile_id", profileId).is("revoked_at", null);
  if (!devices?.length) return 0;
  const token = await accessToken();
  const site = (process.env["SITE_URL"] ?? "").replace(/\/$/, "");
  let sent = 0;
  for (const d of devices) {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${FCM_PROJECT}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: d.fcm_token,
          notification: { title: msg.title, body: msg.body },
          webpush: { fcm_options: { link: `${site}${msg.path}` }, notification: { icon: "/icon-192.png", badge: "/favicon.png" } },
          data: { path: msg.path, activityId: msg.activityId, kind: msg.kind },
        },
      }),
    });
    let status: "sent" | "failed" | "stale_token" = "sent";
    let error: string | null = null;
    if (!res.ok) {
      const text = await res.text();
      error = `[${res.status}] ${text.slice(0, 500)}`;
      status = res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(text) ? "stale_token" : "failed";
      if (status === "stale_token")
        await supabaseAdmin.from("push_devices").update({ revoked_at: new Date().toISOString() }).eq("id", d.id);
    } else sent++;
    await supabaseAdmin.from("push_send_log").insert({
      profile_id: profileId, activity_id: msg.activityId, device_id: d.id, kind: msg.kind, title: msg.title, status, error_message: error,
    });
  }
  return sent;
}
