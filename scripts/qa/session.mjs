// Teste destrutivo SOMENTE no clone identificado. Troca de edição sempre revertida.
import assert from "node:assert/strict";
import { launch, lab, external } from "./browser.mjs";
import { db, report, A, D, sign, profiles, assertSandbox, checkRest } from "./isolated.mjs";
await assertSandbox();
const [{ ed }] = await db`select id ed from editions where is_active and year=2027`;
assert(ed);
const browser = await launch();
const steps = [];
function pass(test) {
  console.log(test);
  steps.push(test);
  report("sessao", steps);
}
const button = (p, name) => p.getByRole("button", { name, exact: true });
const newEdition = "Ensaio de troca de edição";
const unique = "Confirmação sob filtro " + Date.now();
const edition = async (id) =>
  db.begin(async (t) => {
    await t`update editions set is_active=false where is_active`;
    const changed = await t`update editions set is_active=true where id=${id} returning id`;
    assert.equal(changed.length, 1);
  });
const failShot = async (ctx, fn) => {
  try {
    await fn(ctx);
    assert.deepEqual(ctx.errors, []);
  } catch (e) {
    await ctx.snap("falha-sessao");
    throw e;
  } finally {
    await ctx.close();
  }
};
try {
  await failShot(await lab(browser, {}), async ({ p, go, snap, calls }) => {
    await go("/agenda?q=buscasemresultado");
    await p.getByText("Nenhum resultado para estes filtros").waitFor();
    await button(p, "Nova atividade").click();
    await p.locator("#activity-title").fill(unique);
    await button(p, "Amanhã").click();
    const keys = [];
    let fail = true;
    await p.route(/\/rest\/v1\/rpc\/save_activity(?:_v2)?$/, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      keys.push(route.request().postDataJSON().p_idempotency_key);
      if (fail) {
        fail = false;
        return route.fulfill({
          status: 409,
          json: { message: "Conferir e reenviar o formulário" },
          headers: { "access-control-allow-origin": "*" },
        });
      }
      await new Promise((done) => setTimeout(done, 200));
      return route.fallback();
    });
    await button(p, "Salvar").click();
    await p.locator(".activity-editor__error").waitFor();
    assert.equal(await p.locator("#activity-title").inputValue(), unique);
    await button(p, "Salvar").evaluate((button) => {
      button.click();
      button.click();
    });
    await button(p, "Ver atividade").waitFor();
    assert.ok(keys.length === 2 && keys[0] && keys[0] === keys[1]);
    assert.equal(new URL(p.url()).searchParams.get("q"), "buscasemresultado");
    await button(p, "Ver atividade").click();
    await p.getByRole("dialog", { name: unique }).waitFor();
    const [{ id }] = await db`select id from activities where title=${unique} and created_by=${A}`;
    assert.equal(new URL(p.url()).searchParams.get("activity"), id);
    assert.equal(
      calls.filter((e) => ["save_activity", "save_activity_v2"].includes(e.key)).length,
      1,
    );
    pass("Reenvio após erro, mesma chave, clique duplo e atividade fora da busca");
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await p.locator('a[href^="/dashboard-comercial"]').first().click();
    await p.getByText("398 vendidos de 566").waitFor();
    const [{ other }] =
      await db`insert into editions(name,year,starts_on,ends_on,is_active) values(${newEdition},2098,'2098-02-01','2098-02-10',false) returning id other`;
    assert.notEqual(other, ed);
    await edition(other);
    try {
      await p.locator('a[href^="/agenda"]').first().click();
      await p.getByText(newEdition, { exact: true }).first().waitFor();
      await p.getByText("A edição ainda não tem eventos").waitFor();
      assert.doesNotMatch(
        await p.locator("body").innerText(),
        /Conferência da planta|Confirmação sob filtro/,
      );
      await p.locator('a[href^="/dashboard-comercial"]').first().click();
      await p.locator(".cd-no-inventory").waitFor();
      assert.doesNotMatch(await p.locator("body").innerText(), /665.476|78 vendidos|398 vendidos/);
      await snap("outra-edicao");
    } finally {
      await edition(ed);
      await db`delete from editions where id=${other} and not is_active and name=${newEdition}`;
    }
    await p.locator('a[href^="/agenda"]').first().click();
    await button(p, "Conferência da planta e circulação").waitFor();
    pass("Troca de edição ativa e retorno na mesma aba, sem transportar métricas e compromissos");
  });
  await failShot(await lab(browser, { noWebGL: true }), async ({ p, ctx, go, calls, snap }) => {
    const localDevice = "test-device-change-session";
    const registered = await fetch((await checkRest()) + "/rpc/register_push_device", {
      method: "POST",
      headers: { Authorization: "Bearer " + sign(A), "content-type": "application/json" },
      body: JSON.stringify({
        p_token: localDevice,
        p_platform: "desktop",
        p_user_agent: "Chrome de teste",
      }),
    });
    assert.equal(registered.ok, true);
    const deviceId = await registered.json();
    await ctx.grantPermissions(["notifications"], { origin: process.env.QA_APP });
    await go("/mapa?space=" + external.id);
    await p.evaluate((token) => {
      localStorage.setItem("indumoveis.push.token", token);
      window.dispatchEvent(new Event("indumoveis:push-registration"));
    }, localDevice);
    await p
      .locator(".im-unit-total")
      .getByText(/7\.315,28/)
      .waitFor();
    const token = sign(D);
    const user = {
      ...profiles[3],
      aud: "authenticated",
      role: "authenticated",
      user_metadata: { full_name: profiles[3].full_name },
      app_metadata: {},
    };
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "*",
      "access-control-allow-headers": "*",
    };
    await p.route("**/auth/v1/**", async (route) => {
      const req = route.request(),
        path = new URL(req.url()).pathname;
      if (req.method() === "OPTIONS") return route.fallback();
      if (path === "/auth/v1/user" && req.headers().authorization === "Bearer " + token)
        return route.fulfill({ json: user, headers });
      if (path === "/auth/v1/token") {
        assert.equal(req.postDataJSON().email, profiles[3].email);
        return route.fulfill({
          headers,
          json: {
            user,
            access_token: token,
            refresh_token: "somente-local",
            expires_in: 86400,
            token_type: "bearer",
          },
        });
      }
      return route.fallback();
    });
    await button(p, "Sair").click();
    await p.locator("#auth-email").fill(profiles[3].email);
    assert.equal(await p.evaluate(() => localStorage.getItem("indumoveis.push.token")), null);
    assert.equal(
      (await db`select revoked_at is not null as revoked from push_devices where id=${deviceId}`)[0]
        .revoked,
      true,
    );
    pass("A saída remove a assinatura local e revoga o aparelho antes de trocar de conta");
    await p.locator("#auth-password").fill("somente-no-simulador");
    await p.locator('button[type="submit"]').click();
    await p.locator('a[href^="/agenda"]').first().waitFor({ timeout: 16000 });
    const from = calls.length;
    await p.locator('a[href^="/agenda"]').first().click();
    await button(p, "Conferência da planta e circulação").waitFor();
    assert.equal(await button(p, "Nova atividade").count(), 0);
    assert.equal(await p.locator('a[href^="/dashboard-comercial"]').count(), 0);
    await p.locator('a[href="/mapa"]').first().click();
    await p
      .locator(".im-map-svg:visible .im-map-lot[data-entity]")
      .first()
      .waitFor({ timeout: 16000 });
    await p.goBack();
    await p.goBack();
    await p.goBack();
    if (new URL(p.url()).pathname !== "/mapa") await go("/mapa?space=" + external.id);
    await p
      .locator(".im-unit:visible")
      .getByText(/454 m²/)
      .waitFor({ timeout: 14000 });
    assert.doesNotMatch(
      await p.locator(".im-unit:visible").innerHTML(),
      /R\$|Estrada Veículos|924\/2027/,
    );
    assert.ok(
      !calls
        .slice(from)
        .some((e) =>
          ["get_commercial_details", "get_reconciled_sale", "get_commercial_overview"].includes(
            e.key,
          ),
        ),
    );
    await snap("troca-conta");
    pass(
      "Sair e entrar como consulta em sessão simulada, mesmo navegador e mesma unidade sem valor, referência ou empresa",
    );
  });
} finally {
  await db`delete from activities where title=${unique} and created_by=${A}`;
  await browser.close();
  await db.end();
}
