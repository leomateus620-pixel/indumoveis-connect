// Run against the local production adapter. Synthetic IDs and trading states only.
import assert from "node:assert/strict";
import path from "node:path";
import {
  browser,
  newContext,
  report,
  baseURL,
  artifactDir,
} from "./commercial-map-browser-fixtures.mjs";

assert.equal(new URL(baseURL).hostname, "127.0.0.1");
const plan = "V1 - Mapa parque Externo (10).pdf";
const hash = "5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0";
const lots = Array.from({ length: 68 }, (_, i) => {
  const n = i + 1,
    code = String(n).padStart(2, "0");
  const areaM2 = [14, 28].includes(n) ? 243 : n <= 28 ? 203 : 227;
  const street = n <= 14 ? "Rua Argentina" : n <= 42 ? "Rua Uruguai" : "Rua Brasil";
  const measured = ![9, 10, 14, 28, 49, 50, 57].includes(n) && (n < 31 || n > 44);
  const auto = (n >= 43 && n <= 50) || (n >= 58 && n <= 65);
  const block =
    n <= 8 || (n >= 15 && n <= 22)
      ? "I"
      : n <= 28
        ? "D"
        : n <= 36 || (n >= 43 && n <= 50)
          ? "J"
          : n <= 56
            ? "E"
            : n <= 65
              ? "L"
              : "F";
  const face = (n >= 15 && n <= 28) || (n >= 43 && n <= 56) ? "Norte" : "Sul";
  return {
    id: "11111111-1234-4234-8234-0000000000" + code,
    geometryId: "indumoveis:external:lot:" + code,
    code: "EXT-" + code,
    segmentKey: auto ? "automobile" : "external",
    status: [43, 44, 12, 13].includes(n) ? "vendido" : "disponivel",
    areaM2,
    areaPending: false,
    cornerState: "regular",
    pricingState: "priced",
    ...(auto
      ? {
          grossCents: 385900,
          pricingBasis: "fixed",
          unitBudgetCents: 385900,
          control: {
            row: n - 2,
            codes: [n],
            area: areaM2,
            rateCents: 1700,
            quotedCents: 385900,
            source: "Controle.xlsx",
            sheet: "Área Externa",
            sha256: "test",
          },
        }
      : {}),
    physical: {
      number: n,
      street,
      sha256: hash,
      page: 1,
      plan,
      measurements: measured
        ? ["frontage", "side"].map((axis) => ({
            axis,
            status: "confirmed",
            part: 1,
            revision: 1,
            value: axis === "frontage" ? 11.3 : n <= 28 ? 18 : 20.1,
            source: plan,
            locator: `p. 1 · Quadra ${block} · face ${face} · ${street}`,
          }))
        : null,
    },
  };
});
const button = (p, name) => p.getByRole("button", { name, exact: true });
const saved = [];
const stage = ".im-map-stage";
const forbidden =
  /\.pdf|\.xlsx?|SHA-256|linha\s+\d|página|p\.\s*\d|\b[FGHIJN]\d{1,3}\b|Origem das medidas|Fontes e revisões|Referência do bloco|[0-9a-f]{40}|\bv\d+\b|Política do cadastro/i;
