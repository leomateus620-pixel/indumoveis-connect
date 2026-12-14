// Google Agenda por usuário: OAuth direto, tokens criptografados, agenda secundária e worker da fila.
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decrypt, encrypt, sha256 } from "./crypto.server";
import { agendaJobRpc } from "@/lib/notifications/rpc.server";
import { buildGoogleEvent } from "@/lib/notifications/format";

export const CALENDAR_NAME = "INDUMÓVEIS — Agenda";
const SCOPES = [
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.events",
];
const API = "https://www.googleapis.com/calendar/v3";

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} não configurado`);
  return v;
}
export const siteUrl = () => env("SITE_URL").replace(/\/$/, "");

export function googleConfigured() {
  return [
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "GOOGLE_OAUTH_REDIRECT_URI",
    "GOOGLE_TOKEN_ENCRYPTION_KEY",
    "SITE_URL",
  ].every((k) => !!process.env[k]);
}

class GoogleError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`Google [${status}] ${body.slice(0, 300)}`);
  }
}

async function g(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new GoogleError(res.status, await res.text());
  return res.status === 204 ? null : res.json();
}

export async function startAuthorization(profileId: string) {
  if (!googleConfigured())
    throw new Error("A integração com o Google Agenda ainda não foi configurada.");
  const state = randomBytes(32).toString("base64url");
  await supabaseAdmin.from("google_calendar_oauth_attempts").insert({
    profile_id: profileId,
    state_hash: sha256(state),
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  });
  await supabaseAdmin
    .from("google_calendar_connections")
    .upsert({ profile_id: profileId }, { onConflict: "profile_id", ignoreDuplicates: true });
  const p = new URLSearchParams({
    client_id: env("GOOGLE_OAUTH_CLIENT_ID"),
    redirect_uri: env("GOOGLE_OAUTH_REDIRECT_URI"),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
    enable_granular_consent: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function revoke(token: string) {
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

/** Trata o retorno do Google. Devolve o código de resultado para a página /google-calendar/callback. */
export async function handleCallback(
  params: URLSearchParams,
): Promise<{ status: "ok" | "error"; code: string }> {
  const state = params.get("state");
  if (!state) return { status: "error", code: "invalid_state" };
  const { data: attempt } = await supabaseAdmin
    .from("google_calendar_oauth_attempts")
    .update({ used_at: new Date().toISOString() })
    .eq("state_hash", sha256(state))
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("profile_id")
    .maybeSingle();
  if (!attempt) return { status: "error", code: "invalid_state" };
  const profileId = attempt.profile_id;
  if (params.get("error"))
    return {
      status: "error",
      code: params.get("error") === "access_denied" ? "access_denied" : "oauth_error",
    };
  const code = params.get("code");
  if (!code) return { status: "error", code: "missing_code" };

  const tr = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env("GOOGLE_OAUTH_CLIENT_ID"),
      client_secret: env("GOOGLE_OAUTH_CLIENT_SECRET"),
      redirect_uri: env("GOOGLE_OAUTH_REDIRECT_URI"),
      grant_type: "authorization_code",
    }),
  });
  if (!tr.ok) {
    console.error("[google] troca de código falhou", tr.status, (await tr.text()).slice(0, 300));
    return { status: "error", code: "token_exchange_failed" };
  }
  const tok = (await tr.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };
  const granted = (tok.scope ?? "").split(" ");
  if (!granted.includes(SCOPES[3]) || !granted.includes(SCOPES[4])) {
    await revoke(tok.refresh_token ?? tok.access_token);
    return { status: "error", code: "missing_calendar_scope" };
  }
  const { data: existing } = await supabaseAdmin
    .from("google_calendar_connections")
    .select("*")
    .eq("profile_id", profileId)
    .maybeSingle();
  let refresh = tok.refresh_token;
  if (!refresh && existing?.refresh_token_ciphertext)
    refresh = decrypt(
      existing.refresh_token_ciphertext,
      existing.refresh_token_iv!,
      existing.refresh_token_tag!,
    );
  if (!refresh) return { status: "error", code: "missing_refresh_token" };

  await supabaseAdmin
    .from("google_calendar_connections")
    .update({
      status: "preparing_calendar",
      error_code: null,
      updated_at: new Date().toISOString(),
    })
    .eq("profile_id", profileId);
  try {
    const me = (await g(tok.access_token, "https://www.googleapis.com/oauth2/v3/userinfo")) as {
      sub: string;
      email?: string;
    };
    const list = (await g(
      tok.access_token,
      "/users/me/calendarList?minAccessRole=owner&maxResults=250",
    )) as { items?: { id: string; summary?: string }[] };
    let calendarId =
      existing?.secondary_calendar_id &&
      list.items?.some((c) => c.id === existing.secondary_calendar_id)
        ? existing.secondary_calendar_id
        : null;
    calendarId ??= list.items?.find((c) => c.summary === CALENDAR_NAME)?.id ?? null;
    if (!calendarId) {
      const created = (await g(tok.access_token, "/calendars", {
        method: "POST",
        body: JSON.stringify({ summary: CALENDAR_NAME, timeZone: "America/Sao_Paulo" }),
      })) as { id: string };
      calendarId = created.id;
    }
    const a = encrypt(tok.access_token);
    const r = encrypt(refresh);
    const generation = (existing?.connection_generation ?? 0) + 1;
    await supabaseAdmin
      .from("google_sync_outbox")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("profile_id", profileId)
      .in("status", ["queued", "in_flight", "failed", "reconnect_required"]);
    const { data: ids } = await supabaseAdmin.rpc("google_eligible_activity_ids", {
      p_profile: profileId,
    });
    const total = ids?.length ?? 0;
    const now = new Date().toISOString();
    await supabaseAdmin
      .from("google_calendar_connections")
      .update({
        google_email: me.email ?? null,
        google_subject: me.sub,
        secondary_calendar_id: calendarId,
        scopes_granted: granted,
        status: total ? "synchronizing" : "connected",
        error_code: null,
        connection_generation: generation,
        access_token_ciphertext: a.ciphertext,
        access_token_iv: a.iv,
        access_token_tag: a.tag,
        refresh_token_ciphertext: r.ciphertext,
        refresh_token_iv: r.iv,
        refresh_token_tag: r.tag,
        token_expires_at: new Date(Date.now() + tok.expires_in * 1000).toISOString(),
        backfill_total: total,
        backfill_done: 0,
        connected_at: existing?.connected_at ?? now,
        verified_at: now,
        updated_at: now,
      })
      .eq("profile_id", profileId);
    if (total)
      await supabaseAdmin.from("google_sync_outbox").insert(
        (ids as string[]).map((id) => ({
          profile_id: profileId,
          activity_id: id,
          operation: "upsert",
          connection_generation: generation,
          is_initial_backfill: true,
        })),
      );
    return { status: "ok", code: "connected" };
  } catch (e) {
    console.error("[google] preparação falhou", String(e));
    await supabaseAdmin
      .from("google_calendar_connections")
      .update({ status: "error", error_code: "calendar_setup_failed" })
      .eq("profile_id", profileId);
    return { status: "error", code: "calendar_setup_failed" };
  }
}

type Conn = NonNullable<Awaited<ReturnType<typeof loadConn>>>;
async function loadConn(profileId: string) {
  const { data } = await supabaseAdmin
    .from("google_calendar_connections")
    .select("*")
    .eq("profile_id", profileId)
    .maybeSingle();
  return data;
}

async function validAccessToken(c: Conn): Promise<string> {
  if (
    c.access_token_ciphertext &&
    c.token_expires_at &&
    new Date(c.token_expires_at).getTime() - Date.now() > 5 * 60_000
  )
    return decrypt(c.access_token_ciphertext, c.access_token_iv!, c.access_token_tag!);
  if (!c.refresh_token_ciphertext) throw new GoogleError(401, "no_refresh_token");
  const refresh = decrypt(c.refresh_token_ciphertext, c.refresh_token_iv!, c.refresh_token_tag!);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env("GOOGLE_OAUTH_CLIENT_ID"),
      client_secret: env("GOOGLE_OAUTH_CLIENT_SECRET"),
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new GoogleError(res.status === 400 ? 401 : res.status, await res.text());
  const j = (await res.json()) as { access_token: string; expires_in: number };
  const a = encrypt(j.access_token);
  await supabaseAdmin
    .from("google_calendar_connections")
    .update({
      access_token_ciphertext: a.ciphertext,
      access_token_iv: a.iv,
      access_token_tag: a.tag,
      token_expires_at: new Date(Date.now() + j.expires_in * 1000).toISOString(),
    })
    .eq("profile_id", c.profile_id);
  return j.access_token;
}

async function syncItem(item: {
  id: string;
  profile_id: string;
  activity_id: string;
  connection_generation: number;
}) {
  const c = await loadConn(item.profile_id);
  if (
    !c ||
    c.connection_generation !== item.connection_generation ||
    !["synchronizing", "connected"].includes(c.status) ||
    !c.secondary_calendar_id
  )
    return "cancelled" as const;
  const token = await validAccessToken(c);
  const cal = encodeURIComponent(c.secondary_calendar_id);
  const { data: act, error: readError } = await supabaseAdmin
    .from("activities")
    .select(
      "id, title, description, start_at, end_at, all_day, location, status, created_by, editions(timezone), activity_assignees(profile_id)",
    )
    .eq("id", item.activity_id)
    .maybeSingle();
  if (readError) throw readError;
  const eligible =
    !!act &&
    !!act.start_at &&
    act.status !== "cancelada" &&
    (act.created_by === item.profile_id ||
      (act.activity_assignees ?? []).some((x) => x.profile_id === item.profile_id)) &&
    (await agendaJobRpc("can_receive_activity", {
      p_profile: item.profile_id,
      p_activity: item.activity_id,
    }));
  const { data: map } = await supabaseAdmin
    .from("google_calendar_event_map")
    .select("*")
    .eq("profile_id", item.profile_id)
    .eq("activity_id", item.activity_id)
    .maybeSingle();
  const mapped =
    map && !map.deleted_at && map.google_calendar_id === c.secondary_calendar_id ? map : null;

  if (!eligible) {
    if (mapped) {
      try {
        await g(token, `/calendars/${cal}/events/${encodeURIComponent(mapped.google_event_id)}`, {
          method: "DELETE",
        });
      } catch (e) {
        if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e;
      }
      await supabaseAdmin
        .from("google_calendar_event_map")
        .update({ deleted_at: new Date().toISOString() })
        .eq("profile_id", item.profile_id)
        .eq("activity_id", item.activity_id);
    }
    return "completed" as const;
  }
  const body = buildGoogleEvent(
    { ...act, start_at: act.start_at!, timezone: act.editions?.timezone },
    siteUrl(),
  );
  const hash = (await import("./crypto.server")).sha256(JSON.stringify(body));
  if (mapped && mapped.content_hash === hash) return "completed" as const;
  let eventId = mapped?.google_event_id ?? null;
  if (!eventId) {
    const found = (await g(
      token,
      `/calendars/${cal}/events?privateExtendedProperty=${encodeURIComponent(`indumoveis_activity_id=${item.activity_id}`)}&showDeleted=false`,
    )) as { items?: { id: string }[] };
    eventId = found.items?.[0]?.id ?? null;
  }
  let saved: { id: string } | null = null;
  if (eventId) {
    try {
      saved = (await g(token, `/calendars/${cal}/events/${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      })) as { id: string };
    } catch (e) {
      if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e;
    }
  }
  saved ??= (await g(token, `/calendars/${cal}/events`, {
    method: "POST",
    body: JSON.stringify(body),
  })) as { id: string };
  await supabaseAdmin.from("google_calendar_event_map").upsert(
    {
      profile_id: item.profile_id,
      activity_id: item.activity_id,
      google_calendar_id: c.secondary_calendar_id,
      google_event_id: saved.id,
      content_hash: hash,
      last_synced_at: new Date().toISOString(),
      deleted_at: null,
    },
    { onConflict: "profile_id,activity_id" },
  );
  return "completed" as const;
}

