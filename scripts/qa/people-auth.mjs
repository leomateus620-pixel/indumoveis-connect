// Local GoTrue + Mailpit only. Invoke with bun scripts/qa/people-auth.mjs.
import { strict as assert } from "node:assert";
import { createHmac, randomUUID } from "node:crypto";
import { generateCredential } from "../../src/lib/credential.server.ts";

const key = process.env.QA_SIGNING_KEY;
assert(key && key.length >= 32);
const endpoint = "http://127.0.0.1:56478";
const mailpit = "http://127.0.0.1:56480/api/v1";
const encode = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
const fields = [
  encode({ alg: "HS256", typ: "JWT" }),
  encode({
    role: "service_role",
    aud: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 300,
    sub: randomUUID(),
  }),
].join(".");
const token = fields + "." + createHmac("sha256", key).update(fields).digest("base64url");
async function call(path, body, auth) {
  const r = await fetch(endpoint + path, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(auth ? { Authorization: "Bearer " + auth } : {}),
    },
    body: JSON.stringify(body),
  });
  return { ok: r.ok, code: r.status, data: r.status === 204 ? {} : await r.json() };
}
const accounts = Array.from({ length: 2 }, () => ({
  email: randomUUID() + "@example.invalid",
  password: generateCredential(),
}));
assert(accounts[0].password !== accounts[1].password);
const login = (email, password) => call("/token?grant_type=password", { email, password });
for (const [index, { email, password }] of accounts.entries()) {
  const identity = await call(
    "/admin/users",
    {
      email,
      password,
      email_confirm: false,
      user_metadata: { full_name: "Conta sintética" },
      app_metadata: { central_operation: randomUUID() },
    },
    token,
  );
  assert(identity.ok, "Criação local recusada · " + identity.code);
  assert(!(await login(email, password)).ok);
  const delivery = await call("/resend", { email, type: "signup" });
  assert(delivery.ok, "Transporte local recusado · " + delivery.code);
  const inbox = await (await fetch(mailpit + "/messages")).json();
  const message = inbox.messages.find((x) => x.To.some((t) => t.Address === email));
  assert(!!message, "Mensagem local ausente");
  const body = await (await fetch(mailpit + "/message/" + message.ID)).json();
  assert(!JSON.stringify(body).includes(password));
  const link = new URL(body.HTML.replaceAll("&amp;", "&").match(/href="([^"]+)"/)[1]);
  assert(link.origin === endpoint);
  const verify = await fetch(link, { redirect: "manual" });
  const session = new URLSearchParams(new URL(verify.headers.get("location")).hash.slice(1));
  assert(session.has("access_token"), "Confirmação ausente");
  assert((await call("/logout", {}, session.get("access_token"))).ok);
  assert(!(await login(email, accounts[1 - index].password)).ok);
  for (let n = 0; n < 2; n++) {
    const response = await login(email, password);
    assert(response.ok, "Login " + (n + 1) + " recusado");
    assert(response.data.user.id === identity.data.id && response.data.user.email_confirmed_at);
    assert((await call("/logout", {}, response.data.access_token)).ok);
  }
}
console.log(
  "GoTrue isolado · 2 contas, 2 confirmações, 4 logins, 2 senhas cruzadas recusadas, sessões encerradas",
);
const customer = accounts[0];
const auth = (await login(customer.email, customer.password)).data.access_token;
const replace = (email) =>
  fetch(endpoint + "/user", {
    method: "PUT",
    headers: { Authorization: "Bearer " + auth, "Content-Type": "application/json" },
    redirect: "error",
    body: JSON.stringify({ email }),
  });
const conflict = await replace(accounts[1].email);
assert(!conflict.ok, "Colisão permitida");
const newEmail = randomUUID() + "@example.invalid";
const before = new Set(
  (await (await fetch(mailpit + "/messages")).json()).messages.map((m) => m.ID),
);
const change = await replace(newEmail);
assert(change.ok, "Troca não solicitada");
assert(!(await login(newEmail, customer.password)).ok);
const still = await login(customer.email, customer.password);
assert(still.ok, "Login mudou antes de confirmação");
await call("/logout", {}, still.data.access_token);
const mailbox = (await (await fetch(mailpit + "/messages")).json()).messages.filter(
  (m) => !before.has(m.ID) && m.To.some((t) => [newEmail, customer.email].includes(t.Address)),
);
assert(mailbox.length > 0, "Confirmação não enviada ao transporte local");
for (const message of mailbox) {
  const body = await (await fetch(mailpit + "/message/" + message.ID)).json();
  const url = new URL(body.HTML.replaceAll("&amp;", "&").match(/href="([^"]+)"/)[1]);
  assert(url.origin === endpoint);
  await fetch(url, { redirect: "manual" });
}
const confirmed = await login(newEmail, customer.password);
assert(confirmed.ok && confirmed.data.user.id === still.data.user.id);
assert(!(await login(customer.email, customer.password)).ok);
await call("/logout", {}, confirmed.data.access_token);
console.log(
  "Mudança de login · colisão negada, acesso anterior preservado até confirmação, ID original mantido",
);
