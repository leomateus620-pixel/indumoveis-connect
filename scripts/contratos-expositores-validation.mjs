/** Run against the local production build using MAP_BASE_URL. All commercial and Storage requests use fixtures. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { baseURL, browser, newContext, report } from "./commercial-map-browser-fixtures.mjs";

const output = path.resolve(
  process.env.DIRECTORY_ARTIFACT_DIR || "artifacts.local/contratos-expositores",
);
await mkdir(output, { recursive: true });
const edition = "22222222-2222-4222-8222-222222222222";
const previous = "55555555-5555-4555-8555-555555555555";
const areas = [
  "Pavilhão 12 — Móveis Seriados",
  "Pavilhão 13 — Salão de Imóveis",
  "Pavilhão 3 — Construção e Mobiliário",
  "Área externa — Indústria, comércio e serviços",
  "Pavilhão 8 — Fornecedores",
  "Pavilhão 1 — Mostra ARQ & Design",
];
const companies = [
  ["60000000-0000-4000-8000-000000000001", "Acordare", "Acordare Comércio de Móveis Ltda"],
  ["60000000-0000-4000-8000-000000000002", "AERO TOPOGRAFIA", "AERO SERVIÇOS DE TOPOGRAFIA LTDA"],
  ["60000000-0000-4000-8000-000000000003", "Bentec", "Sauer Grings e Cia Ltda"],
  ["60000000-0000-4000-8000-000000000007", "AP Automóveis", "Feltraco & Feltraco Ltda"],
  [
    "60000000-0000-4000-8000-000000000004",
    "Genermac",
    "Britzke & Santos Comércio e Locação de Geradores Ltda",
  ],
  ["33333333-3333-4333-8333-333333333333", "Ateliê de demonstração", "Ateliê de demonstração Ltda"],
].map(([id, trade_name, legal_name], i) => ({
  id,
  trade_name,
  legal_name,
  area_labels: [areas[i]],
  city: "Santa Rosa",
  state: "RS",
  module_count: 4,
  total_area: 48,
}));
const statuses = ["elaboracao", "elaboracao", "assinado", "emitido", "cancelado", "elaboracao"];
const contracts = companies.map((c, i) => ({
  id: "contrato-" + i,
  deal_id: "venda-" + i,
  edition_id: edition,
  company_id: c.id,
  companies: c,
  created_at: "2026-12-03T12:00:00Z",
  number: "DEMO-" + (i + 1),
  current_version: i < 2 ? 0 : 1,
  total_cents: 100000 * (i + 1),
  status: statuses[i],
  contract_versions: [],
  contract_spaces: Array.from({ length: i === 1 ? 24 : 4 }, (_, n) => ({
    space_id: "espaco-" + n,
    spaces: { code: "P13-" + (63 + n), area_m2: 12 },
  })),
}));

async function exercise(viewport, readonly = false) {
  const ctx = await newContext({ viewport, reducedMotion: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const history = [];
  let uploaded = false;
  try {
    await ctx.route("**/rest/v1/**", async (route) => {
      const url = new URL(route.request().url()),
        name = url.pathname.split("/").at(-1);
      const send = (json) =>
        route.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
      const id = url.searchParams.get("id")?.slice(3);
      const body = route.request().method() === "POST" ? route.request().postDataJSON() : {};
      switch (name) {
        case "editions":
          return send(
            [
              {
                id: edition,
                year: 2027,
                name: "Indumóveis 2027",
                is_active: true,
                timezone: "America/Sao_Paulo",
              },
              {
                id: previous,
                year: 2025,
                is_historical: true,
                is_active: false,
                name: "Indumóveis 2025",
              },
            ].filter((e) => !url.searchParams.has("is_active") || e.is_active),
          );
        case "user_roles":
          if (readonly) return send([{ role: "consulta" }]);
          break;
        case "role_permissions":
          if (readonly)
            return send(
              ["contratos", "empresas", "mapa"].map((module) => ({
                module,
                can_read: true,
                can_write: false,
              })),
            );
          break;
        case "contracts":
          return send(id ? contracts.find((c) => c.id === id) : contracts);
        case "company_exhibitors_v":
          return send(companies);
        case "get_company_participation": {
          const company = companies.find((c) => c.id === body.p_company_id);
          return send({
            company,
            contacts: [],
            participation: { edition_id: body.p_edition_id, snapshot_locked: false },
            occupations: [
              {
                area_label: company.area_labels[0],
                module_codes: ["63", "64", "65", "66"],
                area_total: 48,
              },
            ],
          });
        }
        case "get_commercial_details":
          return send({
            lots: [],
            events: [],
            totals: null,
            sales: contracts.slice(0, 2).map((c) => ({
              id: c.deal_id,
              documentState:
                c.id === contracts[1].id && uploaded ? "document_review" : "pending_document",
            })),
          });
        case "get_guided_sale":
          return send({
            dealId: body.p_deal_id,
            editionId: edition,
            origin: "historical",
            status: "contratada",
            quote: { lots: [] },
            company: { tradeName: "AERO TOPOGRAFIA" },
            attachments: uploaded ? [{ id: "arquivo", name: "contrato.pdf" }] : [],
          });
        case "search_documents":
          return send({
            rows:
              uploaded && body.p_entity_id === "contrato-1"
                ? [
                    {
                      id: "arquivo",
                      root_id: "arquivo",
                      name: "contrato.pdf",
                      display_name: "contrato.pdf",
                      mime_type: "application/pdf",
                      version: 1,
                      category: "contrato",
                      created_at: "2026-12-03",
                    },
                  ]
                : [],
            total: uploaded ? 1 : 0,
          });
        case "get_commercial_sale":
          return send({
            id: "venda-1",
            companyName: "AERO TOPOGRAFIA",
            lots: [],
            fees: {},
            documentState: uploaded ? "document_review" : "pending_document",
            contractNumber: "DEMO-2",
            areaM2: 288,
          });
        case "get_contract_pricing_terms":
          return send(null);
        case "begin_guided_sale_attachment":
          assert.equal(body.p_edition_id, edition);
          history.push(name);
          return send({ id: "arquivo", storage_path: "teste/contrato.pdf", status: "pendente" });
        case "attach_guided_sale_contract":
          assert.deepEqual(body, { p_deal_id: "venda-1", p_attachment_id: "arquivo" });
          history.push(name);
          uploaded = true;
          return send(null);
        default:
          if (url.pathname.includes("/rpc/") && name !== "ensure_profile") return send(null);
      }
      return route.fallback();
    });
    await ctx.route("**/storage/v1/object/documents/**", (route) => {
      history.push("storage");
      return route.fulfill({ json: { Key: "teste/contrato.pdf" } });
    });
    await p.goto(baseURL + "/contratos");
    await p.getByRole("heading", { name: "Contratos", exact: true }).waitFor();
    const clip = p.getByRole("button", { name: "Anexar contrato de AERO TOPOGRAFIA", exact: true });
    const record = p.getByRole("link", { name: "Abrir contrato DEMO-2 de AERO TOPOGRAFIA" });
    await record.waitFor();
    if (readonly) {
      assert.equal(await clip.count(), 0);
      return;
    }
    await clip.waitFor();
    assert.equal(await p.getByRole("navigation", { name: "Localização" }).count(), 0);
    for (const status of ["Emitido", "Assinado", "Cancelado", "Em elaboração"]) {
      await p.getByRole("button", { name: status, exact: true }).click();
      assert.equal(
        await p.locator("article.contract-entry").count(),
        status === "Em elaboração" ? 3 : 1,
      );
    }
    await p.getByRole("button", { name: "Todos", exact: true }).click();
    const search = p.getByRole("searchbox", { name: "Buscar por empresa ou número" });
    await search.fill("aero servicos");
    assert.equal(await p.locator("article.contract-entry").count(), 1);
    await search.fill("DEMO-2");
    await record.waitFor();
    await search.fill("");
    const shot = async (slug) => {
      await p.evaluate(async () => {
        document.activeElement?.blur();
        window.scrollTo({ top: 0, behavior: "instant" });
        await document.fonts.ready;
        await Promise.all(
          [...document.querySelectorAll(".company-logo")].map((img) => img.decode()),
        );
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden", timeout: 10000 });
      const side = await p.locator(".internal-app > aside").boundingBox();
      const left = side ? Math.ceil(side.x + side.width) : 0;
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.screenshot({
        animations: "disabled",
        clip: { x: left, y: 0, width: viewport.width - left, height: viewport.height },
        path: path.join(output, slug + "-" + viewport.width + ".png"),
      });
    };
    await shot("contratos");
    await clip.click();
    await p.getByRole("dialog", { name: "Anexar contrato" }).waitFor();
    await p.getByLabel("Anexar contrato em PDF").setInputFiles({
      name: "teste.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("texto"),
    });
    await p.getByRole("button", { name: "Anexar PDF", exact: true }).click();
    await p.getByText("Anexe um PDF válido.").first().waitFor();
    await p.getByRole("button", { name: /remover|trocar/i }).click();
    await p.getByLabel("Anexar contrato em PDF").setInputFiles({
      name: "contrato.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
    });
    await p.getByRole("button", { name: "Anexar PDF", exact: true }).click();
    await p.getByText("Em conferência", { exact: true }).waitFor();
    assert.deepEqual(history, [
      "begin_guided_sale_attachment",
      "storage",
      "attach_guided_sale_contract",
    ]);
    await record.click();
    await p.getByRole("heading", { name: "AERO TOPOGRAFIA", exact: true }).waitFor();
    await p.locator(".contract-lot-groups summary").click();
    assert.equal(await p.locator(".contract-lot-groups a:visible").count(), 24);
    await p.locator(".contract-lot-groups summary").click();
    await shot("contrato");
    await p.goto(baseURL + "/empresas");
    await p.getByRole("button", { name: "Pavilhão 13", exact: true }).waitFor();
    await p.getByRole("button", { name: "Pavilhão 13", exact: true }).click();
    await p.waitForURL("**/*area=*");
    const card = p.getByRole("article", { name: "AERO TOPOGRAFIA" });
    await card.waitFor();
    assert.equal(await p.locator("article.company-card").count(), 1);
    await p.getByRole("button", { name: "Todas", exact: true }).click();
    await p.getByRole("article", { name: "Bentec" }).waitFor();
    assert.equal(await p.locator("article.company-card img").count(), 5);
    await shot("empresas");
    await card.getByRole("button", { name: /Expandir dados/ }).click();
    await card.getByRole("link", { name: "Ficha completa" }).click();
    await p.locator(".company-profile h1").waitFor();
    await shot("empresa");
    await p.getByRole("combobox").selectOption(previous);
    await p.waitForURL("**/*edition=" + previous + "*");
    assert.equal(await p.locator(".company-profile img").count(), 0);
  } finally {
    await ctx.close();
  }
}
try {
  await exercise({ width: 1440, height: 900 });
  await exercise({ width: 390, height: 844 });
  await exercise({ width: 1100, height: 800 }, true);
  assert.deepEqual(report.errors, []);
  console.log("Contratos e expositores verificados em desktop, celular e leitura restrita.");
} finally {
  await browser.close();
}
