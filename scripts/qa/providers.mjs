// Executar com Node 24 --experimental-transform-types. Toda saída para
// provedores externos é interceptada. Nenhum segredo real é necessário.
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { db, sign, checkRest, assertSandbox, A, B } from "./isolated.mjs";

export async function providers() {
  await assertSandbox();
  const rest = await checkRest();
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const cronSecret = randomUUID();
  Object.assign(process.env, {
    LOVABLE_CRON_SECRET: cronSecret,
    LOVABLE_CRON_SECRET_PREVIOUS: "",
    SITE_URL: "https://teste.invalid",
    SUPABASE_URL: rest,
    SUPABASE_SERVICE_ROLE_KEY: sign(A, "service_role"),
    GOOGLE_TOKEN_ENCRYPTION_KEY: randomUUID(),
    GOOGLE_OAUTH_CLIENT_ID: "fake",
    GOOGLE_OAUTH_CLIENT_SECRET: "fake",
    GOOGLE_OAUTH_REDIRECT_URI: "https://teste.invalid/mock",
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: "dispositivo@example.invalid",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    }),
  });
  const send = globalThis.fetch;
  const fcm = [],
    google = [];
  const failures = new Map();
  globalThis.fetch = async (input, init) => {
    const target = new URL(input.url ?? input);
    if (target.origin === rest) {
      assert(target.pathname.startsWith("/rest/v1/"));
      const path = target.pathname.slice(8) + target.search;
      const res = await send(rest + path, { ...init, redirect: "error" });
      if (!res.ok) console.error(target.pathname, res.status, (await res.clone().json()).code);
      return res;
    }
    if (target.hostname === "oauth2.googleapis.com")
      return Response.json({ access_token: "teste", expires_in: 3600 });
    if (target.hostname === "fcm.googleapis.com") {
      const { message } = JSON.parse(init.body);
      assert.equal(message.webpush.fcm_options.link, "https://teste.invalid" + message.data.path);
      assert.equal(message.data.path, "/agenda?activity=" + message.data.activityId);
      const error = failures.get(message.token);
      if (error) failures.delete(message.token);
      const status = error || 200;
      fcm.push({
        device: message.token,
        kind: message.data.kind,
        tag: message.webpush.notification.tag,
        path: message.data.path,
        status,
      });
      if (status === 404)
        return Response.json({ error: { details: [{ errorCode: "UNREGISTERED" }] } }, { status });
      if (error) return Response.json({ error: { message: "falha simulada" } }, { status });
      return Response.json({ name: "projects/test/messages/" + fcm.length });
    }
    if (target.hostname === "www.googleapis.com" && target.pathname.startsWith("/calendar/v3/")) {
      const method = init.method ?? "GET";
      google.push({
        method,
        event: init.body && JSON.parse(init.body).extendedProperties.private.indumoveis_activity_id,
      });
      if (method === "GET") return Response.json({ items: [] });
      return method === "DELETE"
        ? new Response(null, { status: 204 })
        : Response.json({ id: "fake-" + google.length });
    }
    throw new Error("Saída externa bloqueada");
  };
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/"))
        return next(
          new URL("../../src/" + specifier.slice(2) + ".ts", import.meta.url).href,
          context,
        );
      if (
        context.parentURL?.includes("/src/") &&
        specifier.startsWith(".") &&
        !specifier.endsWith(".ts")
      )
        return next(specifier + ".ts", context);
      return next(specifier, context);
    },
  });
  const { encrypt } = await import("../../src/lib/google-calendar/crypto.server.ts");
  const { Route } = await import("../../src/routes/api/public/jobs/notifications.ts");
  const post = (token) =>
    Route.options.server.handlers.POST({
      request: new Request("https://teste.invalid/api/public/jobs/notifications", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      }),
    });
  assert.equal((await post("invalido")).status, 401);
  const job = async () => {
    const response = await post(cronSecret);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.ok(!Object.values(result).some((step) => step.error), JSON.stringify(result));
    return result;
  };
  const setup = async () => {
    const token = encrypt("google-falso");
    await db`insert into google_calendar_connections(profile_id,status,secondary_calendar_id,access_token_ciphertext,access_token_iv,access_token_tag,token_expires_at)
   values(${B},'connected','fake',${token.ciphertext},${token.iv},${token.tag},now()+interval '1 day')
   on conflict(profile_id) do update set status='connected',access_token_ciphertext=excluded.access_token_ciphertext,access_token_iv=excluded.access_token_iv,access_token_tag=excluded.access_token_tag,token_expires_at=excluded.token_expires_at`;
  };
  const device = async (user, name, revoke = false) => {
    const token = "test-device-" + name.padEnd(14, "_");
    const response = await send(
      rest + "/rpc/" + (revoke ? "revoke_push_device" : "register_push_device"),
      {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + sign(user) },
        body: JSON.stringify(
          revoke ? { p_token: token } : { p_token: token, p_platform: "web", p_user_agent: "qa" },
        ),
      },
    );
    assert.equal(response.ok, true, "Dispositivo de teste");
    return token;
  };
  return { job, device, setup, fcm, google, failures };
}
