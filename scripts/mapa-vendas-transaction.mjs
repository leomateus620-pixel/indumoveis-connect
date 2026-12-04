// Exercises the application's real RPCs in one disposable PostgreSQL transaction.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

export async function verifyCollectiveSale(databaseUrl, lab, baseURL) {
  assert(
    ["127.0.0.1", "localhost", "[::1]"].includes(new URL(databaseUrl).hostname),
    "Use a disposable local database",
  );
  const db = postgres(databaseUrl, { max: 1 });
  const rolledBack = new Error("Completed fixture");
  let evidence;
  try {
    await db.begin(async (tx) => {
      const [{ id: ed }] = await tx`select id from public.editions where is_active`;
      const admin = randomUUID();
      await tx`insert into public.user_roles(user_id, role) values(${admin},'admin')`;
      await tx`select set_config('request.jwt.claim.sub',${admin},true), set_config('request.jwt.claim.role','authenticated',true)`;
      const readLots = async (segment) =>
        (await tx`select public.get_map_lots(${ed},${segment}) value`)[0].value;
      const overview = async () =>
        (await tx`select public.get_commercial_overview(${ed}) value`)[0].value;
      const initial = await readLots("p12");
      const members = initial.filter((l) => ["2", "3"].includes(l.code));
      assert.equal(members.length, 2);
      assert(members.every((l) => l.status === "disponivel"));
      const ids = members.map((l) => l.id);
      const segmentSold = async () => (await overview()).segments.find((s) => s.key === "p12").sold;
      const before = await segmentSold();
      const { p, ctx } = await lab();
      let refreshedOverview = before;
      await ctx.route("**/rpc/get_commercial_details", async (r) => {
        const segment = r.request().postDataJSON().p_segment ?? null;
        const [{ data }] = await tx`select public.get_commercial_details(${ed},${segment}) data`;
        await r.fulfill({ json: data });
      });
      await ctx.route("**/rpc/get_map_lots", async (r) =>
        r.fulfill({ json: await readLots(r.request().postDataJSON().p_segment ?? null) }),
      );
      await ctx.route("**/rpc/get_commercial_overview", async (r) => {
        const data = await overview();
        refreshedOverview = data.segments.find((s) => s.key === "p12").sold;
        await r.fulfill({ json: data });
      });
      try {
        await p.goto(baseURL + "/mapa?pavilhao=12&mapDiagnostics=1");
        await p.locator(".im-map-stage[data-representation=ready]").waitFor();
        await p.evaluate(() => (window.parkCanvas = document.querySelector("[data-map-canvas]")));
        const enter = async () => {
          await p.getByRole("button", { name: "Acesso Interno" }).click();
          await p.locator("[data-environment='3'][data-commercial-status]").waitFor();
        };
        const back = async () => {
          await p.getByRole("button", { name: "Voltar ao parque", exact: true }).click();
          await p.locator(".im-map-stage[data-representation=ready]").waitFor();
        };
        await enter();
        assert.equal(
          await p.locator("[data-environment='3']").getAttribute("data-commercial-status"),
          "disponivel",
        );
        const [{ today }] = await tx`select current_date::text today`;
        const payment = {
          method: "pix",
          mode: "a_vista",
          installmentCount: 1,
          intervalMonths: 1,
          firstDueOn: today,
        };
        const [{ quote }] =
          await tx`select public.preview_guided_sale(${ed},${ids}::uuid[],'{}',${tx.json(payment)}) quote`;
        const [{ file }] =
          await tx`select public.begin_guided_sale_attachment(${ed},'teste.pdf','application/pdf',42,${randomUUID()}) file`;
        await tx`insert into storage.objects(bucket_id,name,metadata) values('documents',${file.storage_path},'{"mimetype":"application/pdf","size":42}')`;
        const buyer = {
          legal_name: "Empresa de teste",
          trade_name: "Empresa",
          tax_id: "11222333000181",
          representative_name: "Pessoa de teste",
          email: "qa@example.invalid",
        };
        const [{ sale }] =
          await tx`select public.save_guided_sale(${ed},${ids}::uuid[],'{}',${tx.json(payment)},${quote.quoteFingerprint},null,${tx.json(buyer)},${randomUUID()},'Assinatura de teste.',${file.id}) sale`;
        await back();
        await p
          .waitForResponse((r) => r.url().endsWith("/get_commercial_overview") && r.ok(), {
            timeout: 2000,
          })
          .catch(() => {});
        assert.equal(refreshedOverview, before + 2);
        assert(
          await p.evaluate(() => window.parkCanvas === document.querySelector("[data-map-canvas]")),
        );
        await enter();
        for (const lot of members)
          await p
            .locator(`[data-environment="${lot.code}"][data-commercial-status="vendido"]`)
            .waitFor();
        const after = (await readLots("p12")).filter((l) => ids.includes(l.id));
        assert(after[0].saleGroupKey && after[0].saleGroupKey === after[1].saleGroupKey);
        const [{ details }] = await tx`select public.get_commercial_details(${ed},'p12') details`;
        assert.equal(
          details.lots.filter((l) => ids.includes(l.id) && l.status === "vendido").length,
          2,
        );
        const dashboard = await ctx.newPage();
        await dashboard.goto(baseURL + "/dashboard-comercial?segmento=p12");
        await dashboard
          .getByRole("button", { name: "Vendidos " + (before + 2), exact: true })
          .waitFor();
        await dashboard.close();
        const viewer = randomUUID();
        await tx`insert into public.user_roles(user_id,role) values(${viewer},'consulta')`;
        await tx`select set_config('request.jwt.claim.sub',${viewer},true)`;
        await tx`set local role authenticated`;
        const masked = (await readLots("p12")).filter((l) => ids.includes(l.id));
        assert.equal(masked.length, 2);
        assert(
          masked.every(
            (l) =>
              l.status === "vendido" &&
              l.saleGroupKey === after[0].saleGroupKey &&
              l.deal === null &&
              !("grossCents" in l) &&
              !("tariffCents" in l),
          ),
        );
        await tx`reset role`;
        await tx`select set_config('request.jwt.claim.sub',${admin},true)`;
        await tx`select public.set_contract_status(${sale.contractId},'cancelado','Cancelamento de teste')`;
        await back();
        await enter();
        for (const lot of members)
          await p
            .locator(`[data-environment="${lot.code}"][data-commercial-status="disponivel"]`)
            .waitFor();
        assert.equal(await segmentSold(), before);
        await back();
        const dashboardAction = p.getByRole("button", { name: "Ver na dashboard comercial" });
        if (!(await dashboardAction.isVisible()))
          await p.getByRole("button", { name: "Mais detalhes", exact: true }).click();
        await dashboardAction.click();
        await p.waitForURL("**/dashboard-comercial*");
        await p.waitForFunction(
          () =>
            document.querySelector("[data-map-canvas]") === null &&
            window.__indumoveisMap.activeContexts === 0,
        );
        evidence = {
          segment: "p12",
          members: members.map((l) => l.code),
          soldBefore: before,
          soldAfter: before + 2,
          soldAfterCancellation: before,
          dashboardMembers: 2,
          viewerSawStatusAndGroupOnly: true,
          sameCanvas: true,
        };
      } finally {
        await ctx.close();
      }
      throw rolledBack;
    });
  } catch (error) {
    if (error !== rolledBack) throw error;
  } finally {
    await db.end();
  }
  return evidence;
}
