/** Run against an opt-in local build (VITE_ARRIVAL_PREVIEW=1), using intercepted data.
 * ARRIVAL_TASK=controls | drive | video | frames | baseline | production. ARRIVAL_WIDTH=1366 | 390 | 844.
 */
import assert from "node:assert/strict";
import { mkdir, writeFile, appendFile } from "node:fs/promises";
import {
  browser,
  baseURL,
  artifactDir,
  newContext,
  report,
} from "./commercial-map-browser-fixtures.mjs";

assert(["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname));
const width = Number(process.env.ARRIVAL_WIDTH || 1366);
const task = process.env.ARRIVAL_TASK || "controls";
const viewport = {
  width,
  height: width === 390 ? 844 : width === 844 ? 390 : Math.round((width * 9) / 16),
};
const mobile = width < 900;
const dir = artifactDir + "/" + task + "-" + width;
await mkdir(dir, { recursive: true });
const c = await newContext({ viewport, reducedMotion: task === "frames" || mobile });
const p = await c.newPage();
const warm = process.env.ARRIVAL_LIGHTING === "warm";
if (warm) await p.addInitScript(() => localStorage.setItem("indumoveis:map-lighting", "warm"));
const records = { viewport, task, conditions: report.conditions };
const write = () =>
  writeFile(
    dir + "/result.json",
    JSON.stringify({ ...records, errors: report.errors }, null, 2) + "\n",
  );
p.setDefaultTimeout(35000);
const screen = async (id) => {
  await p.screenshot({ path: dir + "/" + id + ".png" });
};
const phase = (name) => p.waitForSelector('[data-phase="' + name + '"]');
const button = (name) => p.getByRole("button", { name, exact: typeof name === "string" });
const click = (name) => button(name).click();
const stats = () => p.evaluate(() => window.__indumoveisMap.arrival.stats());
const info = () =>
  p.evaluate(() => {
    const d = window.__indumoveisMap;
    const {
      instance,
      frames,
      createdContexts,
      activeContexts,
      activeLoops,
      drawCalls,
      triangles,
      geometries,
      textures,
      programs,
      textureBytes,
      tier,
      position,
      target,
      contextLosses,
      optionalFailures,
    } = d;
    const canvas = document.querySelector(".im-map-renderer canvas");
    const gl = canvas?.getContext("webgl2"),
      ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return {
      instance,
      frames,
      createdContexts,
      activeContexts,
      activeLoops,
      drawCalls,
      triangles,
      geometries,
      textures,
      programs,
      textureBytes,
      tier,
      position,
      target,
      contextLosses,
      optionalFailures,
      renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
    };
  });
let bytes = 0;
const resources = [];
p.on("requestfinished", async (r) => {
  try {
    const n = (await r.sizes()).responseBodySize;
    bytes += n;
    resources.push([r.url().split("/").at(-1), n]);
  } catch {
    /* cancelled module */
  }
});
p.on("console", (m) => {
  if (/invalid_operation|WebGLProgram|preparar a chegada/i.test(m.text()))
    console.error(m.text().slice(0, 350));
});
async function open(round = 0) {
  const start = Date.now();
  await click("Chegar à Indumóveis");
  await phase("overview");
  if (!round) {
    records.preparationMs = Date.now() - start;
    await screen("overview");
  }
  if (task === "controls" && !round) {
    await click("Explorar trajeto");
    await phase("explore");
    await screen("explore");
  }
  const t = Date.now();
  await click("Dirigir até o Portão 3");
  if (task === "controls" && !mobile && round) await click("Pular transição");
  await phase("driving");
  await p.waitForFunction(() => window.__indumoveisMap.arrival?.stats().detail > 0);
  if (!round) {
    records.transitionMs = Date.now() - t;
    records.beforeDrive = await stats();
    records.additionalBytes = bytes - records.initial.bytes;
    await screen("start");
  }
}
async function controls() {
  const cycles = (records.cycles = []);
  for (let round = 0; round < (mobile ? 1 : 5); round++) {
    await open(round);
    if (!round) {
      if (mobile) {
        const client = await c.newCDPSession(p);
        const points = [];
        const touch = (type) =>
          client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
        const hit = async (name, id) => {
          const { x, y, width, height } = await button(name).boundingBox();
          assert(width >= 44 && height >= 44);
          points.push({ x: x + width * 0.5, y: y + height * 0.5, id });
          await touch("touchStart");
        };
        await hit("Acelerar", 0);
        await hit("Esterçar", 1);
        points.push({ x: width / 2, y: viewport.height * 0.48, id: 2 });
        await touch("touchStart");
        points[1].x += 24;
        points[2].x += 65;
        await touch("touchMove");
        await p.waitForFunction(() => window.__indumoveisMap.arrival.stats().keys.look > 0.4);
        records.multi = await stats();
        assert(records.multi.keys.gas && records.multi.keys.turn > 0.15);
        points.length = 0;
        await touch("touchCancel");
        await p.waitForFunction(() =>
          Object.values(window.__indumoveisMap.arrival.stats().keys).every((v) => !v),
        );
        await hit("Frear", 0);
        assert((await stats()).keys.brake);
        points.length = 0;
        await touch("touchEnd");
      }
      for (let i = 1; i <= 5; i++) {
        if (mobile) await click(/Alternar câmera/);
        else await p.keyboard.press("c");
        assert.equal((await stats()).camera, i % 5);
        await screen("view-" + i);
      }
      await p.keyboard.down("w");
      await p.waitForFunction(() => window.__indumoveisMap.arrival.stats().s > 16);
      await p.keyboard.up("w");
      await p.keyboard.down("s");
      await p.waitForFunction(() => window.__indumoveisMap.arrival.stats().speed === 0);
      await p.keyboard.up("s");
      const before = await stats();
      await click("Pausar");
      await phase("paused");
      await screen("pause");
      await click("Explorar do alto");
      await phase("orbit");
      await p.mouse.move(width * 0.56, viewport.height * 0.43);
      await p.mouse.down();
      await p.mouse.move(width * 0.44, viewport.height * 0.53, { steps: 10 });
      await p.mouse.up();
      await p.mouse.wheel(0, -110);
      await p.waitForTimeout(450);
      await screen("orbit");
      await click("Retomar");
      assert.equal((await stats()).s, before.s);
      await p.keyboard.press("Escape");
      await click(/Direção assistida/);
      await click("Retomar");
      assert.equal((await stats()).assisted, false);
      await p.keyboard.down("d");
      await p.keyboard.down("w");
      await p.waitForFunction(() => window.__indumoveisMap.arrival.stats().blocked);
      await p.keyboard.up("d");
      await p.keyboard.up("w");
      await click("Voltar à via");
      assert.equal((await stats()).blocked, false);
      await p.keyboard.down("w");
      await p.evaluate(() => window.dispatchEvent(new Event("blur")));
      await p.keyboard.up("w");
      await phase("paused");
      assert(!(await stats()).keys.gas);
      await click("Reiniciar");
      await phase("driving");
      assert.equal((await stats()).s, 0);
    }
    await p.keyboard.press("p");
    await click("Voltar ao mapa");
    await p.waitForSelector(".ar", { state: "detached" });
    await p.waitForTimeout(610);
    const d = await info();
    cycles.push(d);
    await write();
    assert.equal(d.createdContexts, 1);
    assert.equal(d.instance, records.initial.instance);
    assert(!d.contextLosses);
  }
  const last = cycles.at(-1);
  assert(last.geometries <= cycles[0].geometries + 2 && last.textures <= cycles[0].textures + 2);
  for (const key of ["position", "target"])
    assert(
      last[key].every((x, i) => Math.abs(x - records.initial[key][i]) < 0.03),
      "restore " + key,
    );
  await screen("restored");
}
async function frames() {
  await p.addStyleTag({ content: ".ar{visibility:hidden!important}" });
  const s = records.beforeDrive;
  const stations = new Set([0, 1249, s.length]);
  for (let i = 0; i <= s.length; i += 5) {
    if (
      i % 20 === 0 ||
      i <= 40 ||
      (i >= 125 && i <= 450) ||
      (i >= 1100 && i <= 1390) ||
      i > s.length - 85
    )
      stations.add(i);
  }
  async function shoot(value, view, id) {
    await p.evaluate(
      async ([m, v]) => {
        const d = window.__indumoveisMap;
        const before = d.frames;
        d.arrival.inspect(m, v);
        do {
          await new Promise(requestAnimationFrame);
        } while (d.frames <= before);
      },
      [value, view],
    );
    await p
      .locator(".im-map-renderer canvas")
      .screenshot({ path: dir + "/" + id + ".jpg", quality: 91 });
  }
  for (const value of stations)
    await shoot(value, 0, "m" + String(Math.round(value)).padStart(4, "0"));
  records.stations = [...stations].sort((a, b) => a - b);
  records.views = [
    0, 38, 145, 203, 290, 443, 565, 720, 897, 1015, 1180, 1256, 1287, 1311, 1350, 1445, 1590, 1680,
    1713,
  ];
  for (const value of records.views)
    for (const v of [1, 2, 3, 4, 5])
      await shoot(value, v, "v" + v + "-" + String(value).padStart(4, "0"));
  // Depth artifacts can be invisible from the road. Include exact stations
  // around the Rua Fenasoja crossing and a full sweep in aerial mode.
  records.overhead = [
    ...new Set([...records.stations.filter((s) => s % 20 === 0), 1674, 1687, s.length]),
  ].sort((a, b) => a - b);
  for (const value of records.overhead)
    await shoot(value, 4, "a" + String(Math.round(value)).padStart(4, "0"));
  await p.evaluate(() => window.__indumoveisMap.arrival.inspect(null, 0));
}
async function drive() {
  const file = dir + "/percurso.webm";
  if (task === "video") {
    await writeFile(file, "");
    await p.exposeFunction("saveVideo", (b) => appendFile(file, Buffer.from(b, "base64")));
    await p.evaluate(() => {
      const canvas = document.querySelector(".im-map-renderer canvas");
      const recorder = new MediaRecorder(canvas.captureStream(30), {
        mimeType: "video/webm;codecs=vp9",
        videoBitsPerSecond: 8000000,
      });
      let saved = Promise.resolve();
      recorder.ondataavailable = (e) => {
        saved = saved.then(
          () =>
            new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = async () => {
                await window.saveVideo(reader.result.split(",")[1]);
                resolve();
              };
              reader.readAsDataURL(e.data);
            }),
        );
      };
      window.stopVideo = () =>
        new Promise((resolve) => {
          recorder.onstop = () => saved.then(resolve);
          recorder.stop();
        });
      recorder.start(1200);
    });
  }
  await p.evaluate(() => {
    const d = window.__indumoveisMap,
      samples = (window.samples = []);
    let frame = -1;
    function collect(now) {
      const a = d.arrival.stats();
      if (frame !== d.frames)
        samples.push([
          now,
          a.s,
          d.drawCalls,
          d.triangles,
          d.textureBytes,
          d.geometries,
          a.pass,
          a.speed,
          a.detail,
        ]);
      frame = d.frames;
      if (!a.blocked && a.phase === "driving") requestAnimationFrame(collect);
    }
    requestAnimationFrame(collect);
  });
  await p.keyboard.down("w");
  await p.waitForFunction(
    () => {
      const a = window.__indumoveisMap.arrival.stats();
      return a.phase === "arrived" || a.blocked;
    },
    null,
    { timeout: 280000, polling: 350 },
  );
  await p.keyboard.up("w");
  if (task === "video") await p.evaluate(() => window.stopVideo());
  records.end = await stats();
  const rows = await p.evaluate(() => window.samples);
  await writeFile(dir + "/frames.json", JSON.stringify(rows));
  const gaps = rows
    .slice(1)
    .map((r, i) => r[0] - rows[i][0])
    .sort((a, b) => a - b);
  const peak = (i) => Math.max(...rows.map((r) => r[i]));
  records.performance = {
    total: rows.length,
    seconds: (rows.at(-1)[0] - rows[0][0]) / 1000,
    median: gaps[Math.floor(gaps.length * 0.5)],
    p95: gaps[Math.floor(gaps.length * 0.95)],
    stalls: gaps.filter((d) => d > 100).length,
    peakDraw: peak(2),
    peakTriangles: peak(3),
    peakTextureEstimate: peak(4),
    peakGeometries: peak(5),
    peakSectors: peak(8),
  };
  records.final = await info();
  await screen("arrival");
  const cta = await button("Explorar o parque").evaluate((button) => {
    const style = getComputedStyle(button);
    return [style.color, style.backgroundColor];
  });
  assert.notEqual(cta[0], cta[1]);
  assert.equal(cta[1], "rgb(164, 29, 66)");
  assert(!records.end.blocked);
  assert.equal(records.end.pass, 6);
  assert.equal(records.end.phase, "arrived");
  assert(records.end.speed < 0.06 && rows.every((r, i) => !i || r[1] >= rows[i - 1][1] - 0.01));
  await click("Explorar o parque");
  await p.waitForSelector(".ar", { state: "detached" });
  await p.waitForTimeout(450);
  await screen("park");
  records.park = await info();
  assert.equal(records.park.instance, records.initial.instance);
}
try {
  await p.goto(baseURL + "/mapa?mapDiagnostics=1", { waitUntil: "domcontentloaded" });
  await p.waitForSelector("[data-representation=ready]");
  const t = await p.evaluate(() => performance.now());
  await p.waitForTimeout(3000);
  records.initial = { ...(await info()), bytes, t, resources: resources.slice() };
  assert(!resources.some(([r]) => /^controller-.*\.js$|logo-(light|dark)-.+\.png$/.test(r)));
  records.lighting = await p.evaluate(() => window.__indumoveisMap.daylight.mode);
  assert.equal(records.lighting, warm ? "warm" : "natural");
  if (task === "production") assert.equal(await button("Chegar à Indumóveis").count(), 0);
  await screen("map");
  await write();
  if (task === "controls") await controls();
  if (task === "frames" || task === "drive" || task === "video") {
    await open();
    if (task === "frames") await frames();
    else await drive();
  }
  assert.deepEqual(report.errors, []);
  records.ok = true;
  console.log(task, width, records.performance ?? "ok");
} catch (error) {
  console.error(error);
  await screen("failure").catch(() => {});
  process.exitCode = 1;
} finally {
  await write();
  await browser.close();
}
