import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import { loopback, checkRest, profiles, sign, db, assertSandbox, evidence } from "./isolated.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
await assertSandbox();
const api = await checkRest(),
  base = loopback(process.env.QA_APP).origin,
  users = profiles,
  out = evidence;
const stamp = Math.floor(Date.now() / 1000) + 86400;
const [{ id: ed }] = await db`select id from editions where is_active`;
export const stock =
  await db`select segment_key s, lot_code code,space_id id,geometry_id geometry,active_deal_id sale from commercial_lot_facts_v where edition_id=${ed}`;
export const external = stock.find((row) => row.s === "external" && row.code === "36");
const chromeOptions = {
  headless: true,
  executablePath: process.env.MAP_CHROMIUM_EXECUTABLE,
  args: ["--enable-gpu"],
};
export const launch = () => chromium.launch(chromeOptions);
export async function lab(browser, opts = {}) {
  const {
    width = 1470,
    height = 741,
    agent = 0,
    compact = false,
    reduce = true,
    clock = "2026-12-13T16:00:00-03:00",
    failure,
    empty = false,
    delay = 0,
    noWebGL = false,
    desktop = false,
    zoom = false,
  } = opts;
  const contextOptions = {
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    hasTouch: !desktop && width < 900,
    isMobile: !desktop && width < 600,
    reducedMotion: reduce ? "reduce" : "no-preference",
    serviceWorkers: "block",
  };
  // O zoom do Chrome precisa de um perfil próprio, descartado ao fechar o contexto.
  // A escala é definida no navegador, sem alterar o CSS da aplicação ou o perfil pessoal.
  const ctx = zoom
    ? await chromium.launchPersistentContext("", { ...chromeOptions, ...contextOptions })
    : await browser.newContext(contextOptions);
  if (zoom) {
    try {
      const settings = await ctx.newPage();
      await settings.goto("chrome://settings/appearance");
      await settings.locator("#zoomLevel").selectOption({ value: "2" });
      await settings.close();
    } catch (error) {
      await ctx.close();
      throw error;
    }
  }
  const errors = [],
    calls = [];
  const { id, email, full_name } = users[agent];
  const user = {
    id,
    email,
    full_name,
    aud: "authenticated",
    role: "authenticated",
    user_metadata: { full_name: users[agent].full_name },
    app_metadata: {},
  };
  const session = {
    user,
    access_token: sign(user.id),
    refresh_token: "lab",
    expires_at: stamp,
    expires_in: 86400,
    token_type: "bearer",
  };
  await ctx.addInitScript(
    ({ session, compact, base, noWebGL }) => {
      if (location.origin !== base) return;
      if (!localStorage.getItem("sb-127-auth-token"))
        localStorage.setItem("sb-127-auth-token", JSON.stringify(session));
      if (!localStorage.getItem("sidebar-compact"))
        localStorage.setItem("sidebar-compact", compact ? "1" : "0");
      if (noWebGL) {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          return kind.startsWith("webgl") ? null : get.call(this, kind, ...rest);
        };
      }
    },
    { session, compact, base, noWebGL },
  );
  let closing = false;
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (
      url.origin === base ||
      ["fonts.googleapis.com", "fonts.gstatic.com"].includes(url.hostname) ||
      ["blob:", "data:"].includes(url.protocol)
    )
      return route.continue();
    if (url.origin !== "http://127.0.0.1:55308") {
      errors.push("bloqueado " + url.hostname);
      return route.abort();
    }
    const path = url.pathname,
      key = path.split("/").at(-1),
      t = performance.now();
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "*",
      "access-control-allow-headers": "*",
      "content-type": "application/json",
    };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (path === "/auth/v1/user") return route.fulfill({ json: user, headers });
    if (path === "/auth/v1/logout") return route.fulfill({ status: 204, headers });
    if (!path.startsWith("/rest/v1/")) {
      errors.push(path);
      return route.abort();
    }
    if (failure === key)
      return route.fulfill({
        status: 503,
        headers,
        json: { code: "503", message: "Fonte temporariamente indisponível" },
      });
    if (empty && key === "activities") return route.fulfill({ headers, json: [] });
    if (delay && key === "get_commercial_sale") await new Promise((r) => setTimeout(r, delay));
    try {
      const result = await route.fetch({
        url: api + path.slice(8) + url.search,
        timeout: 12000,
        maxRedirects: 0,
      });
      calls.push({ key, status: result.status(), ms: Math.round(performance.now() - t) });
      if (!result.ok()) errors.push(key + " " + result.status());
      await route.fulfill({ response: result, headers: { ...result.headers(), ...headers } });
    } catch (e) {
      if (!closing) errors.push(e.message.slice(0, 95));
      await route.abort().catch(() => {});
    }
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  if (clock) await p.clock.setFixedTime(new Date(clock));
  const go = async (path) => {
    await p.goto(base + path, { waitUntil: "domcontentloaded" });
  };
  const snap = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(240);
    const path = out + "/" + name + ".png";
    if (!zoom) return p.screenshot({ path, animations: "disabled" });
    // O recorte do Playwright mistura pixels físicos e CSS ao rolar com zoom nativo.
    // Capturar diretamente a superfície visível, sem aplicar um segundo deslocamento.
    const session = await ctx.newCDPSession(p);
    try {
      const { data } = await session.send("Page.captureScreenshot", {
        captureBeyondViewport: false,
      });
      const bytes = Buffer.from(data, "base64");
      if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height)
        throw new Error("O Chrome mudou o enquadramento da captura ampliada");
      await writeFile(path, bytes);
    } finally {
      await session.detach();
    }
  };
  return {
    ctx,
    p,
    go,
    snap,
    errors,
    calls,
    close: async () => {
      closing = true;
      await ctx.close();
      if (errors.length) console.log("Falhas", errors.slice(0, 4));
    },
  };
}
