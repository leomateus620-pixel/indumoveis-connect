// Envio FCM HTTP v1 com conta de serviço (FIREBASE_SERVICE_ACCOUNT_JSON). Somente servidor.
import { createSign } from "node:crypto";

const FCM_PROJECT = "indumoveis-connect";
let cached: { token: string; exp: number } | null = null;

export function pushConfigured() {
  return !!process.env["FIREBASE_SERVICE_ACCOUNT_JSON"] && !!process.env["SITE_URL"];
}

const b64u = (v: string | Buffer) => Buffer.from(v).toString("base64url");

async function accessToken(): Promise<string> {
  if (cached && cached.exp - 60_000 > Date.now()) return cached.token;
  const sa = JSON.parse(process.env["FIREBASE_SERVICE_ACCOUNT_JSON"] ?? "{}") as {
    client_email?: string;
    private_key?: string;
  };
  if (!sa.client_email || !sa.private_key)
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON inválido");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64u(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${sig}`,
    }),
  });
  if (!res.ok) throw new Error(`Token FCM falhou [${res.status}]`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  if (!j.access_token) throw new Error("FCM sem autenticação");
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

export type PushOutcome =
  | { status: "accepted"; receipt: string }
  | { status: "retry"; reason: string; retryAfter?: number }
  | { status: "terminal" | "stale_token"; reason: string };

export async function classifyResponse(response: Response): Promise<PushOutcome> {
  const body = (await response.json().catch(() => null)) as {
    name?: unknown;
    error?: { details?: { errorCode?: string }[] };
  } | null;
  if (response.ok) {
    if (typeof body?.name === "string" && body.name.length > 0)
      return { status: "accepted", receipt: body.name };
    return { status: "retry", reason: "no_receipt" };
  }
  const status = response.status;
  const reason = `FCM_${status}`;
  if (
    status === 404 &&
    Array.isArray(body?.error?.details) &&
    body.error.details.some((item) => item.errorCode === "UNREGISTERED")
  )
    return { status: "stale_token", reason: "UNREGISTERED" };
  if (status === 429 || status === 408 || status >= 500) {
    const header = response.headers.get("retry-after");
    const seconds =
      header && /^\d+$/.test(header)
        ? Number(header)
        : header
          ? Math.ceil((Date.parse(header) - Date.now()) / 1000)
          : 0;
    return {
      status: "retry",
      reason,
      retryAfter: Number.isFinite(seconds) ? Math.min(86400, Math.max(0, seconds)) : 0,
    };
  }
  return { status: "terminal", reason };
}

let acquiring: Promise<string> | undefined;
function tokenForBatch() {
  acquiring ??= accessToken().finally(() => {
    acquiring = undefined;
  });
  return acquiring;
}

// A tag reduz duplicação visual se o provedor aceitar e o processo cair
// antes do COMMIT. O protocolo FCM não oferece uma transação com o banco.
export async function sendToDevice(
  deviceToken: string,
  msg: { title: string; body: string; path: string; activityId: string; kind: string; tag: string },
): Promise<PushOutcome> {
  try {
    const token = await tokenForBatch();
    const site = (process.env["SITE_URL"] ?? "").replace(/\/$/, "");
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${FCM_PROJECT}/messages:send`, {
      method: "POST",
      signal: AbortSignal.timeout(12_000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: deviceToken,
          notification: { title: msg.title, body: msg.body },
          webpush: {
            fcm_options: { link: `${site}${msg.path}` },
            notification: { icon: "/icon-192.png", badge: "/favicon.png", tag: msg.tag },
          },
          data: { path: msg.path, activityId: msg.activityId, kind: msg.kind },
        },
      }),
    });
    if (res.status === 401) cached = null;
    return await classifyResponse(res);
  } catch {
    // Erros de rede, autenticação temporária ou timeout. Não registrar credenciais.
    return { status: "retry", reason: "transport" };
  }
}
