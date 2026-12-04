import assert from "node:assert/strict";
import { stripTypeScriptTypes } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { browser, baseURL, artifactDir } from "./commercial-map-browser-fixtures.mjs";
import { lab } from "./mapa-vendas-fixtures.mjs";

const source = stripTypeScriptTypes(
  await readFile("src/features/commercial-map/urbanReference.ts", "utf8"),
);
const { sceneToReferenceCoordinate } = await import(
  "data:text/javascript;base64," + Buffer.from(source).toString("base64")
);
const { p, ctx } = await lab({ noWebGL: true });
await ctx.grantPermissions(["geolocation"], { origin: new URL(baseURL).origin });
async function move(x, z) {
  const [longitude, latitude] = sceneToReferenceCoordinate([x, z]);
  await ctx.setGeolocation({ longitude, latitude, accuracy: 2 });
}
await ctx.addInitScript(() => {
  const geo = navigator.geolocation;
  const watch = geo.watchPosition.bind(geo),
    clear = geo.clearWatch.bind(geo);
  const handles = new Set();
  window.watchCount = () => handles.size;
  geo.watchPosition = (...args) => {
    const id = watch(...args);
    handles.add(id);
    return id;
  };
  geo.clearWatch = (id) => {
    handles.delete(id);
    clear(id);
  };
});
try {
  await move(93, 36);
  await p.goto(baseURL + "/mapa?pavilhao=8");
  await p.locator(".im-map-stage[data-representation='2d']").waitFor();
  assert.equal(await p.evaluate(() => window.watchCount()), 0);
  await p.getByRole("button", { name: "Navegar pelo parque", exact: true }).click();
  await p.getByRole("button", { name: "Minha localização", exact: true }).click();
  const person = p.locator(".im-walking-plan-position");
  const signal = (state) => p.locator(".im-walking-signal[data-signal='" + state + "']");
  await signal("tracking").waitFor();
  await person.waitFor();
  const point = () => person.evaluate((node) => node.parentElement.getAttribute("transform"));
  const original = await point();
  await ctx.setGeolocation(null);
  await signal("stale").waitFor();
  assert.equal(await point(), original);
  assert(
    await signal("stale")
      .textContent()
      .then((text) => text.includes("Última posição")),
  );
  await p.screenshot({ path: path.join(artifactDir, "gps-ultimo-ponto.jpg"), quality: 85 });
  await p.waitForTimeout(12_500);
  await move(103, 42);
  await signal("tracking").waitFor();
  assert.notEqual(await point(), original);
  await p.getByRole("button", { name: "Acesso Interno" }).click();
  await p.locator(".is-pavilion-8 [data-environment='07']").waitFor();
  assert.equal(await p.evaluate(() => window.watchCount()), 1);
  await move(105, 42);
  await p.getByRole("button", { name: "Voltar ao parque", exact: true }).click();
  await signal("tracking").waitFor();
  assert.equal(await p.evaluate(() => window.watchCount()), 1);
  await p.reload();
  await signal("tracking").waitFor();
  assert.equal(await p.evaluate(() => window.watchCount()), 1);
  await p.getByRole("button", { name: "Sair da navegação" }).click();
  await p.waitForFunction(() => window.watchCount() === 0);
  assert.equal(await person.count(), 0);
  await p.reload();
  await p.locator(".im-map-stage[data-representation='2d']").waitFor();
  assert.equal(await p.evaluate(() => window.watchCount()), 0);
  await writeFile(
    path.join(artifactDir, "localizacao.json"),
    JSON.stringify(
      {
        route: "/mapa",
        browser: browser.version(),
        source: "API Geolocation do Chromium com sensor emulado via Playwright",
        watchBeforeOptIn: 0,
        retainedPointOnSignalLoss: true,
        movedAfterReacquisition: true,
        watchesDuringInterior: 1,
        watchesAfterReturn: 1,
        resumedAfterReloadWithPermission: true,
        watchesAfterCloseAndReload: 0,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(
    "Rota e sinal no momento da falha",
    new URL(p.url()).pathname,
    await p.locator(".im-walking-signal").allTextContents(),
    await p.evaluate(() => window.watchCount()),
  );
  throw error;
} finally {
  await browser.close();
}
