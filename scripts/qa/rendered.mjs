// A prova transacional diz o que chegou às APIs. Esta percorre as páginas e
// valida o que de fato foi renderizado em tabela e planta, sem instrumentar o app.
import assert from "node:assert/strict";
import { lab, launch } from "./browser.mjs";
import { db, A, report } from "./isolated.mjs";
import { diffById } from "./commercial-compare.mjs";

const browser = await launch();
const ctx = await lab(browser, { noWebGL: true });
const { p, go, errors } = ctx;
const proof = { views: [], exceptions: [] };
const compare = (view, expected, actual) => {
  const diff = diffById(expected, actual);
  proof.views.push({
    view,
    expected: expected.length,
    rendered: actual.length,
    discrepancies: Object.values(diff).flat().length,
  });
  if (Object.values(diff).some((l) => l.length)) proof.exceptions.push({ view, ...diff });
  console.log(view, expected.length, actual.length, Object.values(diff).flat().length);
};
const state = (v) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(" ", "_");
const number = (s) =>
  s
    .replaceAll(".", "")
    .replace(",", ".")
    .replace(/[^\d.-]/g, "");
const price = (s) =>
  s.startsWith("R") ? Math.round(Number(number(s.split("\n")[0])) * 100) : null;
try {
  const [{ details, overview }] = await db.begin(
    "isolation level repeatable read read only",
    async (t) => {
      await t`select set_config('request.jwt.claim.sub',${A},true)`;
      await t.unsafe("set local role authenticated");
      return t`select get_commercial_details(id,null) details,get_commercial_overview(id) overview from editions where is_active`;
    },
  );
  const source = details.lots;
  await go("/dashboard-comercial?aba=unidades");
  const rows = p.locator(".cd-lots table tbody tr");
  await rows.first().waitFor();
  const shown = [];
  for (let offset = 0; offset < source.length; offset += 25) {
    await p
      .locator(".cd-lots .cd-results-meta")
      .filter({ hasText: `${offset + 1}–` })
      .waitFor();
    const items = await rows.evaluateAll((list) =>
      list.map((row) => ({
        id: row.querySelector('[id^="item-"]').id.slice(5),
        cells: [...row.cells].map((c) => c.innerText.trim()),
      })),
    );
    for (const { id, cells } of items) {
      const [label, where, area, value, status] = cells;
      shown.push({
        id,
        code: label.split(/\s+/).at(-1),
        segmentKey: overview.segments.find((s) => s.label === where)?.key,
        status: state(status),
        areaM2: area.includes("m²") ? Number(number(area)) : null,
        grossCents: price(value),
      });
    }
    if (offset + 25 < source.length)
      await p.getByRole("button", { name: "Próxima", exact: true }).click();
  }
  compare(
    "Lista · 25 por página",
    source.map(({ id, code, segmentKey, status, areaM2, grossCents }) => ({
      id,
      code,
      segmentKey,
      status,
      areaM2,
      grossCents,
    })),
    shown,
  );
  const panels = await p.locator(".cd-matrix button").evaluateAll((nodes) =>
    nodes.map((n) => ({
      id: n.querySelector("strong").textContent,
      den: n.querySelector(".cd-fraction")?.textContent.trim().split("/")[1].trim().split(" ")[0],
      sold: +n.querySelector(".cd-fraction b")?.textContent || 0,
      available: +n.querySelector(".cd-available b")?.textContent || 0,
      empty: n.querySelector(".cd-missing")?.textContent,
    })),
  );
  compare(
    "Matriz",
    overview.segments.map((s) => ({
      id: s.label,
      total: s.total,
      sold: s.sold,
      available: s.available,
      empty: s.total ? undefined : "Sem inventário comercial confirmado",
    })),
    panels.map(({ den, ...s }) => ({ ...s, total: +den || 0 })),
  );
  await p.getByRole("tab", { name: /Vendas/ }).click();
  const sales = [];
  for (let offset = 0; offset < details.sales.length; offset += 12) {
    await p
      .locator(".cd-sale-list .cd-results-meta")
      .filter({ hasText: `${offset + 1}–` })
      .waitFor();
    const rows = await p.locator(".cd-sale-row").evaluateAll((nodes) =>
      nodes.map((n) => ({
        companyName: n.querySelector("strong").innerText,
        reference: n.querySelector("small").innerText.split(" · ")[0],
        total: n.querySelector(".cd-value strong").innerText,
        lotCount: parseInt(n.children[1].innerText, 10),
      })),
    );
    for (const { companyName, reference, total, lotCount } of rows) {
      const id = details.sales.find(
        (s) => s.contractNumber === reference && s.companyName === companyName,
      )?.id;
      sales.push({ id, contractCents: price(total), lotCount });
    }
    if (offset + 12 < details.sales.length)
      await p.getByRole("button", { name: "Próxima", exact: true }).click();
  }
  compare(
    "Vendas · 12 por página",
    details.sales.map(({ id, contractCents, lotCount }) => ({ id, contractCents, lotCount })),
    sales,
  );
  for (const n of [1, 3, 8, 12, 13]) {
    const segment = source.filter((l) => l.segmentKey === "p" + n);
    await go("/mapa/pavilhoes/" + n + "/interior");
    if (n === 3) await p.getByRole("button", { name: "Planta", exact: true }).click();
    const env = p.locator(
      n === 3 ? ".p3-plan-view [data-environment]" : ".arq-plan [data-commercial-status]",
    );
    await env.first().waitFor();
    await p.locator(".arq-stock-loading").waitFor({ state: "hidden" });
    await p.waitForFunction(
      () => !!document.querySelector("[data-environment] [aria-description]"),
    );
    const drawing = await env.evaluateAll((nodes) =>
      nodes.map((n) => ({
        code: n.getAttribute("data-environment"),
        status:
          n.getAttribute("data-commercial-status") ??
          n.querySelector("[aria-description]")?.getAttribute("aria-description") ??
          "",
      })),
    );
    compare(
      "Planta P" + n,
      segment.map(({ id, code, status }) => ({ id, code, status })),
      drawing.map(({ code, status }) => ({
        id: segment.find((l) => l.code === code)?.id,
        code,
        status: state(status),
      })),
    );
  }
  await go("/mapa");
  await p
    .locator(".im-map-svg:visible .im-map-lot[data-entity]")
    .first()
    .waitFor({ timeout: 20000 });
  await p.waitForFunction(() => !!document.querySelector(".im-map-lot[aria-label*='vendido']"));
  const outdoors = await p
    .locator(".im-map-svg:visible .im-map-lot[data-entity]")
    .evaluateAll((nodes) =>
      nodes.map((n) => ({
        geometryId: n.getAttribute("data-entity"),
        status: n.getAttribute("aria-label")?.split(", ").at(-1),
      })),
    );
  compare(
    "Mapa 2D · Área externa e Salão",
    source
      .filter((l) => l.geometryId)
      .map(({ id, geometryId, status }) => ({ id, geometryId, status })),
    outdoors.map(({ geometryId, status }) => ({
      id: source.find((l) => l.geometryId === geometryId)?.id,
      geometryId,
      status: state(status),
    })),
  );
  const labels = await p
    .locator(".im-map-svg:visible .im-map-lot[data-label-entity]")
    .evaluateAll((nodes) =>
      nodes.map((n) => ({
        id: n.getAttribute("data-label-entity"),
        sold: !!n.querySelector("[data-sold-lot-check]"),
      })),
    );
  compare(
    "Etiquetas externas",
    source
      .filter((l) => l.geometryId)
      .map(({ geometryId, status }) => ({ id: geometryId, sold: status === "vendido" })),
    labels,
  );
  assert.deepEqual(errors, []);
  assert.equal(proof.exceptions.length, 0, "Diferenças na tela. Consulte a evidência privada.");
} finally {
  report("telas-privada", proof);
  report("telas", proof.views);
  await ctx.close();
  await browser.close();
  await db.end();
}
