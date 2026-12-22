import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { deriveUrbanHouses, deriveUrbanVacantLots } from "../urbanLayout";
import { parkSnapshot } from "../parkSnapshot";
import { PARK_RENDER_ENTITIES, PERMANENT_PARK_LANDMARKS } from "../permanentParkLayout";
import { sceneToReferenceCoordinate, projectReferenceCoordinate } from "../urbanReference";
import type { Point } from "../data/territory";
import { distance, metres, sample, ROUTE, K, roadEnd, roadBridge } from "./route";
import district from "./district.generated.json";
import type { Building } from "./frontage";

type Range = [number, number];
type Side = "E" | "D";
type RecordRow = {
  id: string;
  sInicial: number;
  sFinal: number;
  lado: Side;
  fonte: string;
  data: string;
  licença: string;
  medidas: string;
  confiança: string;
  ativo3D: string;
  pendência: string;
};
const m = (n: number) => Math.round(n * 10) / 10;
const ends = [
  0,
  95,
  225,
  415,
  660,
  865,
  roadEnd,
  ROUTE.enter,
  ROUTE.leave,
  ROUTE.avenue,
  ROUTE.length - 60,
  ROUTE.length,
].map(m);
function gaps(intervals: Range[], lo: number, hi: number) {
  const missing: Range[] = [];
  let end = lo;
  for (const [a, b] of intervals.sort((x, y) => x[0] - y[0])) {
    if (b <= end || a >= hi) continue;
    if (a > end) missing.push([end, a]);
    end = Math.max(end, b);
  }
  if (end < hi) missing.push([end, hi]);
  return missing;
}
it("mantém a união dos intervalos por lado e não transforma lacunas em terrenos vazios", () => {
  expect(
    gaps(
      [
        [2, 4],
        [3, 5],
        [1, 2],
        [6, 8],
        [3, 4],
      ],
      0,
      7,
    ),
  ).toEqual([
    [0, 1],
    [5, 6],
  ]);
  const inventory: RecordRow[] = [];
  const line = Array.from({ length: Math.ceil(ROUTE.length) + 1 }, (_, s) =>
    sample(Math.min(s, ROUTE.length)),
  );
  let residual = 0;
  for (const {
    p: [x, z],
  } of line) {
    const q: Point = [K * x, K * z];
    residual = Math.max(
      residual,
      distance(projectReferenceCoordinate(sceneToReferenceCoordinate(q)), q) / K,
    );
  }
  expect(residual).toBeLessThan(1e-6);
  function near(p: Point) {
    let d = Infinity,
      a = line[0];
    for (const t of line) {
      const e = (p[0] - t.p[0]) ** 2 + (p[1] - t.p[1]) ** 2;
      if (e < d) {
        a = t;
        d = e;
      }
    }
    return {
      s: a.s,
      d: Math.sqrt(d),
      side: ((p[1] - a.p[1]) * Math.cos(a.yaw) - (p[0] - a.p[0]) * Math.sin(a.yaw) > 0
        ? "D"
        : "E") as Side,
    };
  }
  function add(
    id: string,
    start: number,
    end: number,
    lado: Side,
    source: string,
    measures: string,
    confidence: string,
    asset: string,
    missing: string,
  ) {
    const a = m(Math.max(0, start)),
      b = m(Math.min(ROUTE.length, end));
    if (b <= a) return;
    const [fonte, data, licença] = source.split("|");
    inventory.push({
      id,
      sInicial: a,
      sFinal: b,
      lado,
      fonte,
      data,
      licença,
      medidas: measures,
      confiança: confidence,
      ativo3D: asset,
      pendência: missing,
    });
  }
  const aerial = "Registro urbano do parque|revisão 854f31e|acervo do projeto";
  const roofs = "Microsoft ML + Open Buildings|tile local / 2023|CDLA 2.0 e CC BY 4.0";
  function outline(id: string, poly: Point[], source: string, asset: string, height: number) {
    const pts = poly.map(near);
    const d = Math.min(...pts.map((t) => t.d));
    if (d > 40) return;
    const ss = pts.map((t) => t.s);
    const closest = pts.find((t) => t.d === d)!;
    const vacant = id.startsWith("vazio");
    add(
      id,
      Math.min(...ss),
      Math.max(...ss),
      closest.side,
      source,
      "dist. mínima à trajetória ≈ " +
        m(d) +
        " m" +
        (height ? "; altura de referência " + m(height) + " m" : ""),
      source === roofs
        ? "contorno observado / altura e frente estimadas"
        : "implantação observada / dimensão estimada",
      asset,
      vacant ? "Confirmar uso atual" : "Frente, portas, fundos, cota e recuo em campo",
    );
  }
  for (const [id, , , h, , , kind, p] of district.roofs as Building[])
    outline("telhado-" + id, p, roofs, kind || "frontage", h);
  for (const [i, h] of deriveUrbanHouses().entries())
    outline("quadra-" + i, h.footprint.map(metres), aerial, h.form, h.height / K);
  for (const [i, v] of deriveUrbanVacantLots().entries())
    outline("vazio-" + i, v.parcel.map(metres), aerial, v.ground, 0);
  for (const h of PERMANENT_PARK_LANDMARKS)
    outline("parque-" + h.id, h.polygon.map(metres), aerial, "permanentPark", 0);
  for (const h of PARK_RENDER_ENTITIES) {
    if (h.kind === "pavilion" || h.kind === "support")
      outline("planta-" + h.id, h.polygon.map(metres), aerial, h.kind, 0);
  }
  const frontages = inventory.slice();
  for (const { world, id, scale } of parkSnapshot!.woodland) {
    const { s, d, side } = near(metres(world));
    if (d <= 36)
      add(
        id,
        s - 2.5 * scale,
        s + 2.5 * scale,
        side,
        aerial,
        "escala " + m(scale),
        "implantação observada / diâmetro estimado",
        "parkPlanting",
        "Poda e diâmetro",
      );
  }
  for (const [a, b, side, id, type] of [
    [24, 38, "E", "mercado-sul", "acesso"],
    [83, 96, "E", "mercado-norte", "acesso"],
    [175, 190, "E", "posto-sul", "acesso"],
    [209, 225, "E", "posto-norte", "acesso"],
    [ROUTE.enter, ROUTE.leave, "E", "obelisco", "monumento"],
    [ROUTE.avenue, ROUTE.length - 9, "E", "vagas", "estacionamento"],
    [ROUTE.length - 9, ROUTE.length, "E", "portao-norte", "A3"],
    [ROUTE.length - 9, ROUTE.length, "D", "portao-sul", "A3"],
  ] as const) {
    add(
      id,
      a,
      b,
      side,
      type === "A3" || type === "estacionamento" ? aerial : "Projeto local|2026-12-22|projeto",
      "extensão " + m(b - a) + " m",
      type === "A3" ? "implantação observada" : "estimado",
      type,
      "Confirmar dimensão e operação",
    );
  }
  let prior = 0;
  for (let s = 1; s < roadEnd; s++) {
    const slope = line[s].height - line[s - 1].height;
    if (Math.abs(slope - prior) > 0.026) {
      for (const side of ["E", "D"] as const)
        add(
          "cota-" + s + "-" + side,
          s - 1,
          s,
          side,
          "Copernicus GLO-30|2010–2018|Copernicus DEM",
          "rampa " + m(slope * 100) + "%",
          "estimado",
          "axis",
          "Perfil longitudinal medido",
        );
      prior = slope;
    }
  }
  for (const [id, [x, z, h, r]] of district.trees.entries()) {
    const { s, d, side } = near([x, z]);
    if (d > 36) continue;
    const rad = Math.min(r, h * 0.395);
    add(
      "copa-" + id,
      s - rad,
      s + rad,
      side,
      "WRI Meta|2016 / 2024|CC BY 4.0",
      "altura " + h + " m",
      "pico observado / copa estimada",
      "district",
      "Poda, tronco e permanência",
    );
  }
  for (const [i, [s, d, w]] of district.crossings.entries())
    add(
      "travessa-" + i,
      s - w / 2,
      s + w / 2,
      d === 1 ? "D" : "E",
      "OpenStreetMap|2026-12-22|ODbL",
      "largura " + w + " m",
      "nó observado / largura estimada",
      "avenue",
      "Raio de esquina",
    );
  for (const [a, b, d, d0, id] of district.forecourts) {
    if (d0 < 12 || b - a < 9 || b > roadEnd || a < 220 || id === 12727) continue;
    add(
      "muro-" + id,
      a,
      Math.min(b - 5, a + 6),
      d === 1 ? "D" : "E",
      roofs,
      "recuo do volume " + d0 + " m",
      "estimado",
      "streetscape",
      "Existência e altura da divisa",
    );
  }
  for (let s = -67; s < ROUTE.fork - 7; s += 37) {
    if (
      s < 0 ||
      (s > roadBridge[0] - 5 && s < roadBridge[1] + 4) ||
      district.crossings.some(([a, d, w]) => d === 1 && Math.abs(s - a) < w / 2 + 1.6)
    )
      continue;
    add(
      "poste-" + s,
      s - 0.15,
      s + 0.15,
      "D",
      "Composição local|2026-12-22|projeto",
      "altura 9,9 m",
      "estimado",
      "avenue",
      "Posição da rede",
    );
  }
  for (const side of ["E", "D"] as const) {
    add(
      "ponte-" + side,
      roadBridge[0],
      roadBridge[1],
      side,
      "OpenStreetMap|2026-12-22|ODbL",
      "way 891242801",
      "eixo observado / guarda-corpo estimado",
      "avenue",
      "Seção e cotas do arroio",
    );
    add(
      "foco-" + side,
      7.8,
      20.2,
      side,
      "Prefeitura e OSM|2025 e 2026|referência pública e ODbL",
      "foco estimado a 5,56 m",
      "presença observada / posição estimada",
      "avenue",
      "Retenção, botão e fases",
    );
  }
  const coverage = [];
  for (const lado of ["E", "D"] as const) {
    const observed = frontages
      .filter((r) => r.lado === lado)
      .map((r): Range => [r.sInicial, r.sFinal]);
    for (const [a, b] of gaps(observed, 0, ends.at(-1)!)) {
      add(
        "lacuna-" + lado + "-" + a,
        a,
        b,
        lado,
        "Sem contorno próximo|2026-12-22|—",
        "intervalo " + m(b - a) + " m",
        "sem cobertura",
        "—",
        "Distinguir cruzamento, vegetação, acesso e lacuna da base",
      );
    }
    for (const [start, i] of ends
      .slice(0, -1)
      .map((v, i) => [v, i])
      .concat([[0, -1]])) {
      const end = i < 0 ? ends.at(-1)! : ends[i + 1];
      const missing = gaps(observed, start, end);
      const uncovered = missing.reduce((sum, [a, b]) => sum + b - a, 0);
      const largest = missing.sort(([a, b], [c, d]) => d - c - (b - a))[0] ?? null;
      const union = m(end - start - uncovered);
      expect(union).toBeGreaterThanOrEqual(0);
      coverage.push({
        lado,
        start,
        end,
        union,
        percent: m(100 * (1 - uncovered / (end - start))),
        largest,
      });
    }
  }
  expect(frontages.length).toBeGreaterThan(70);
  if (process.env.ARRIVAL_AUDIT) {
    const out = process.env.ARRIVAL_AUDIT;
    const rows = inventory.sort((a, b) => a.sInicial - b.sInicial || a.lado.localeCompare(b.lado));
    writeFileSync(
      join(out, "inventario.csv"),
      [
        Object.keys(rows[0]).join(","),
        ...rows.map((row) =>
          Object.values(row)
            .map((value) => JSON.stringify(value))
            .join(","),
        ),
      ].join("\n") + "\n",
    );
    writeFileSync(
      join(out, "cobertura.json"),
      JSON.stringify(
        { residual, frontages: frontages.length, total: rows.length, roadBridge, coverage },
        null,
        2,
      ) + "\n",
    );
  }
});
