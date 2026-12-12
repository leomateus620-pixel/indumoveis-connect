// Usage: node scripts/commercial-map-pairs.mjs artifacts.local/pairs http://127.0.0.1:4313 http://127.0.0.1:4317
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const [, , root, before, after] = process.argv;
const count = Number(process.env.MAP_RUNS ?? 5);
if (!root || !before || !after || !Number.isSafeInteger(count) || count < 1)
  throw Error("Expected output directory, before URL, after URL and a positive MAP_RUNS");
const run = (name, args, env = process.env) =>
  spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./commercial-map-" + name + ".mjs", import.meta.url)), ...args],
    { env, stdio: "inherit" },
  );
const variants = {
  detailed: { PROFILE: "detailed" },
  auto: { PROFILE: "auto" },
  idle: { PROFILE: "detailed", IDLE: "1" },
  off: { PROFILE: "detailed", NO_DIAGNOSTICS: "1" },
  mobile: { PROFILE: "light", MOBILE: "1" },
};
for (const profile of (process.env.MAP_PROFILES ?? Object.keys(variants).join(",")).split(",")) {
  if (!Object.hasOwn(variants, profile)) throw Error("Unknown profile " + profile);
  for (let i = 1; i <= (profile === "off" ? 1 : count); i++) {
    const sides = Object.entries({ before, after });
    if (i % 2 === 0) sides.reverse();
    for (const [side, url] of sides) {
      console.log(profile, i, side);
      const result = run("latency", [], {
        ...process.env,
        MOBILE: "",
        IDLE: "",
        NO_DIAGNOSTICS: "",
        ...variants[profile],
        MAP_BASE_URL: url,
        MAP_ARTIFACT_DIR: resolve(root, "ab", profile, String(i), side),
      });
      if (result.status !== 0) process.exitCode = 1;
    }
  }
}
mkdirSync(resolve(root, "report"), { recursive: true });
if (run("compare", [root, resolve(root, "report")]).status !== 0) process.exitCode = 1;
