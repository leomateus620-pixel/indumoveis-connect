import assert from "node:assert/strict";
import { lab, launch } from "./browser.mjs";
import { db, report } from "./isolated.mjs";

const b = await launch();
const steps = [];
function pass(caseName, info = {}) {
  console.log(caseName, info);
  steps.push({ caseName, ...info });
  report("dashboard-fluxos", steps);
}
const main = await lab(b);
const { p, go, errors, calls, snap } = main;
const order = () => p.locator("#cd-segment-filter");
const text = async (t, scope = p) => scope.getByText(t, { exact: true }).first().waitFor();
const result = () => p.locator(".cd-results-meta");
const button = (label, scope = p) =>
  scope.getByRole("button", { name: label, exact: typeof label === "string" });
const tab = (name) => p.getByRole("tab", { name });
const closed = () => p.getByRole("dialog").waitFor({ state: "hidden" });
const url = (key) => new URL(p.url()).searchParams.get(key);
try {
  await go("/dashboard-comercial");
  await text("398 vendidos de 566");
  await text(/665\.476,32/);
  assert.equal(await p.locator(".cd-matrix button").count(), 8);
  await p.getByLabel("Ordenar segmentos").selectOption("disponibilidade");
  assert.match(await p.locator(".cd-matrix button").first().innerText(), /Pavilhão 3/);
  await p.locator(".cd-matrix button").first().press("Enter");
  await text("78 vendidos de 142");
  await text(/102\.540,00/);
  await text("14 vendas", p.locator(".cd-indicators"));
  await button(/Disponíveis/, p.locator(".cd-indicators")).click();
  await text("64 disponíveis de 142");
  assert.equal(await p.locator("#cd-results-title:focus").count(), 1);
  assert.equal(url("situacao"), "disponivel");
  const link = p.url();
  pass("P3 · filtro só no explorador", { sold: 78, total: 142, available: 64, focus: true });
  await snap("p3-64");
  await button("Próxima").click();
  await text("26–50 de 64");
  const first = p.locator(".cd-lots table tbody button").first();
  const code = await first.innerText();
  await first.click();
  await p.getByRole("dialog").waitFor();
  assert.ok(url("lote"));
  await p.keyboard.press("Escape");
  await closed();
  await text("26–50 de 64");
  assert.equal(await first.innerText(), code);
  assert.equal(await first.evaluate((el) => el === document.activeElement), true);
  const input = p.getByPlaceholder("Código, segmento ou expositor");
  await input.fill("23");
  await text("1–1 de 1");
  await first.click();
  await p.getByRole("dialog").waitFor();
  await p.goBack();
  await closed();
  assert.equal(await input.inputValue(), "23");
  await button("Limpar filtros").click();
  await text("142 unidades de 142");
  await p.goBack();
  await text("64 disponíveis de 142");
  await go(new URL(link).pathname + new URL(link).search);
  await text("64 disponíveis de 142");
  await text("78 vendidos de 142");
  pass("Unidades · página, foco, busca, histórico e link direto");
  await order().selectOption("");
  await text("398 vendidos de 566");
  for (const [label, n] of [
    [/3 sem metragem/, 3],
    [/27 sem preço de tabela/, 27],
    [/15 disponíveis sem preço/, 15],
    [/12 com esquina/, 12],
  ]) {
    await button(label, p.locator(".cd-page > .cd-quality")).click();
    await result()
      .getByText(new RegExp("^" + n + " .* de 566"))
      .first()
      .waitFor();
    const rows = await p.locator(".cd-lots table tbody tr").count();
    assert.equal(rows, Math.min(n, 25));
  }
  pass("Pendências · IDs da lista conferidos no verificador transacional", {
    area: 3,
    price: 27,
    availablePrice: 15,
    corner: 12,
  });
  await tab(/Vendas/).click();
  await text("1–12 de 68");
  await button("Próxima").click();
  await text("13–24 de 68");
  const sale = p.locator(".cd-sale-row").first();
  const name = await sale.innerText();
  await sale.click();
  await p.getByRole("dialog").waitFor();
  await p.locator(".commercial-sale-fields").waitFor();
  assert.ok(url("venda"));
  await p.keyboard.press("Escape");
  await closed();
  await text("13–24 de 68");
  assert.equal(await sale.innerText(), name);
  const find = p.getByPlaceholder("Empresa, referência ou código");
  await find.fill("p3-90");
  await text("1–1 de 1");
  assert.match(await sale.innerText(), /934\/2027/);
  await sale.click();
  await text(/5\.410,00/, p.getByRole("dialog"));
  await p.goBack();
  await closed();
  assert.equal(await find.inputValue(), "p3-90");
  await find.fill("924/2027");
  await text("1–1 de 1");
  assert.match(await sale.innerText(), /7\.315,28/);
  await find.fill("horizonte industria");
  await text("1–1 de 1");
  await find.clear();
  await p.getByLabel("Ordenar vendas").selectOption("maior");
  const prices = await p.locator(".cd-sale-row .cd-value strong").allTextContents();
  const asCents = prices.map((s) => Number(s.replace(/\D/g, "")));
  assert.equal(asCents.length, 12);
  assert.deepEqual(
    asCents,
    [...asCents].sort((a, b) => b - a),
  );
  pass("Vendas · página, código, referência, nome sem acento, ordem e retorno", {
    queries: calls.filter((c) => c.key === "get_reconciled_sale").length,
  });
  await button("Ver vendas importadas").click();
  await p.locator(".cd-import-toggle[aria-pressed=true]").waitFor();
  await tab(/Conciliação/).click();
  await p.locator(".cd-import-review summary").click();
  await p.locator(".cd-import-review li,.cd-import-review p:not([role=status])").first().waitFor();
  pass("Pendências de importação da edição");
  await order().selectOption("p14");
  await text("Sem inventário comercial confirmado", p.locator(".cd-no-inventory"));
  assert.equal(await p.locator(".cd-indicators").count(), 0);
  pass("P14 · sem percentual inventado");
  assert.deepEqual(errors, []);
  const phone = await lab(b, { width: 390, height: 844 });
  try {
    await phone.go("/dashboard-comercial");
    const toggle = button("Contagens", phone.p);
    const segment = phone.p.locator(".cd-matrix-row").filter({ hasText: "Pavilhão 3" });
    await toggle.tap();
    const counts = segment.locator(".cd-breakdown");
    await counts.waitFor();
    assert.equal(await counts.locator("b").count(), 5);
    assert.match(await counts.innerText(), /64 de 142/);
    assert.equal(await phone.p.locator(".cd-breakdown:visible").count(), 7);
    assert.equal(await phone.p.evaluate(() => document.documentElement.scrollWidth), 390);
    await segment.scrollIntoViewIfNeeded();
    await phone.snap("contagens-celular");
    await toggle.tap();
    await counts.waitFor({ state: "hidden" });
    await segment.tap();
    await text("78 vendidos de 142", phone.p);
    assert.deepEqual(phone.errors, []);
    pass("Toque · cinco situações por linha, sete bases válidas e abertura de segmento");
  } finally {
    await phone.close();
  }
  const user = await lab(b, { agent: 3 });
  try {
    await user.go("/dashboard-comercial");
    await user.p.getByText("Acesso não permitido").first().waitFor();
    assert.equal(
      user.calls.some((c) => c.key.startsWith("get_commercial_")),
      false,
    );
    assert.equal(await user.p.locator(".cd-page").count(), 0);
    pass("Consulta · acesso negado sem consultar indicadores");
  } finally {
    await user.close();
  }
} catch (e) {
  await snap("erro-dashboard");
  console.error(
    "Etapa",
    steps.length,
    p.url(),
    await result()
      .innerText({ timeout: 200 })
      .catch(() => ""),
  );
  throw e;
} finally {
  await main.close();
  await b.close();
  await db.end();
}
