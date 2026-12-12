// node scripts/commercial-map-compare.mjs <trial root> <report dir>
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
const [, , root, output] = process.argv;
const read = (path) => JSON.parse(readFileSync(root + "/" + path + ".json"));
const round = (n) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null);
const q = (arr, p = 0.5) => {
  const sorted = arr.filter(Number.isFinite).sort((a, b) => a - b);
  const x = (sorted.length - 1) * p,
    i = Math.floor(x);
  return sorted.length
    ? round(sorted[i] + ((sorted[i + 1] ?? sorted[i]) - sorted[i]) * (x - i))
    : null;
};
const raw = {},
  results = {};
function summarize(samples, idle) {
  const valid = samples.filter(
    (s) =>
      s.valid &&
      !s.failures?.length &&
      s.pbr?.loaded &&
      s.landscape.requested === s.landscape.level,
  );
  const rows = valid.map((s) => {
    const gestures = s.gestures.filter((g) => g[0] >= s.motionStart);
    const loadTasks = s.tasks.filter((t) => t[0] < s.full);
    const during = s.tasks.filter((t) => t[0] >= s.motionStart && t[0] < s.end);
    return {
      svg: s.marks["indumoveis:2d-interactive"],
      firstDraw: s.marks["indumoveis-map:first-valid-draw"],
      controls: s.draw,
      visible: s.ready,
      firstEvent: idle ? null : s.gestures[0][0],
      response: idle ? null : s.gestures[0][2],
      interactive: idle ? null : s.gestures[0][3],
      complete: s.full,
      compile: s.compileEssential,
      cadence95: q(s.cadence ?? [], 0.95),
      cadence99: q(s.cadence ?? [], 0.99),
      sky: s.skyPrepare,
      environment: s.envPrepare,
      terrain: s.terrainPrepare,
      preparation: s.contextPreparation,
      explicitUpload: s.uploads?.reduce((a, u) => a + u[3], 0),
      shadows: s.shadows?.updates,
      geometries: s.geometry,
      loadTasks: loadTasks.length,
      maxTask: Math.max(0, ...loadTasks.map((t) => t[1])),
      totalLong: loadTasks.reduce((a, b) => a + b[1], 0),
      motionTasks: during.length,
      p50: q(s.intervals),
      p95: q(s.intervals, 0.95),
      p99: q(s.intervals, 0.99),
      worst: Math.max(...s.intervals),
      over33: s.intervals.filter((t) => t > 33.3).length,
      over50: s.intervals.filter((t) => t > 50).length,
      queue95: q(
        gestures.map((g) => g[1]),
        0.95,
      ),
      gesture95: q(
        gestures.map((g) => g[2]),
        0.95,
      ),
      gpu: q(s.gpu),
      gpu95: q(s.gpu, 0.95),
      submit: q(s.cpu),
      render: q(s.render),
      render95: q(s.render, 0.95),
      calls: s.calls,
      triangles: s.triangles,
      programs: s.programs,
      bytes: s.bytes,
      deferred: s.deferred,
      peak: s.peakEstimate,
      texture: s.textureBytes,
      ...s.phases,
    };
  });
  return {
    attempts: samples.length,
    valid: valid.length,
    buffer: valid[0]?.buffer,
    tier: valid[0]?.tier,
    metrics: Object.fromEntries(
      Object.keys(rows[0] ?? {}).map((k) => {
        const values = rows.map((r) => round(r[k]));
        return [k, { median: q(values), quartiles: [q(values, 0.25), q(values, 0.75)], values }];
      }),
    ),
  };
}
for (const profile of ["detailed", "auto", "idle", "mobile", "off", "opt", "fast"]) {
  for (const cache of ["cold", "warm"]) {
    const key = profile + "/" + cache;
    const sides = ["opt", "fast"].includes(profile) ? [profile] : ["before", "after"];
    const pair = (results[key] = {});
    for (const side of sides) {
      const data = [];
      for (let i = 1; i <= Number(process.env.MAP_RUNS ?? 5); i++) {
        const path =
          (sides.length === 1 ? profile + i : "ab/" + profile + "/" + i + "/" + side) + "/" + cache;
        if (!existsSync(root + "/" + path + ".json")) continue;
        raw[path] = read(path);
        data.push(raw[path]);
      }
      pair[side] = summarize(data, profile === "idle");
    }
    const keys = Object.keys(pair[sides[0]].metrics);
    pair.ratio =
      sides.length === 1
        ? {}
        : Object.fromEntries(
            keys.map((k) => {
              const a = pair.before.metrics[k].median,
                b = pair.after.metrics[k]?.median;
              return [k, a && b ? round(a / b) : null];
            }),
          );
    for (const side of sides) {
      const s = pair[side];
      console.log(
        key,
        side,
        s.valid + "/" + s.attempts,
        s.tier,
        s.buffer?.join("x"),
        ...[
          "svg",
          "interactive",
          "complete",
          "p95",
          "p99",
          "gesture95",
          "gpu",
          "submit",
          "maxTask",
          "totalLong",
          "peak",
        ].map((k) => s.metrics[k]?.median),
      );
    }
  }
}
writeFileSync(
  output + "/trials.json.gz",
  gzipSync(JSON.stringify(raw, (k, v) => (typeof v === "number" ? round(v) : v))),
);
writeFileSync(output + "/summary.json", JSON.stringify(results, null, 2) + "\n");