async function open(n, mobile = false, noWebGL = false) {
  const ctx = await newContext({
    commercialLots: lots,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 800 },
    reducedMotion: true,
    noWebGL,
  });
  const p = await ctx.newPage();
  let queries = 0;
  p.on("request", (req) => {
    if (req.url().includes("/rest/v1/")) queries++;
  });
  await p.addInitScript(() => localStorage.setItem("indumoveis:map-quality", "light"));
  await p.goto(baseURL + "/mapa?mapDiagnostics=1" + (n ? "&space=" + lots[n - 1].id : ""), {
    waitUntil: "domcontentloaded",
  });
  if (!noWebGL)
    await p.waitForFunction(
      () => window.__indumoveisMap?.readyAt && document.querySelector(".im-map-renderer.is-ready"),
      undefined,
      { timeout: 25000 },
    );
  await p
    .locator(stage + " .im-map-dimensions")
    .first()
    .waitFor({ state: "attached" });
  if (n) await p.locator(".im-map-detail h2").waitFor();
  await settled(p);
  const before = queries;
  const canvas = noWebGL
    ? null
    : await p
        .locator(stage + " canvas")
        .first()
        .elementHandle();
  return {
    p,
    check: async () => {
      assert.equal(queries, before, "A câmera não deve consultar o backend");
      if (canvas) assert(await canvas.evaluate((c) => c.isConnected), "O canvas foi substituído");
    },
  };
}
async function settled(p) {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}
async function mode(p, name) {
  if (await p.locator(".im-map-view-select").count()) {
    await p
      .locator(".im-map-view-select")
      .selectOption({ Superior: "top", Oblíqua: "front", "3D": "perspective" }[name]);
  } else await button(p, name).click();
  await settled(p);
}
async function capture(
  p,
  n,
  name,
  { panel = true, top = false, measured = true, plan = false } = {},
) {
  const lot = lots[n - 1];
  const sample = await p.evaluate(
    ({ id, plan }) => {
      const root = document.querySelector(".im-map-stage");
      const group = root.querySelector('[data-annotation="' + id + '"]');
      const rect = root.getBoundingClientRect();
      const bounds = (sel) => {
        const e = group?.querySelector(sel);
        if (!e || getComputedStyle(e).visibility === "hidden" || !e.getClientRects().length)
          return null;
        const r = e.getBoundingClientRect();
        return {
          text: e.textContent,
          x: r.x + r.width / 2 - rect.x,
          y: r.y + r.height / 2 - rect.y,
          w: r.width,
          h: r.height,
        };
      };
      const sheet = root.querySelector(".im-map-detail");
      for (const edge of group?.querySelectorAll("[data-dimension-lot]") ?? []) {
        const line = edge.querySelector("line.im-dimension-line");
        const stroke = getComputedStyle(line);
        if (
          (edge.dataset.axis === "side") !== (stroke.strokeDasharray !== "none") ||
          !edge.querySelector("path.im-dimension-line")?.getAttribute("d")
        )
          throw Error("Sem terminais ou traço de cota incorreto");
      }
      const panel = sheet?.getBoundingClientRect();
      const diag = window.__indumoveisMap;
      return {
        selected: group?.classList.contains("is-selected"),
        area: bounds("[data-area-lot]"),
        front: bounds('[data-axis="frontage"] text'),
        side: bounds('[data-axis="side"] text'),
        projected: plan ? null : diag.project(id, 0),
        sheet: sheet?.textContent,
        available:
          panel && panel.width > rect.width * 0.55
            ? [rect.width, panel.top - rect.top]
            : [panel ? panel.left - rect.left : rect.width, rect.height],
        pointer: group && getComputedStyle(group).pointerEvents,
        position: plan ? null : [...diag.position],
        target: plan ? null : [...diag.target],
      };
    },
    { id: lot.geometryId, plan },
  );
  await p.locator(stage).screenshot({ path: path.join(artifactDir, name + ".jpg"), quality: 95 });
  console.log(name, sample.area?.text, sample.front?.text, sample.side?.text);
  assert.equal(sample.selected, panel, name);
  assert.equal(sample.pointer, "none");
  if (panel) {
    assert.doesNotMatch(sample.sheet, forbidden);
    assert.equal(await p.locator(".im-map-detail h2").textContent(), "Lote " + n);
  } else assert.equal(sample.sheet, undefined);
  assert.equal(sample.area?.text, n + String(lot.areaM2) + " m²");
  if (sample.projected) {
    assert(
      Math.abs(sample.projected.x - sample.area.x) < 3 &&
        Math.abs(sample.projected.y - sample.area.y) < 5,
      "Área deve acompanhar o centro físico",
    );
  }
  if (measured) {
    assert.equal(sample.front?.text, "Frente · 11,3 m");
    assert.equal(sample.side?.text, n <= 28 ? "Lateral · 18 m" : "Lateral · 20,1 m");
    assert(sample.side.x < sample.area.x);
    if (top) {
      assert(n === 59 ? sample.front.y > sample.area.y : sample.front.y < sample.area.y);
    }
  } else assert(!sample.front && !sample.side);
  for (const r of [sample.area, sample.front, sample.side].filter(Boolean)) {
    assert(
      r.x - r.w / 2 > 0 &&
        r.y - r.h / 2 > 60 &&
        r.x + r.w / 2 < sample.available[0] &&
        r.y + r.h / 2 < sample.available[1],
      "O texto deve caber na área útil",
    );
  }
  saved.push(name);
  return sample;
}
async function desktop(n) {
  const { p, check } = await open(n);
  await mode(p, "Superior");
  const overhead = await capture(p, n, n + "-superior", {
    top: true,
    measured: n !== 14 && n !== 28,
  });
  if ([45, 59].includes(n)) {
    await mode(p, "Oblíqua");
    await capture(p, n, n + "-obliqua");
    await mode(p, "3D");
    await capture(p, n, n + "-3d");
    await check();
    await button(p, "Fechar ficha").click();
    await settled(p);
    await p.evaluate(
      ({ position, target }) => window.__indumoveisMap.setReferencePose(position, target),
      overhead,
    );
    await settled(p);
    const noSheet = await capture(p, n, n + "-sem-ficha", { panel: false, top: true });
    if (n === 45) {
      await button(p, "Aproximar").click();
      await settled(p);
      const zoomed = await capture(p, n, "45-zoom", { panel: false, top: true });
      assert(Math.abs(zoomed.front.y - noSheet.front.y) > 5);
      await check();
      const next = await p.locator('[data-area-lot="' + lots[45].geometryId + '"]').boundingBox();
      assert(next);
      await p.mouse.click(next.x + next.width / 2, next.y + next.height / 2);
      await settled(p);
      await capture(p, 46, "46-selecao", { top: true });
    } else {
      for (let i = 0; i < 5; i++) {
        await button(p, "Afastar").click();
        await settled(p);
      }
      await capture(p, n, "59-intermediario", { panel: false, measured: false });
      await check();
    }
  }
  await p.context().close();
}
try {
  for (const n of [45, 59, 17, 14, 28]) await desktop(n);
  for (const n of [59, 45]) {
    const { p, check } = await open(n, true);
    await mode(p, "Superior");
    await capture(p, n, n + "-celular", { top: true });
    await mode(p, "3D");
    await capture(p, n, n + "-celular-3d");
    await mode(p, "Oblíqua");
    await capture(p, n, n + "-celular-obliqua");
    await check();
    await p.context().close();
  }
  {
    const { p } = await open(59, false, true);
    await capture(p, 59, "59-planta", { plan: true, top: true });
    await p.context().close();
  }
  {
    const { p } = await open(null);
    await button(p, "Reenquadrar área Indumóveis").click();
    await settled(p);
    assert.equal(
      await p.locator("[data-annotation]:visible").count(),
      0,
      "A vista distante deve ficar livre de cotas e área",
    );
    await p
      .locator(stage)
      .screenshot({ path: path.join(artifactDir, "distante.jpg"), quality: 95 });
    await p.context().close();
  }
  assert.deepEqual(report.errors, []);
  console.log("OK", saved, report.conditions.rendererAssets);
} finally {
  await browser.close();
}
