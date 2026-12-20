import assert from "node:assert/strict";
import { lab, launch } from "./browser.mjs";
import { db, A, B, C, report, setTime, sign, checkRest } from "./isolated.mjs";
import { providers } from "./providers.mjs";

const title = "Montagem dos expositores";
const results = {
  clock: "13/12/2026 16h, America/Sao_Paulo",
  provider: "FCM e Google simulados",
  steps: [],
};
const step = (name, info = {}) => {
  results.steps.push({ name, ...info });
  report("agenda-compartilhada", results);
  console.log(name, info);
};
const button = (p, name) => p.getByRole("button", { name, exact: true });
const browser = await launch();
const rest = await checkRest();
const rows = (id) =>
  db`select id,status,version,assignee_id,start_at,due_at,end_at from activities where id=${id}`;
const isolated = await providers();
const { job, device, setup, fcm, failures, google } = isolated;
const a = await lab(browser),
  b = await lab(browser, { agent: 1 }),
  c = await lab(browser, { agent: 2 });
let current = a;
try {
  await setTime("13T16:00");
  assert.equal(
    (await db`select count(*)::int n from activities`)[0].n,
    0,
    "O ensaio começa sem atividades",
  );
  await setup();
  const tokenA = await device(A, "ana"),
    tokenB = await device(B, "bruno"),
    other = await device(B, "bruno-tablet");
  // Só a permissão do contexto descartável. Nenhum token é obtido do Firebase real.
  await b.ctx.grantPermissions(["notifications"], { origin: process.env.QA_APP });
  await b.ctx.addInitScript(
    (token) => localStorage.setItem("indumoveis.push.token", token),
    tokenB,
  );
  await b.go("/agenda");
  await b.p.getByText("A edição ainda não tem eventos").waitFor();
  await button(b.p, "Notificações").click();
  await b.p.getByText("Avisos ativados neste aparelho.").waitFor();
  await b.p.keyboard.press("Escape");
  const crossAccount = await fetch(rest + "/rest/v1/rpc/get_my_agenda_push_active", {
    method: "POST",
    headers: { Authorization: "Bearer " + sign(A), "content-type": "application/json" },
    body: JSON.stringify({ p_token: tokenB }),
  });
  assert.equal(crossAccount.ok, true);
  assert.equal(await crossAccount.json(), false);
  step("Cadastro confirmado só para o perfil B. Outra conta não reconhece o dispositivo");
  await a.go("/agenda");
  await button(a.p, "Nova atividade").click();
  await a.p.locator("#activity-title:focus").waitFor();
  await a.p.locator("#activity-title").fill(title);
  await button(a.p, "Amanhã").click();
  assert.equal(await a.p.locator("#activity-start").inputValue(), "2026-12-14T09:00");
  assert.equal(await a.p.locator("#activity-end").inputValue(), "2026-12-14T10:00");
  await a.p.locator("#activity-location").fill("Pavilhão 3");
  await a.p.getByRole("combobox", { name: "Participantes" }).click();
  await a.p.getByPlaceholder("Buscar…", { exact: true }).fill("Bruno");
  await a.p.locator("[cmdk-list]").getByRole("option", { name: "Bruno Lima" }).click();
  await a.p.keyboard.press("Escape");
  await a.p.getByText("Inclusão para Bruno Lima.").waitFor();
  await a.snap("amanha-a");
  const save = a.p.waitForResponse(
    (res) => /\/rpc\/save_activity(?:_v2)?$/.test(res.url()) && res.request().method() === "POST",
  );
  await button(a.p, "Salvar").click();
  const response = await save;
  assert.ok(response.ok(), await response.text());
  const id = await response.json();
  const [record] = await rows(id);
  assert.equal(record.start_at.toISOString(), "2026-12-14T12:00:00.000Z");
  assert.equal(record.end_at.toISOString(), "2026-12-14T13:00:00.000Z");
  assert.equal(record.start_at.getTime(), record.due_at.getTime());
  assert.equal(record.version, 1);
  const people =
    await db`select profile_id,is_primary from activity_assignees where activity_id=${id} order by profile_id`;
  assert.deepEqual(
    [...people],
    [
      { profile_id: A, is_primary: true },
      { profile_id: B, is_primary: false },
    ],
  );
  await button(a.p, title).waitFor();
  assert.equal(new URL(a.p.url()).searchParams.get("day"), "2026-12-14");
  await a.snap("salva-a");
  step("Uma atividade persistida, dois responsáveis, versão 1", {
    id,
    start: record.start_at.toISOString(),
    end: record.end_at.toISOString(),
    dueMatches: true,
    primary: "A",
    participant: "B",
  });
  const events =
    await db`select kind,target_profile_id from notification_events where activity_id=${id}`;
  assert.deepEqual([...events], [{ kind: "added", target_profile_id: B }]);
  step("Fila de inclusão exclusiva de B", {
    google: (await db`select count(*)::int n from google_sync_outbox where activity_id=${id}`)[0].n,
  });
  current = b;
  await b.p.bringToFront();
  await b.p.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await button(b.p, title).waitFor();
  await button(b.p, title).focus();
  await b.p.keyboard.press("Enter");
  assert.equal(await b.p.getByRole("dialog").count(), 0);
  await button(b.p, "Ver detalhes").click();
  await b.p.getByRole("dialog", { name: title }).waitFor();
  assert.equal(new URL(b.p.url()).searchParams.get("activity"), id);
  await b.snap("aberta-b");
  await b.p.reload();
  await b.p.getByRole("dialog", { name: title }).waitFor();
  await b.p.keyboard.press("Escape");
  step("B encontrou ao refocar, abriu por teclado e recarregou o mesmo ID");
  const link = "/agenda?activity=" + id;
  current = c;
  await c.go(link);
  await c.p.getByText("Acesso aguardando liberação").waitFor();
  assert(!(await c.p.locator("body").innerText()).includes(title));
  const forbidden = await fetch(rest + "/rest/v1/activities?id=eq." + id + "&select=id", {
    headers: { Authorization: "Bearer " + sign(C) },
  });
  assert.deepEqual(await forbidden.json(), []);
  await c.snap("acesso-c");
  step("C sem papel, rota bloqueada e RLS sem linhas");
  current = b;
  failures.set(other, 503);
  const first = await Promise.all([job(), job()]);
  assert.equal(fcm.length, 2);
  assert.equal(fcm.filter((x) => x.device === tokenB && x.status === 200).length, 1);
  assert(!fcm.some((x) => x.device === tokenA));
  assert.equal(google.filter((x) => x.method === "POST" && x.event === id).length, 1);
  assert.equal(
    (await db`select count(*)::int n from agenda_push_deliveries where status='retry'`)[0].n,
    1,
  );
  step("Dois workers de inclusão, um aceite e uma falha transitória", { first, google });
  await setTime("13T16:02");
  await job();
  await job();
  assert.equal(fcm.filter((x) => x.device === tokenB).length, 1);
  const retry = fcm.filter((x) => x.device === other);
  assert.equal(retry.length, 2);
  assert.equal(retry[0].tag, retry[1].tag);
  assert.equal(retry[1].status, 200);
  step("Repetição somente para o dispositivo que falhou");
  await setTime("14T07:59");
  await job();
  assert.equal(fcm.filter((x) => x.kind === "reminder").length, 0);
  assert.equal((await db`select count(*)::int n from activity_reminder_deliveries`)[0].n, 0);
  step("07h59 sem lembretes");
  await setTime("14T08:00");
  const claimed = await db`select * from claim_due_reminders()`;
  assert.equal(claimed.length, 2);
  const [lease] = await db`select * from claim_agenda_push_batch(true,1)`;
  assert(lease);
  const [attempt] =
    await db`select activity_id from start_agenda_push(${lease.id},${lease.lease_id})`;
  assert.equal(attempt.activity_id, id);
  const sent = await Promise.all([job(), job()]);
  assert.equal(fcm.filter((x) => x.kind === "reminder").length, 2);
  step("08h00 elegível, queda após reserva e antes do envio", { recipients: 2, devices: 3, sent });
  await setTime("14T08:03");
  await Promise.all([job(), job()]);
  await job();
  const reminders = fcm.filter((x) => x.kind === "reminder");
  assert.equal(reminders.length, 3);
  assert.equal(new Set(reminders.map((x) => x.device)).size, 3);
  const [late] =
    await db`select finish_agenda_push(${lease.id},${lease.lease_id},'retry',null,'transport',0) as status`;
  assert.equal(late.status, "stale_lease");
  const queue =
    await db`select kind,status,count(*)::int as devices,sum(attempts)::int as attempts,count(provider_receipt)::int as receipts from agenda_push_deliveries group by 1,2 order by 1`;
  assert(queue.every((row) => row.status === "accepted"));
  step("08h03 retomada, concessão antiga recusada e sucessos preservados", { queue });
  const relaunch = await lab(browser, {
    agent: 1,
    clock: "2026-12-14T08:04:00-03:00",
    width: 390,
    height: 844,
  });
  current = relaunch;
  const push = reminders.find((x) => x.device === tokenB);
  assert.equal(push.path, link);
  // Reproduz a mensagem entregue pelo worker do FCM ao SDK da página.
  await b.p.evaluate(
    ({ path, kind }) => {
      const activityId = new URL(path, location.origin).searchParams.get("activity");
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent("message", {
          data: {
            isFirebaseMessaging: true,
            messageType: "push-received",
            data: { path, activityId, kind },
          },
        }),
      );
    },
    { path: push.path, kind: push.kind },
  );
  await b.p.getByText("Uma atividade começa em breve.").waitFor();
  await b.snap("aviso-aba-b");
  await button(b.p, "Abrir atividade").click();
  await b.p.getByRole("dialog", { name: title }).waitFor();
  assert.equal(new URL(b.p.url()).searchParams.get("activity"), id);
  step("Mensagem simulada no SDK do navegador com a aba visível. Clique levou ao mesmo ID");
  await relaunch.go(push.path);
  await relaunch.p.getByRole("dialog", { name: title }).waitFor();
  await relaunch.snap("lembrete-b");
  await relaunch.close();
  step("Nova sessão B abriu o link do lembrete simulado", { physicalDelivery: "não ensaiada" });
  current = a;
  await a.go(link);
  await b.go(link);
  for (const page of [a, b]) {
    await button(page.p, "Editar").click();
    await page.p.locator("#activity-title").waitFor();
  }
  await a.p.locator("#activity-location").fill("Portão 3");
  await b.p.locator("#activity-location").fill("Entrada da equipe");
  await button(a.p, "Salvar").click();
  await a.p.getByText("Versão 2", { exact: true }).last().waitFor();
  current = b;
  await button(b.p, "Salvar").click();
  await b.p
    .locator(".activity-editor__error")
    .filter({ hasText: "alterada por outra pessoa" })
    .waitFor();
  assert.equal(await b.p.locator("#activity-location").inputValue(), "Entrada da equipe");
  await b.snap("conflito-b");
  b.p.once("dialog", (dialog) => dialog.accept());
  await button(b.p, "Carregar versão atual").click();
  await b.p.waitForFunction(
    () => document.querySelector("#activity-location")?.value === "Portão 3",
  );
  await b.p.locator("#activity-primary").selectOption(B);
  await button(b.p, "Salvar").click();
  await b.p.getByText("Versão 3", { exact: true }).last().waitFor();
  assert.equal((await rows(id))[0].assignee_id, B);
  assert.equal(
    (await db`select count(*)::int n from notification_events where kind='added'`)[0].n,
    1,
  );
  step("Conflito preservou o rascunho, recarga explícita, B assumiu sem reinclusão");
  for (const [label, version] of [
    ["Concluir", 4],
    ["Reabrir", 5],
    ["Cancelar", 6],
  ]) {
    await button(b.p, label).click();
    await b.p
      .getByText("Versão " + version, { exact: true })
      .last()
      .waitFor();
  }
  const versions =
    await db`select version,snapshot->>'status' as status from activity_versions where activity_id=${id} order by version`;
  assert.deepEqual(
    versions.map((x) => x.version),
    [1, 2, 3, 4, 5, 6],
  );
  assert.equal(versions.at(-1).status, "cancelada");
  await job();
  assert(google.some((x) => x.method === "DELETE"));
  assert.equal(fcm.filter((x) => x.kind === "cancelled" && x.device === tokenA).length, 1);
  assert.equal((await db`select count(*)::int n from activities where title=${title}`)[0].n, 1);
  step("Conclusão, reabertura, cancelamento, exclusão simulada no Google", {
    versions: [...versions],
    total: 1,
  });
} catch (e) {
  await current.snap("falha-agenda").catch(() => {});
  console.error("Requisições inválidas", a.errors, b.errors, c.errors);
  throw e;
} finally {
  await browser.close();
  await db.end();
}
