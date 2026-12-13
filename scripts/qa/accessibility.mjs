import assert from "node:assert/strict";
import { launch, lab, external } from "./browser.mjs";
import { db, report as save } from "./isolated.mjs";
const phase = process.env.PHASE ?? "after";
const b = await launch(),
  log = [];
const before = phase === "before";
// O axe pode ignorar um único dígito, gradientes ou texto sobre placas SVG.
// Compor as camadas da amostra em sRGB inclui a transparência do contador.
function sampleContrast(view) {
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  function light(...colors) {
    canvas.clearRect(0, 0, 1, 1);
    for (const color of colors) {
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
    }
    const [r, g, b, alpha] = canvas.getImageData(0, 0, 1, 1).data;
    if (alpha !== 255) throw Error("Fundo incompleto para medição");
    const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
  }
  const samples = {};
  function measure(label, ink, ...layers) {
    const a = light(...layers);
    const b = light(...layers, ink);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    samples[label] = Math.min(samples[label] ?? Infinity, ratio);
  }
  if (view === "agenda" || view === "calendario") {
    const badge = document.querySelector('.agenda-seven button[aria-pressed="true"] small');
    const style = getComputedStyle(badge);
    measure(
      "dia",
      style.color,
      getComputedStyle(badge.parentElement).backgroundColor,
      style.backgroundColor,
    );
  }
  if (view === "dashboard") {
    const tile = document.querySelector(".cd-contract");
    const stops = getComputedStyle(tile).backgroundImage.match(/rgb\([^)]+\)/g);
    for (const stop of stops) {
      for (const node of tile.querySelectorAll("span, strong, b"))
        measure("valor e composição", getComputedStyle(node).color, stop);
    }
  }
  if (view === "p3" || view === "p8") {
    for (const group of document.querySelectorAll("g[data-environment]")) {
      const face = group.querySelector(view === "p3" ? ".p3-plan-lot" : ".arq-p8-plate-face");
      if (!face) continue;
      measure(
        "códigos",
        getComputedStyle(group.querySelector("text")).fill,
        getComputedStyle(face).fill,
      );
    }
  }
  return Object.fromEntries(
    Object.entries(samples).map(([key, value]) => [key, Number(value.toFixed(3))]),
  );
}

const check = async (p, name, w) => {
  if (!(await p.evaluate(() => !!window.axe)))
    await p.addScriptTag({
      path:
        process.env.QA_AXE_PATH ??
        import.meta.resolve("axe-core/axe.min.js").replace("file://", ""),
    });
  const res = await p.evaluate(async () => {
    const { violations, incomplete, passes } = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
    return {
      issues: violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        n: v.nodes.length,
        example: v.nodes
          .slice(0, 6)
          .map((n) => ({ el: n.target.join(" "), why: n.failureSummary })),
      })),
      passes: passes.length,
      review: incomplete.map((x) => x.id),
    };
  });
  console.log(w, name, res.passes, ...res.issues.map((r) => r.id + " x" + r.n));
  if (!before) {
    res.contrast = await p.evaluate(sampleContrast, name);
    if (["agenda", "calendario", "dashboard", "p3", "p8"].includes(name))
      assert.ok(Object.keys(res.contrast).length, name);
    for (const [label, contrast] of Object.entries(res.contrast))
      assert.ok(contrast >= 4.5, name + " · " + label + " — " + contrast);
    assert.ok(!res.review.includes("aria-prohibited-attr"), name);
  }
  log.push({ name, w, ...res });
  save(process.env.LABEL ?? "acessibilidade", log);
};
try {
  for (const [width, height] of [
    [1470, 741],
    [390, 844],
  ]) {
    const { p, go, close } = await lab(b, { width, height, compact: false });
    const btn = (name) => p.getByRole("button", { name, exact: true });
    try {
      if (!process.env.ONLY || process.env.ONLY.includes("agenda")) {
        await go("/agenda?day=2026-12-14");
        await btn("Nova atividade").waitFor();
        await p.waitForTimeout(830);
        await check(p, "agenda", width);
        await btn("Calendário").click();
        await p.waitForTimeout(380);
        await check(p, "calendario", width);
        await btn("Nova atividade").click();
        await p.getByRole("dialog").waitFor();
        await p.waitForTimeout(450);
        await check(p, "editor", width);
      }
      if (!process.env.ONLY || process.env.ONLY.includes("dashboard")) {
        await go("/dashboard-comercial");
        await p
          .getByText(/665\.476,32/)
          .first()
          .waitFor();
        await p.waitForTimeout(350);
        await check(p, "dashboard", width);
        if (!before) {
          await p.getByRole("tab", { name: /Unidades/ }).click();
          await p.waitForTimeout(360);
          await check(p, "unidades", width);
        }
      }
      if (!process.env.ONLY || process.env.ONLY.includes("mapa")) {
        await go("/mapa/pavilhoes/3/interior?lote=90");
        await btn("Planta").click();
        await p.locator(".p3-panel h2").first().waitFor();
        await p.waitForTimeout(600);
        await check(p, "p3", width);
        await go("/mapa/pavilhoes/8/interior?lote=03");
        await p.locator(".arq-sidebar h2").first().waitFor();
        await p.waitForTimeout(650);
        await check(p, "p8", width);
        await go("/mapa?space=" + external.id);
        await p.locator(".im-map-detail").waitFor();
        await p.waitForTimeout(1600);
        await check(p, "externo", width);
      }
    } finally {
      await close();
    }
  }
} finally {
  await b.close();
  await db.end();
}

if (!before)
  assert.deepEqual(
    log.flatMap((x) => x.issues),
    [],
  );
