// Auxiliares exclusivos do banco descartável. Nunca herdar DATABASE_URL, JWT ou URLs do app.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

export function loopback(value) {
  const target = new URL(value);
  assert.equal(target.hostname, "127.0.0.1", "Use somente o servidor local do ensaio");
  assert(!target.search && !target.hash);
  return target;
}
const target = loopback(process.env.INDUMOVEIS_QA_DB);
assert(
  ["postgres:", "postgresql:"].includes(target.protocol) &&
    /^\/indumoveis_\w+_test$/.test(target.pathname),
);
export const db = postgres(target.href, { onnotice() {}, max: 5 });
export const profiles = ["Ana Martins", "Bruno Lima", "Clara Luz", "Diego Torres", "Eva Silva"].map(
  (full_name, i) => ({
    id: "11111111-1111-4111-8111-111111111111".replaceAll("1", String(i + 1)),
    full_name,
    email: "equipe-" + i + "@example.invalid",
    role: ["admin", "comercial", null, "consulta", "operacao"][i],
  }),
);
export const [A, B, C, D, E] = profiles.map((p) => p.id);
export const evidence = resolve(process.env.QA_EVIDENCE ?? "artifacts.local/agenda");
mkdirSync(evidence, { recursive: true, mode: 0o700 });
export function report(file, value) {
  writeFileSync(resolve(evidence, file + ".json"), JSON.stringify(value, null, 2) + "\n", {
    mode: 0o600,
  });
}
export async function assertSandbox() {
  const [row] =
    await db`select current_database() as name, to_regclass('qa_clock.test_clock') as mark`;
  assert.equal(row.name, target.pathname.slice(1));
  assert.equal(row.mark, "qa_clock.test_clock", "Execute a preparação no banco vazio.");
}
export async function setTime(local) {
  const value = "2026-12-" + local + "-03:00";
  await db`update qa_clock.test_clock set at=${value}`;
}
export function sign(sub, role = "authenticated") {
  const key = process.env.QA_SIGNING_KEY;
  assert(key && key.length >= 32, "Configure somente a chave descartável do PostgREST local");
  const encode = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const msg =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({ sub, role, exp: Math.floor(Date.now() / 1000) + 86400, aud: "authenticated" });
  return msg + "." + createHmac("sha256", key).update(msg).digest("base64url");
}
export async function checkRest() {
  const url = loopback(process.env.QA_REST);
  const res = await fetch(url.origin + "/profiles?select=id,full_name,email&order=id", {
    headers: { Authorization: "Bearer " + sign(A) },
    redirect: "error",
  });
  assert.equal(res.status, 200);
  assert.deepEqual(
    await res.json(),
    profiles.map(({ id, full_name, email }) => ({ id, full_name, email })),
  );
  return url.origin;
}
