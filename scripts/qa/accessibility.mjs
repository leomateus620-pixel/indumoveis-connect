import assert from "node:assert/strict";
import { launch, lab, external } from "./browser.mjs";
import { db, report as save } from "./isolated.mjs";
const phase = process.env.PHASE ?? "after";
const b = await launch(),
  log = [];
const before = phase === "before";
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
