import assert from "node:assert/strict";
import { launch, lab } from "./browser.mjs";
import { db, report as save } from "./isolated.mjs";
const phase = process.env.PHASE ?? "after";
import os from "node:os";
const b = await launch();
const info = {
  browser: b.version(),
  node: process.version,
  cpu: os.cpus()[0].model,
  cores: os.cpus().length,
  phase,
  samples: {},
  initial: {},
};
const percentile = (arr, p = 0.75) =>
  arr.length ? arr.slice().sort((a, b) => a - b)[Math.ceil(arr.length * p) - 1] : null;
try {
  const { p, go, calls, close } = await lab(b, { reduce: false });
  const button = (name) => p.getByRole("button", { name, exact: true });
  const sample = async (key, n, action, check, type = "click") => {
    let measures = [];
    for (let i = 0; i < n + 2; i++) {
      const idx = calls.length;
      await p.evaluate(
        ({ type, check }) => {
          window.qaTiming = null;
          const event = (ev) => {
            const t = ev.timeStamp;
            const read = () => {
              const el = document.querySelector(check[0]);
              const found = el?.textContent
                ?.replace(/\s+/g, " ")
                .toLowerCase()
                .includes(check[1].toLowerCase());
              if (found || performance.now() - t > 1200) {
                const dom = performance.now() - t;
                requestAnimationFrame(() =>
                  setTimeout(() => {
                    window.qaTiming = { dom, frame: performance.now() - t, pass: !!found };
                  }, 0),
                );
                return;
              }
              requestAnimationFrame(read);
            };
            queueMicrotask(read);
          };
          document.addEventListener(type, event, { capture: true, once: true });
        },
        { type, check: check(i) },
      );
      await action(i);
      await p.waitForFunction(() => window.qaTiming, null, { timeout: 4000 });
      const { dom, frame, pass } = await p.evaluate(() => window.qaTiming);
      await p.waitForTimeout(245);
      if (i >= 2)
        measures.push({
          dom: Math.round(dom),
          frame: Math.round(frame),
          pass,
          network: calls
            .slice(idx)
            .filter((c) => c.key.startsWith("get_"))
            .map((c) => [c.key, c.ms]),
        });
    }
    const passed = measures.filter((m) => m.pass);
    const result = {
      passes: passed.length,
      p75Dom: percentile(passed.map((m) => m.dom)),
      p75Frame: percentile(passed.map((m) => m.frame)),
    };
    console.log(key, result);
    info.samples[key] = { ...result, measures };
    save("benchmark", info);
  };
  await go("/agenda");
  await button("Próximo mês").waitFor();
  await p.waitForTimeout(600);
  await sample(
    "mes",
    12,
    (i) => button(i % 2 ? "Mês anterior" : "Próximo mês").click(),
    (i) => [".agenda-month-nav", i % 2 ? "dezembro" : "janeiro"],
  );
  await go("/dashboard-comercial?segmento=p3&aba=unidades");
  const input = p
    .getByPlaceholder(/Buscar por lote|Buscar unidade|Código, segmento|Buscar por código/i)
    .first();
  await input.waitFor();
  await input.scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  await sample(
    "filtro",
    12,
    (i) => input.fill(i % 2 ? "" : "142"),
    (i) => [".cd-results-meta", i % 2 ? "1–25 de 142" : "1–1 de 1"],
    "input",
  );
  await go("/mapa/pavilhoes/3/interior?lote=23");
  await button("Planta").click();
  await p.locator("#p3-search").waitFor();
  await p.waitForTimeout(550);
  const target = p.locator("#p3-search");
  await sample(
    "ficha",
    12,
    async (i) => {
      await target.fill(i % 2 ? "23" : "90");
      await p.locator(".p3-search button[type=submit]").click();
    },
    (i) => [".p3-panel h2", i % 2 ? "23" : "90"],
  );
  await go("/agenda");
  await button("Próximo mês").waitFor();
  await p.waitForTimeout(700);
  await sample(
    "navegacao",
    12,
    (i) =>
      p
        .getByRole("link", {
          name: i % 2 ? "Agenda Indumóveis" : "Dashboard Comercial",
          exact: true,
        })
        .click(),
    (i) =>
      i % 2
        ? [".agenda-month-nav", "Dezembro"]
        : [".cd-workspace, .cd-dashboard, .cd-overview, .cd-page, .cd-main, .cd-metric", ""],
  );
  await close();

  // Uma nova página, sem cache do React Query, também precisa chegar ao
  // valor final. Medir o quadro com o total real separadamente do clique.
  for (const [key, path, amount, rpc] of [
    ["edicao", "/dashboard-comercial", "665.476,32", "get_commercial_details"],
    ["p3", "/dashboard-comercial?segmento=p3", "102.540,00", "get_commercial_details"],
    ["contrato", "/mapa/pavilhoes/3/interior?lote=90", "5.410,00", "get_reconciled_sale"],
  ]) {
    const measures = [];
    for (let i = 0; i < 7; i++) {
      const app = await lab(b, { reduce: false });
      try {
        await app.go(path);
        await app.p.waitForFunction(
          (amount) => document.body.textContent?.includes(amount),
          amount,
          { timeout: 15000 },
        );
        const ready = await app.p.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                setTimeout(() => resolve(Math.round(performance.now())), 0),
              ),
            ),
        );
        const request = app.calls.find((c) => c.key === rpc);
        assert.equal(request?.status, 200, rpc);
        assert.deepEqual(app.errors, []);
        if (i) measures.push({ ready, rpc: request.ms });
      } finally {
        await app.close();
      }
    }
    info.initial[key] = {
      rpc,
      p75Ready: percentile(measures.map((m) => m.ready)),
      p75Rpc: percentile(measures.map((m) => m.rpc)),
      measures,
    };
    console.log(key, info.initial[key].p75Ready, info.initial[key].p75Rpc);
    save("benchmark", info);
  }
} finally {
  save("benchmark", info);
  await b.close();
  await db.end();
}

for (const [key, sample] of Object.entries(info.samples)) assert.equal(sample.passes, 12, key);
