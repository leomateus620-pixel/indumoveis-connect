// Depois de agenda.mjs, com os provedores externos simulados.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { providers } from "./providers.mjs";
import { db, A, B, C, D, E, report, setTime, checkRest, sign } from "./isolated.mjs";
const rest = await checkRest();
const { setup, device, failures, fcm, job } = await providers();
const results = [];
const pass = (name) => {
  console.log(name);
  results.push(name);
  report("avisos-casos", results);
};
const save = async ({
  title,
  when = "2026-12-14T11:00",
  allDay = false,
  people = [B],
  id = null,
  version = 0,
  key = randomUUID(),
}) => {
  const [{ id: edition }] = await db`select id from editions where is_active`;
  return (
    await db.begin(async (sql) => {
      await sql`set local role authenticated`;
      await sql`select set_config('request.jwt.claim.sub',${A},true)`;
      return sql`select save_activity(${id},${edition},${"QA " + title},null,'tarefa',null,${when}::text::timestamp,null,${allDay},null,${people[0] ?? null},${people},null,null,null,${version},${key}) as id`;
    })
  )[0].id;
};
const messages = (id, kind = "reminder") =>
  fcm.filter((x) => x.path.endsWith(id) && x.kind === kind);
const status = async (id, value) => {
  await db.begin(async (t) => {
    await t`set local role authenticated`;
    await t`select set_config('request.jwt.claim.sub',${A},true)`;
    await t`select set_activity_status(${id},${value},1)`;
  });
};
try {
  await setTime("14T09:00");
  await setup();
  const a = await device(A, "ana"),
    b = await device(B, "bruno");
  await device(B, "bruno-tablet", true);
  const d = await device(D, "diego"),
    e = await device(E, "eva");
  const key = randomUUID();
  const ids = await Promise.all([
    save({ key, title: "dupla", people: [B, B] }),
    save({ key, title: "dupla", people: [B, B] }),
  ]);
  assert.equal(ids[0], ids[1]);
  assert.equal((await db`select * from activity_assignees where activity_id=${ids[0]}`).length, 1);
  await save({ id: ids[0], title: "dupla", version: 1, people: [B, B] });
  assert.equal(
    (await db`select * from activity_assignee_tx_marks where activity_id=${ids[0]}`).length,
    0,
  );
  assert.equal(
    (await db`select * from notification_events where kind='added' and activity_id=${ids[0]}`)
      .length,
    1,
  );
  pass("Chave simultânea, principal repetido e lista regravada sem reinclusão");
  const removed = await save({ title: "removida" });
  await save({ id: removed, title: "removida", version: 1, people: [] });
  const cancelled = await save({ title: "cancelada" });
  const completed = await save({ title: "concluída" });
  await status(cancelled, "cancelada");
  await status(completed, "concluida");
  const moved = await save({ title: "horário", when: "2026-12-14T10:15" });
  await save({ id: moved, title: "horário", when: "2026-12-14T11:30", version: 1 });
  await job();
  assert.equal(messages(removed, "added").length, 0);
  assert.equal(messages(cancelled, "added").length, 0);
  assert.equal(messages(completed, "added").length, 0);
  assert.equal(messages(cancelled, "cancelled").length, 1);
  assert.equal(messages(moved, "changed").length, 1);
  assert.equal(messages(moved, "changed")[0].device, b);
  pass("Inclusão retida após remoção, cancelamento ou conclusão. Mudança só para B");
  await setTime("14T09:15");
  await job();
  assert.equal(messages(moved).length, 0);
  const revoked = await save({ title: "revogado", people: [D] });
  const stale = await save({ title: "inválido", people: [E] });
  const masked = await save({ title: "acesso", people: [D] });
  const other = await save({ title: "trocou de conta", people: [D] });
  const added = await db`select * from claim_notification_events(50)`;
  for (const ev of added)
    await db`select prepare_agenda_event(${ev.id},${ev.claimed_at},array[${ev.target_profile_id}]::uuid[])`;
  await device(D, "diego", true);
  failures.set(e, 404);
  await job();
  assert.equal(messages(revoked, "added").length, 0);
  assert.equal(messages(stale, "added")[0]?.status, 404);
  assert((await db`select revoked_at from push_devices where fcm_token=${e}`)[0].revoked_at);
  assert(
    (await db`select status from agenda_push_deliveries where activity_id=${stale}`)[0].status ===
      "terminal",
  );
  pass("Revogação durante a fila e token UNREGISTERED terminal");
  await device(D, "diego");
  await setTime("14T10:00");
  await db`select activity_id from claim_due_reminders()`;
  await device(E, "diego");
  await job();
  assert.equal(messages(other).filter((x) => x.device === d).length, 0);
  assert.deepEqual(
    messages(ids[0])
      .map((x) => x.device)
      .sort(),
    [a, b].sort(),
  );
  assert.equal(messages(removed).length, 1);
  assert.equal(messages(removed)[0].device, a);
  assert.equal(messages(cancelled).length, 0);
  assert.equal(messages(completed).length, 0);
  pass("Aparelho transferido, autor incluído no lembrete, remoção e estados fechados respeitados");
  await device(D, "diego");
  await save({ id: masked, title: "acesso", version: 1, people: [D], when: "2026-12-14T11:12" });
  await db`delete from user_roles where user_id=${D} and role='consulta'`;
  try {
    await setTime("14T10:12");
    await job();
    assert.equal(messages(masked, "changed").length, 0);
    assert.equal(messages(masked).filter((x) => x.device === d).length, 0);
  } finally {
    await db`insert into user_roles(user_id,role) values(${D},'consulta') on conflict do nothing`;
  }
  const noRead = await fetch(rest + "/rest/v1/rpc/claim_agenda_push_batch", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + sign(C) },
    body: JSON.stringify({ p_reminders: true }),
  });
  assert.equal(noRead.status, 403);
  pass("Leitura revogada antes do envio e RPC de serviço inacessível ao usuário");
  await setTime("14T10:30");
  await db`select activity_id from claim_due_reminders()`;
  await save({ id: moved, title: "horário", when: "2026-12-14T12:15", version: 2 });
  await job();
  assert.equal(messages(moved).length, 0);
  await setTime("14T11:15");
  await job();
  assert.equal(messages(moved).length, 2);
  await save({ id: moved, title: "horário", when: "2026-12-14T13:30", version: 3 });
  await setTime("14T12:30");
  await job();
  await job();
  assert.equal(messages(moved).length, 4);
  pass(
    "Mudança antes da janela, na fila e depois do primeiro aceite, um lembrete por início e dispositivo",
  );
  const all = await save({ title: "dia inteiro", when: "2026-12-15T00:00", allDay: true });
  const undated = await save({ title: "sem data", when: null });
  await setTime("14T22:59");
  await job();
  assert.equal(messages(all).length, 0);
  await setTime("14T23:00");
  await job();
  assert.equal(messages(all).length, 2);
  assert.equal(messages(undated).length, 0);
  pass("Dia inteiro segue a janela de 60 min antes da meia-noite. Sem data não gera lembrete");
  const left =
    await db`select status from agenda_push_deliveries where status not in ('accepted','terminal','skipped')`;
  assert.equal(left.length, 0);
  pass("Nenhum dispositivo em espera ou em processamento");
} finally {
  await db.end();
}
