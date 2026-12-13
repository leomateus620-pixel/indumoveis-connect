import assert from "node:assert/strict";
import { launch, lab, external, stock } from "./browser.mjs";
import { db, report as save, evidence as out } from "./isolated.mjs";
const phase = process.env.PHASE ?? "after";

const b = await launch(),
  log = { browser: b.version(), phase, shots: [], errors: [] };
const before = phase === "before",
  btn = (p, name) => p.getByRole("button", { name, exact: true });
const tests = [
  ["agenda-vazia", "/agenda", { empty: true }],
  ["semana", "/agenda?month=2026-12&day=2026-12-14", {}],
  ["sem-resultados", "/agenda?q=indisponivelia", {}],
  ["erro-fonte", "/agenda?day=2026-12-14", { failure: "inspections" }],
  ["agenda-leitura", "/agenda?day=2026-12-14", { agent: 3 }],
  ["dashboard", "/dashboard-comercial", {}],
  ["disponiveis", "/dashboard-comercial?segmento=p3&situacao=disponivel", {}],
  ["sem-inventario", "/dashboard-comercial?segmento=p14", {}],
  ["acesso", "/dashboard-comercial", { agent: 3 }],
  ["p3-vendido", "/mapa/pavilhoes/3/interior?lote=90", {}],
  ["p3-livre", "/mapa/pavilhoes/3/interior?lote=23", {}],
  ["p3-leitura", "/mapa/pavilhoes/3/interior?lote=90", { agent: 3 }],
  ["p1", "/mapa/pavilhoes/1/interior?espaco=04", {}],
  ["p8", "/mapa/pavilhoes/8/interior?lote=03", {}],
  [
    "grupo",
    "/mapa/pavilhoes/12/interior?lote=" +
      stock.find((x) => x.s === "p12" && stock.filter((y) => y.sale === x.sale).length === 34).code,
    {},
  ],
  [
    "externo",
    "/mapa?space=" + external.id + (before ? "" : "&mapDiagnostics=1"),
    { compact: true },
  ],
];
try {
  for (const [w, h] of (process.env.SIZES ?? "1470x741,390x844")
    .split(",")
    .map((k) => k.split("x").map(Number))) {
    for (const [key, path, opts] of tests) {
      if (process.env.ONLY && !new RegExp(process.env.ONLY).test(key)) continue;
      const { p, go, errors, close, snap } = await lab(b, {
        ...opts,
        width: w,
        height: h,
        desktop: !!process.env.ZOOM,
        zoom: !!process.env.ZOOM,
        clock: key === "semana" ? "2026-12-14T07:30:00-03:00" : undefined,
      });
      const take = async (s = key) => {
        await snap((process.env.ZOOM ? "zoom-" : "") + w + "-" + s);
        const result = await p.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          viewport: innerWidth,
          dpr: devicePixelRatio,
          height: document.documentElement.scrollHeight,
          headings: [...document.querySelectorAll('h1,h2,h3,[role="alert"]')]
            .filter((e) => e.getBoundingClientRect().height > 0)
            .map((e) => e.textContent.trim())
            .slice(0, 6),
          fonts: document.fonts.status,
        }));
        console.log(w, s, result.width, result.headings.join(" · ").slice(0, 119));
        log.shots.push({ w, h, s, ...result });
        if (process.env.ZOOM) assert.equal(result.dpr, 2);
      };
      try {
        await go(path);
        if (path.startsWith("/agenda")) {
          await btn(p, "Próximo mês").waitFor();
          await p.waitForTimeout(opts.failure ? (before ? 7800 : 3800) : 380);
          await take();
          if (opts.empty) {
            for (const [view, nm] of [
              ["Painel", "painel-vazio"],
              ["Calendário", "calendario-vazio"],
            ]) {
              if (await btn(p, view).isVisible()) await btn(p, view).click();
              else {
                await go(path + "?view=" + (view === "Painel" ? "panel" : "calendar"));
                await btn(p, "Próximo mês").waitFor();
              }
              await take(nm);
            }
            await btn(p, "Nova atividade").click();
            await p.getByRole("dialog").waitFor();
            await take("editor");
          }
          if (key === "semana") {
            await btn(p, "Calendário").click();
            await take("calendario");
            await btn(p, "Painel").click();
            await take("painel");
          }
        } else if (path.startsWith("/dashboard")) {
          if (key === "acesso") await p.waitForTimeout(1300);
          else {
            await p.getByRole("combobox", { name: "Segmento", exact: true }).waitFor();
            if (key !== "sem-inventario")
              await p
                .getByText(key === "dashboard" ? /665\.476,32/ : /102\.540,00/)
                .first()
                .waitFor();
            await p.waitForTimeout(420);
          }
          await take();
          if (key === "dashboard") {
            if (before) {
              await p
                .locator(".cd-sale-list")
                .first()
                .evaluate((e) => e.scrollIntoView({ block: "start" }));
            } else {
              await p.getByRole("tab", { name: /Vendas/ }).click();
              await p.locator(".cd-explorer").evaluate((e) => e.scrollIntoView({ block: "start" }));
            }
            await take("vendas");
          }
          if (key === "disponiveis") {
            await p
              .locator(before ? ".cd-lots" : ".cd-explorer")
              .first()
              .evaluate((el) => el.scrollIntoView({ block: "start" }));
            const meta = p.locator(".cd-results-meta").first();
            await meta.waitFor();
            assert.match(await meta.innerText(), /1–25 de 64/);
            if (!before) assert.match(await meta.innerText(), /64 disponíveis de 142/);
            await take("explorador");
          }
        } else if (path.includes("/pavilhoes/")) {
          await btn(p, "Voltar ao parque").waitFor();
          if (path.includes("/3/") && (await btn(p, "Planta").isVisible()))
            await btn(p, "Planta").click();
          await p.waitForTimeout(900);
          await take();
          if (key === "p3-vendido" && w > 850 && !process.env.ZOOM) {
            const input = p.locator("#p3-search");
            const seq = [];
            for (const [code, trigger] of [
              ["23", "enter"],
              ["90", "button"],
              ["23", "button"],
            ]) {
              await input.focus();
              await input.press("ControlOrMeta+a");
              await input.pressSequentially(code, { delay: 65 });
              const panel = p.locator(".p3-panel h2").first();
              const draft = await panel.innerText();
              if (trigger === "enter") await input.press("Enter");
              else await p.locator(".p3-search button[type=submit]").click();
              await p.waitForTimeout(650);
              seq.push({
                code,
                trigger,
                draft,
                active: await panel.innerText(),
                url: new URL(p.url()).search,
              });
            }
            log.seq = seq;
            console.log(seq);
            await take("p3-busca");
          }
        } else {
          await p.locator(".im-map-detail").waitFor();
          if (!before)
            await p
              .locator('.im-map-stage[data-representation="ready"] canvas')
              .first()
              .waitFor({ timeout: 20000 });
          await p.waitForTimeout(2700);
          await take();
          if (!before) {
            const fit = await p.locator(".im-map-detail").evaluate((el) => {
              const panel = el.getBoundingClientRect();
              const dock = document.querySelector(".im-map-dock").getBoundingClientRect();
              const button = el.querySelector('button[aria-label="Fechar ficha"]');
              const box = button.getBoundingClientRect();
              const current = document.elementFromPoint(
                box.x + box.width / 2,
                box.y + box.height / 2,
              );
              return {
                visible: button.contains(current),
                overlap:
                  Math.max(0, Math.min(panel.right, dock.right) - Math.max(panel.left, dock.left)) *
                  Math.max(0, Math.min(panel.bottom, dock.bottom) - Math.max(panel.top, dock.top)),
              };
            });
            log.shots.at(-1).fit = fit;
            assert.deepEqual(fit, { visible: true, overlap: 0 });
            const projected = await p.evaluate((geometry) => {
              const stage = document.querySelector(".im-map-stage").getBoundingClientRect();
              const panel = document.querySelector(".im-map-detail").getBoundingClientRect();
              const diag = window.__indumoveisMap;
              const point = diag.project(geometry, 0);
              const x = stage.left + point.x,
                y = stage.top + point.y;
              return {
                hit: diag.pickAt(point.x, point.y) === geometry,
                visible: document.elementFromPoint(x, y)?.tagName === "CANVAS",
                gap: Math.round(Math.max(panel.left - x, panel.top - y)),
              };
            }, external.geometry);
            log.shots.at(-1).projected = projected;
            assert.ok(
              projected.hit && projected.visible && projected.gap >= 24,
              JSON.stringify(projected),
            );
          }
        }
      } catch (e) {
        console.log(
          key,
          e.message.slice(0, 215),
          (await p.locator("body").innerText()).slice(-285),
        );
        await p.screenshot({ path: out + "/fail-" + w + "-" + key + ".png" });
        log.errors.push([key, w, e.message.slice(0, 215)]);
      } finally {
        await close();
        if (errors.length) log.errors.push([key, w, errors.slice(0, 4)]);
        save(process.env.LABEL ?? "capturas", log);
      }
    }
  }
} finally {
  await b.close();
  await db.end();
}

assert.deepEqual(log.errors, []);
if (!before) {
  assert.deepEqual(
    log.shots.filter((x) => x.width > x.viewport).map((x) => [x.w, x.s, x.width]),
    [],
  );
}
