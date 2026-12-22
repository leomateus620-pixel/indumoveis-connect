import { readFile } from "node:fs/promises";
import { newContext } from "./commercial-map-browser-fixtures.mjs";
const stock = JSON.parse(await readFile("docs/validation/mapa-vendas/estoque-teste.json", "utf8"));
const plans = {};
for (const n of [1, 3, 8, 12, 13]) {
  const plan = JSON.parse(
    await readFile(
      "src/features/pavilion-interior/" + (n === 1 ? "plan" : "pavilion" + n) + ".generated.json",
      "utf8",
    ),
  );
  plans[n] = {
    ...plan,
    editionId: "22222222-2222-4222-8222-222222222222",
    databasePlanId: "plan-" + n,
    revisionId: "rev-" + n,
  };
}
const lots = Object.entries(stock).flatMap(([segmentKey, groups]) =>
  Object.entries(groups).flatMap(([group, codes]) =>
    codes.map((code) => {
      const environment = plans[Number(segmentKey.slice(1))]?.environments.find(
        (e) => Number(e.code) === Number(code),
      );
      const sold = /^\d+$/.test(group);
      return {
        id: segmentKey + "-" + code,
        segmentKey,
        code,
        environmentId: environment?.id ?? null,
        geometryId: environment ? null : "indumoveis:external:lot:" + code,
        // Exercise the current expandable technical details in the mobile map test.
        cornerState: !environment && Number(code) === 42 ? "regular" : null,
        areaM2: environment?.declaredAreaM2 ?? null,
        pricingState: "no_tariff",
        status: sold ? "vendido" : group,
        saleGroupKey: sold ? group : null,
        deal: sold ? { id: "group-" + group, status: "contratada" } : null,
      };
    }),
  ),
);
export async function lab(options = {}) {
  const ctx = await newContext({
    commercialLots: lots,
    viewport: { width: 1440, height: 900 },
    ...options,
  });
  await ctx.route("**/rest/v1/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      key = url.pathname.split("/").at(-1);
    const args = req.method() === "POST" ? req.postDataJSON() : {};
    const n = args?.p_pavilion_number ?? url.searchParams.get("pavilion_number")?.slice(3),
      plan = plans[n];
    const values = {
      get_pavilion_interior: plan,
      pavilion_plan_revisions: plan ? { id: plan.revisionId, revision: plan.revision } : null,
      get_pavilion_interior_commercial: {},
      get_commercial_sale: null,
      get_external_corner_review: null,
      get_map_lots: lots.filter((l) => !args?.p_segment || l.segmentKey === args.p_segment),
    };
    if (key in values) return route.fulfill({ json: values[key] });
    return route.fallback();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(16000);
  return { p, ctx };
}
