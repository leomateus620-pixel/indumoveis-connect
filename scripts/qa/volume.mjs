// Usar um clone de sessão sem workers. Cria e remove só a massa desta execução.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { lab, launch } from "./browser.mjs";
import { db, A, report, assertSandbox } from "./isolated.mjs";

await assertSandbox();
const browser = await launch();
const pages = [];
const run = "qa-volume-" + randomUUID() + "-";
const marker = "Vistoria dos portões de emergência";
const [{ ed }] = await db`select id ed from editions where is_active`;
const { p, go, close, errors, snap } = await lab(browser);
try {
  const seeded = await db.begin(async (t) => {
    await t`set local role authenticated`;
    await t`select set_config('request.jwt.claim.sub',${A},true)`;
    return t`select i,save_activity(null,${ed},case when i=1002 then ${marker} else 'Aferição de acesso '||i end,
      null,'tarefa',null,s,s+interval '90 minutes',false,null,${A},null,null,null,null,0,${run}||i) id
      from generate_series(1,1002) i, lateral (select case when i=1002 then timestamp '2027-01-04 10:30'
        else timestamp '2026-11-01 08:00'+i*interval '1 minute' end s) h`;
  });

  // Mesmo em PostgREST sem db-max-rows, reproduzir a resposta truncada.
  await p.route("**/rest/v1/activities?*", async (route) => {
    const url = new URL(route.request().url());
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 1000), 1000);
    url.searchParams.set("limit", String(limit));
    pages.push({ offset, limit });
    return route.fallback({ url: url.toString() });
  });
  await go("/agenda?day=2027-01-04&q=port%C3%B5es%20de%20emerg%C3%AAncia");
  await p.locator(".agenda-week").waitFor();
  const item = p.getByRole("button", { name: marker, exact: true });
  await item.waitFor({ timeout: 6000 });
  assert.match(await p.locator(".agenda-week").innerText(), /1h30/);
  await item.click();
  await p.getByRole("button", { name: "Ver detalhes", exact: true }).click();
  await p.getByRole("dialog", { name: marker }).waitFor();
  assert.equal(new URL(p.url()).searchParams.get("activity"), seeded.find((x) => x.i === 1002).id);
  assert.ok(pages.some((row) => row.offset > 0));
  assert.deepEqual(errors, []);
  await snap("volume");
  const proof = { seeded: seeded.length, pages, minutes: 90, detail: true };
  report("volume", proof);
  console.log(proof);
} catch (e) {
  console.error("Páginas", pages, (await p.locator("body").innerText()).slice(-245));
  throw e;
} finally {
  await close();
  await browser.close();
  await db`delete from activities where created_by=${A} and edition_id=${ed} and starts_with(idempotency_key,${run})`;
  await db.end();
}