export async function runGoogleSyncWorker() {
  if (!googleConfigured()) return { skipped: "google_not_configured" };
  const { data: items, error } = await supabaseAdmin.rpc("claim_google_sync_batch", {
    p_limit: 25,
  });
  if (error) throw error;
  const touched = new Set<string>();
  let done = 0;
  for (const item of items ?? []) {
    touched.add(item.profile_id);
    const now = new Date().toISOString();
    try {
      const result = await syncItem(item);
      await supabaseAdmin
        .from("google_sync_outbox")
        .update({ status: result, last_error: null, updated_at: now })
        .eq("id", item.id);
      if (result === "completed") done++;
    } catch (e) {
      const ge = e instanceof GoogleError ? e : null;
      const rateLimited =
        ge && (ge.status === 429 || (ge.status === 403 && /rateLimit|quota/i.test(ge.body)));
      const authFail =
        ge &&
        !rateLimited &&
        (ge.status === 401 || ge.status === 403 || /invalid_grant/.test(ge.body));
      if (authFail) {
        await supabaseAdmin
          .from("google_calendar_connections")
          .update({
            status: "reconnect_required",
            error_code: "reconnect_required",
            updated_at: now,
          })
          .eq("profile_id", item.profile_id);
        await supabaseAdmin
          .from("google_sync_outbox")
          .update({
            status: "reconnect_required",
            last_error: ge ? `google_${ge.status}` : "google_sync_failed",
            updated_at: now,
          })
          .eq("id", item.id);
      } else {
        const dead = item.attempts >= 6;
        const delay = Math.min(60, 2 ** item.attempts) * 60_000;
        await supabaseAdmin
          .from("google_sync_outbox")
          .update({
            status: dead ? "dead_letter" : "queued",
            last_error: ge ? `google_${ge.status}` : "google_sync_failed",
            next_attempt_at: new Date(Date.now() + delay).toISOString(),
            updated_at: now,
          })
          .eq("id", item.id);
      }
    }
  }
  for (const profileId of touched) {
    const c = await loadConn(profileId);
    if (!c) continue;
    const { count } = await supabaseAdmin
      .from("google_sync_outbox")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .eq("connection_generation", c.connection_generation)
      .eq("is_initial_backfill", true)
      .in("status", ["queued", "in_flight"]);
    const patch: { last_sync_at: string; backfill_done: number; status?: string } = {
      last_sync_at: new Date().toISOString(),
      backfill_done: Math.max(0, c.backfill_total - (count ?? 0)),
    };
    if (c.status === "synchronizing" && !count) patch.status = "connected";
    await supabaseAdmin
      .from("google_calendar_connections")
      .update(patch)
      .eq("profile_id", profileId);
  }
  return { items: items?.length ?? 0, done };
}

export async function disconnect(profileId: string) {
  const c = await loadConn(profileId);
  if (!c) return;
  await supabaseAdmin
    .from("google_calendar_connections")
    .update({ status: "disconnecting" })
    .eq("profile_id", profileId);
  try {
    if (c.refresh_token_ciphertext)
      await revoke(decrypt(c.refresh_token_ciphertext, c.refresh_token_iv!, c.refresh_token_tag!));
    else if (c.access_token_ciphertext)
      await revoke(decrypt(c.access_token_ciphertext, c.access_token_iv!, c.access_token_tag!));
  } catch (e) {
    console.error("[google] revogação falhou", String(e));
  }
  await supabaseAdmin
    .from("google_sync_outbox")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .in("status", ["queued", "in_flight", "failed", "reconnect_required"]);
  await supabaseAdmin.from("google_calendar_event_map").delete().eq("profile_id", profileId);
  await supabaseAdmin.from("google_calendar_connections").delete().eq("profile_id", profileId);
}
