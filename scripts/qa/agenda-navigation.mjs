import assert from "node:assert/strict";
import { lab, launch } from "./browser.mjs";
import { db, report } from "./isolated.mjs";

const browser = await launch(),
  steps = [];
function pass(test) {
  steps.push(test);
  console.log(test);
  report("navegacao-agenda", steps);
}
const button = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" });
const url = (p, key) => new URL(p.url()).searchParams.get(key);
async function scenario(opts, fn) {
  const ctx = await lab(browser, opts);
  try {
    await fn(ctx);
    assert.deepEqual(ctx.errors, []);
  } catch (e) {
    await ctx.snap("falha-navegacao");
    throw e;
  } finally {
    await ctx.close();
  }
}
const phone = { width: 390, height: 844 };
try {
  await scenario({ empty: true }, async ({ p, go, snap }) => {
    await go("/agenda?day=2027-01-31");
    const create = button(p, "Nova atividade");
    await p.getByText("A edição ainda não tem eventos").waitFor();
    await button(p, "Painel").click();
    await p.getByText("A edição ainda não tem eventos").waitFor();
    await button(p, "Calendário").click();
    await p.locator(".agenda-calendar").waitFor();
    await button(p, /Escolher mês/).press("Enter");
    assert.equal(await p.locator(".agenda-months button").count(), 12);
    await p.getByLabel("Ano", { exact: true }).fill("2028");
    await p.getByLabel("Ano", { exact: true }).press("Enter");
    await p.keyboard.press("ArrowRight");
    await p.locator(".agenda-months button:focus").filter({ hasText: /Fev/i }).waitFor();
    await snap("seletor-meses");
    await p.keyboard.press("Enter");
    await p.waitForURL((u) => u.searchParams.get("day") === "2028-02-29");
    assert.equal(url(p, "view"), "calendar");
    const day = p.locator(".agenda-calendar button[aria-pressed=true]");
    assert.equal(await day.locator("span").innerText(), "29");
    await day.press("ArrowLeft");
    await p.keyboard.press("Enter");
    await p.waitForURL((u) => u.searchParams.get("day") === "2028-02-28");
    await create.click();
    await p.locator("#activity-title:focus").waitFor();
    assert.equal((await p.locator("#activity-start").inputValue()).slice(0, 10), "2028-02-28");
    const dialog = p.getByRole("dialog");
    const visited = new Set();
    for (const direction of ["Tab", "Shift+Tab"]) {
      for (let i = 0; i < 30; i++) {
        await p.keyboard.press(direction);
        const focus = await dialog.evaluate((el) => ({
          inside: el.contains(document.activeElement),
          control: [...el.querySelectorAll("*")].indexOf(document.activeElement),
        }));
        assert.ok(focus.inside, "O foco deve continuar no editor");
        visited.add(focus.control);
      }
    }
    assert.ok(visited.size > 8, "Os controles devem estar acessíveis por teclado");
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await create.and(p.locator(":focus")).waitFor({ timeout: 2000 });
    pass(
      "Editor · Tab e Shift+Tab contidos em 60 movimentos, Escape devolve o foco ao botão de origem",
    );
    await button(p, "Hoje").click();
    await p.waitForURL((u) => u.searchParams.get("day") === "2026-12-13");
    pass("Vazia · três visões, ano digitado, setas, 31/01 → 29/02, criar no dia e Hoje");
  });
  await scenario({}, async ({ p, go, snap }) => {
    await go("/agenda?month=2026-11&status=aberta&view=calendar&q=planta");
    await p.locator(".agenda-calendar").waitFor();
    await button(p, /Escolher mês/).click();
    await button(p, /Próximo período com eventos/).click();
    await p.waitForURL((u) => u.searchParams.get("day") === "2026-12-14");
    assert.deepEqual(
      ["view", "q", "status"].map((k) => url(p, k)),
      ["calendar", "planta", "aberta"],
    );
    await button(p, "Limpar busca").click();
    const day = p.locator(".agenda-calendar button[aria-pressed=true]");
    await day.locator("em").filter({ hasText: "+1" }).click();
    assert.equal(await p.locator(".agenda-timeline section:first-child .agenda-event").count(), 3);
    assert.equal(
      await p.locator(".agenda-timeline section").filter({ hasText: "Sem data · 1" }).count(),
      1,
    );
    const item = button(p, "Conferência da planta e circulação");
    await item.press("Enter");
    const context = p.locator(".agenda-context");
    await context.waitFor();
    assert.equal(await p.getByRole("dialog").count(), 0);
    assert.match(await context.innerText(), /Bruno Lima/);
    await snap("calendario-detalhe");
    await item.press("Escape");
    await context.waitFor({ state: "hidden" });
    assert.ok(await item.evaluate((el) => el === document.activeElement));
    await item.click();
    await button(p, "Ver detalhes").click();
    await p.getByRole("dialog").waitFor();
    assert.ok(url(p, "activity"));
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await button(p, "Linha do tempo").click();
    await button(p, "Semana").click();
    assert.equal(url(p, "range"), "week");
    await p.locator(".agenda-event").nth(8).waitFor();
    assert.equal(await p.locator(".agenda-event").count(), 9);
    await button(p, "Mês completo").click();
    await button(p, "Confirmar transportes").waitFor();
    pass("Próximo período com filtros, +1, Enter, Escape, detalhes, semana e tarefa sem data");
  });
  await scenario(phone, async ({ p, go, snap }) => {
    await go("/agenda?day=2026-12-14");
    await p.locator(".agenda-event").first().waitFor();
    await button(p, "Nova atividade").tap();
    const field = (id) => p.locator("#activity-" + id);
    await field("title").fill("Roteiro de apoio");
    await field("duration").fill("90");
    assert.equal(await field("end").inputValue(), "2026-12-14T10:30");
    await field("end").fill("2026-12-14T08:59");
    await p.locator("#activity-time-error").waitFor();
    assert.ok(await button(p, "Salvar").isDisabled());
    assert.equal(await field("end").getAttribute("aria-describedby"), "activity-time-error");
    await field("end").fill("2026-12-14T10:00");
    await p.getByRole("checkbox", { name: "Dia inteiro" }).click();
    assert.equal(await field("start").getAttribute("type"), "date");
    await button(p, "Sem data").tap();
    assert.equal(await field("start").inputValue(), "");
    await button(p, "Amanhã").tap();
    await field("related-type").selectOption("company");
    const search = p.getByLabel("Buscar vínculo por nome ou código");
    await search.fill("Estrada");
    await p
      .locator(".activity-editor__origin")
      .getByRole("button", { name: /Estrada Veículos/ })
      .click();
    await p
      .locator(".activity-editor__origin-value")
      .filter({ hasText: "Estrada Veículos" })
      .waitFor();
    assert.doesNotMatch(
      await p.getByRole("dialog").innerText(),
      /identificador|[\da-f]{8}-[\da-f]{4}-/i,
    );
    assert.ok(await button(p, "Salvar").isEnabled());
    await snap("vinculo-por-nome");
    await p.setViewportSize({ width: 390, height: 490 });
    const footer = await button(p, "Salvar").boundingBox();
    assert.ok(footer && footer.y >= 0 && footer.y + footer.height <= 490);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
    await button(p, "Voltar").click();
    pass(
      "Celular · duração, validação, dia inteiro, tarefa sem data, vínculo por nome e rodapé em 390 × 490",
    );
  });
  await scenario({ agent: 3 }, async ({ p, go, calls }) => {
    await go("/agenda?day=2026-12-14");
    await button(p, "Abertura dos portões técnicos").waitFor();
    assert.equal(await button(p, "Nova atividade").count(), 0);
    assert.equal(await button(p, "Configurar categorias e comissões").count(), 0);
    assert.ok(!calls.some((c) => c.key === "installments"));
    pass("Consulta · sem gestão, gravação ou requisição financeira");
  });
  await scenario({}, async ({ p, go, snap }) => {
    let down = true;
    await p.route("**/rest/v1/inspections?*", async (route) => {
      if (!down || route.request().method() !== "GET") return route.fallback();
      return route.fulfill({
        status: 503,
        json: { message: "Fonte temporariamente indisponível" },
        headers: { "access-control-allow-origin": "*" },
      });
    });
    await go("/agenda?day=2026-12-14");
    await button(p, "Tentar novamente").first().waitFor({ timeout: 17000 });
    await p
      .locator(".agenda-week")
      .getByText(/parciais|parcial/i)
      .first()
      .waitFor();
    await button(p, "Abertura dos portões técnicos").waitFor();
    await snap("falha-vistorias");
    down = false;
    await button(p, "Tentar novamente").first().click();
    await p.getByText(/Fonte temporariamente/).waitFor({ state: "hidden" });
    await p
      .locator(".agenda-week")
      .getByText(/parciais|parcial/i)
      .first()
      .waitFor({ state: "hidden" });
    pass("Falha de vistorias · mantém dados autorizados, informa parcialidade e recupera a fonte");
  });
} finally {
  await browser.close();
  await db.end();
}
