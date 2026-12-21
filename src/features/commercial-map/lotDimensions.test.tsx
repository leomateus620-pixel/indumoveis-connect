import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CommercialLot, PhysicalMeasure } from "@/lib/commercial";
import { CommercialEvidence } from "./CommercialEvidence";
import { CommercialUnitSummary } from "./CommercialUnitSummary";
import { Map2D } from "./Map2D";
import { PARK_CORE_ENTITIES as ENTITIES } from "./permanentParkLayout";
import {
  allLotDimensionEdges,
  applyDimensionLayout,
  createDimensionNodes,
  DIMENSION_MAX_POLAR,
  layoutDimensions,
  lotDimensionEdges,
  readableAngle,
  type LotEdgeMeasure,
  type ScreenDimension,
} from "./lotDimensions";
import { dimensions, edgeMeasure } from "./measurements";
import type { MapRendererProps } from "./types";
vi.mock("@/lib/api", () => ({}));

const plan = "V1 - Mapa parque Externo (10).pdf";
const hash = "5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0";
const geometry = (n: number) => `indumoveis:external:lot:${String(n).padStart(2, "0")}`;
const entity = (n: number) => ENTITIES.find((item) => item.id === geometry(n))!;
const road = (name: string) =>
  ENTITIES.find((item) => item.kind === "road" && item.label === name)!;
const measure = (
  axis: PhysicalMeasure["axis"],
  value: number,
  street: string,
): PhysicalMeasure => ({
  axis,
  part: 1,
  value,
  status: "confirmed",
  source: plan,
  locator: `p. 1 · Quadra L · face Sul · ${street}`,
  evidence: "Módulo da quadra",
  revision: 1,
  verifiedAt: "2026-12-21T00:00:00Z",
});
/** O que o banco devolve: só os 47 lotes padrão trazem frente e lateral. */
function lot(n: number, areaM2: number, street: string, side?: number) {
  return {
    id: `space-${n}`,
    geometryId: geometry(n),
    environmentId: null,
    segmentKey: n >= 43 ? "automobile" : "external",
    code: String(n).padStart(2, "0"),
    areaM2,
    areaPending: false,
    status: "disponivel",
    cornerState: "regular",
    pricingState: "priced",
    pricingBasis: "fixed",
    grossCents: 385900,
    policyVersion: 1,
    policySource: "Política 2027.pdf",
    priceSource: { name: "Controle Espaços Indumóveis 2027(1).xlsx", page: 56, sha256: "abc123" },
    physical: {
      number: n,
      plan,
      page: 1,
      sha256: hash,
      street,
      areaEvidence: "Área declarada para o módulo da faixa.",
      measurements: side ? [measure("frontage", 11.3, street), measure("side", side, street)] : [],
    },
    control: {
      row: 56,
      codes: [n],
      area: areaM2,
      rateCents: 1700,
      quotedCents: 385900,
      source: "Controle Espaços Indumóveis 2027(1).xlsx",
      sheet: "Área Externa",
      sha256: "def456",
      formula: "=F56*H56",
    },
  } as unknown as CommercialLot;
}
const edgesOf = (n: number, unit: CommercialLot) =>
  lotDimensionEdges(entity(n), ENTITIES, edgeMeasure(unit) ?? undefined);
const ys = (n: number) => entity(n).polygon.map((p) => p[1]);
const horizontal = (edge: { a: number[]; b: number[] }) => edge.a[1] === edge.b[1];
const props: MapRendererProps = {
  selectedId: null,
  inspectedId: null,
  view: "top",
  quality: "light",
  gesture: "move",
  insets: { right: 0, bottom: 0 },
  onSelect: () => {},
  onReady: () => {},
  onFailure: () => {},
  statuses: {},
  highlightedIds: [],
};
const documentary =
  /\.pdf|\.xlsx|SHA-256|linha \d|página|p\. \d|\b[FGHIJN]\d{1,3}\b|Origem das medidas|Fontes e revisões|Referência do bloco|[0-9a-f]{40}|Lado/;

describe("medida certa no lote certo", () => {
  it.each([58, 59])("EXT-%i: 227 m², frente de 11,3 m na Rua Brasil e lateral de 20,1 m", (n) => {
    const unit = lot(n, 227, "Rua Brasil", 20.1);
    expect(dimensions(unit)).toMatchObject({ area: "227 m²", frontage: "11,3 m", side: "20,1 m" });
    const [front, side] = edgesOf(n, unit);
    expect(front).toMatchObject({ axis: "frontage", text: "11,3 m" });
    expect(side).toMatchObject({ axis: "side", text: "20,1 m" });
    // A Rua Brasil passa ao sul desta quadra: a frente é a face de maior y.
    expect(horizontal(front)).toBe(true);
    expect(front.a[1]).toBe(Math.max(...ys(n)));
    expect(Math.min(...road("Rua Brasil").polygon.map((p) => p[1]))).toBeGreaterThanOrEqual(
      front.a[1] - 0.05,
    );
    expect(side.a[0]).toBe(side.b[0]);
  });
  it("EXT-58 leva a lateral para a borda livre da esquina com a Alameda Mercosul", () => {
    const [, side] = edgesOf(58, lot(58, 227, "Rua Brasil", 20.1));
    expect(side.a[0]).toBe(Math.min(...entity(58).polygon.map((p) => p[0])));
  });
  it.each([16, 23])("EXT-%i: 203 m², frente de 11,3 m na face norte da Rua Uruguai", (n) => {
    const unit = lot(n, 203, "Rua Uruguai", 18);
    expect(dimensions(unit)).toMatchObject({ area: "203 m²", frontage: "11,3 m", side: "18 m" });
    const [front, side] = edgesOf(n, unit);
    expect(horizontal(front)).toBe(true);
    expect(front.a[1]).toBe(Math.min(...ys(n)));
    expect(Math.max(...road("Rua Uruguai").polygon.map((p) => p[1]))).toBeLessThanOrEqual(
      front.a[1] + 0.05,
    );
    expect(side.text).toBe("18 m");
  });
  it("a mesma rua ancora a frente ao sul ou ao norte conforme a quadra, nunca por um lado fixo", () => {
    const south = edgesOf(29, lot(29, 227, "Rua Uruguai", 20.1))[0];
    const north = edgesOf(16, lot(16, 203, "Rua Uruguai", 18))[0];
    expect(south.a[1]).toBe(Math.max(...ys(29)));
    expect(north.a[1]).toBe(Math.min(...ys(16)));
  });
  it.each([
    [14, 243, "Rua Argentina"],
    [28, 243, "Rua Uruguai"],
    [57, 227, "Rua Brasil"],
  ])("EXT-%i conserva %i m² sem cota derivada nem desenhada", (n, areaM2, street) => {
    const unit = lot(n, areaM2, street);
    expect(dimensions(unit)).toMatchObject({
      area: `${areaM2} m²`,
      frontage: "A confirmar",
      side: "A confirmar",
    });
    expect(edgeMeasure(unit)).toBeNull();
    expect(edgesOf(n, unit)).toEqual([]);
  });
  it.each([9, 10, 31, 32, 33, 34, 43, 44])(
    "EXT-%i em envelope conjunto não recebe cota individual nem a medida do grupo",
    (n) => {
      const unit = lot(n, n <= 10 ? 203 : 227, n <= 10 ? "Rua Argentina" : "Rua Uruguai");
      expect(dimensions(unit)).toMatchObject({
        area: n <= 10 ? "203 m²" : "227 m²",
        frontage: "A confirmar",
        side: "A confirmar",
      });
      expect(edgesOf(n, unit)).toEqual([]);
      // Mesmo que uma medida chegasse, a divisa esquemática não a recebe.
      const forced: LotEdgeMeasure = { frontage: "11,3 m", side: "20,1 m", street: "Rua Uruguai" };
      expect(lotDimensionEdges(entity(n), ENTITIES, forced)).toEqual([]);
    },
  );
  it("não ancora em borda arbitrária sem frente documental nem com medida em partes", () => {
    const unit = lot(59, 227, "Rua Brasil", 20.1);
    expect(edgeMeasure({ ...unit, physical: { ...unit.physical!, street: null } })).toBeNull();
    const split = [
      ...unit.physical!.measurements!,
      { ...measure("side", 9, "Rua Brasil"), part: 2 },
    ];
    expect(
      edgeMeasure({ ...unit, physical: { ...unit.physical!, measurements: split } }),
    ).toBeNull();
    expect(
      lotDimensionEdges(entity(59), ENTITIES, {
        frontage: "11,3 m",
        side: "20,1 m",
        street: "Rua X",
      }),
    ).toEqual([]);
  });
});

describe("cotas legíveis, sem colisão e sem capturar o clique", () => {
  const item = (lotId: string, a: [number, number], b: [number, number]): ScreenDimension => ({
    lotId,
    axis: "frontage",
    text: "11,3 m",
    a,
    b,
    inside: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 60],
  });
  it("nunca fica de cabeça para baixo em nenhuma rotação da vista", () => {
    for (let degrees = -720; degrees <= 720; degrees += 7) {
      const angle = readableAngle(degrees);
      expect(angle).toBeGreaterThanOrEqual(-90);
      expect(angle).toBeLessThan(90);
      // Segue a borda; só perto da vertical encaixa em -90, lida de baixo para cima.
      expect(Math.abs(Math.sin(((angle - degrees) * Math.PI) / 180))).toBeLessThan(
        Math.sin((3 * Math.PI) / 180) + 1e-9,
      );
      if (Math.abs(Math.cos((degrees * Math.PI) / 180)) < 0.05) expect(angle).toBe(-90);
    }
    for (let turn = 0; turn < 360; turn += 15) {
      const r = (turn * Math.PI) / 180;
      const a: [number, number] = [300 - 60 * Math.cos(r), 300 - 60 * Math.sin(r)];
      const b: [number, number] = [300 + 60 * Math.cos(r), 300 + 60 * Math.sin(r)];
      const inside: [number, number] = [300 - 70 * Math.sin(r), 300 + 70 * Math.cos(r)];
      const [placed] = layoutDimensions([{ ...item("a", a, b), inside }]);
      expect(placed.visible).toBe(true);
      expect(placed.angle).toBeGreaterThanOrEqual(-90);
      expect(placed.angle).toBeLessThan(90);
      // O texto fica do lado de dentro do lote em qualquer rotação.
      const cx = (placed.box.left + placed.box.right) / 2,
        cy = (placed.box.top + placed.box.bottom) / 2;
      expect(Math.hypot(cx - inside[0], cy - inside[1])).toBeLessThan(
        Math.hypot(placed.x - inside[0], placed.y - inside[1]),
      );
    }
  });
  it("oculta no zoom distante e mostra onde cabe", () => {
    expect(layoutDimensions([item("a", [0, 100], [30, 100])])[0].visible).toBe(false);
    expect(layoutDimensions([item("a", [0, 100], [80, 100])])[0].visible).toBe(true);
    const shallow = { ...item("a", [0, 100], [80, 100]), inside: [40, 108] as [number, number] };
    expect(layoutDimensions([shallow])[0].visible).toBe(false);
  });
  it("não cobre números de lote nem nomes de rua", () => {
    const [free] = layoutDimensions([item("a", [0, 100], [80, 100])]);
    const [blocked] = layoutDimensions([item("a", [0, 100], [80, 100])], { obstacles: [free.box] });
    expect(blocked.visible).toBe(false);
    const outside = layoutDimensions([item("a", [900, 100], [980, 100])], {
      viewport: { width: 400, height: 300 },
    });
    expect(outside[0].visible).toBe(false);
  });
  it("prioriza as duas cotas do lote selecionado e suprime a vizinha que colide", () => {
    const pair = [item("a", [0, 100], [80, 100]), item("b", [10, 102], [90, 102])];
    expect(layoutDimensions(pair).map((p) => p.visible)).toEqual([true, false]);
    expect(layoutDimensions(pair, { selectedId: "b" }).map((p) => p.visible)).toEqual([
      false,
      true,
    ]);
    // No limite do zoom a cota do lote selecionado ainda aparece.
    const tight = [item("a", [0, 100], [46, 100])];
    expect(layoutDimensions(tight)[0].visible).toBe(false);
    expect(layoutDimensions(tight, { selectedId: "a" })[0].visible).toBe(true);
  });
  it("desenha no mapa 2D só os lotes com medida confirmada, sem receber cliques", () => {
    const measures = new Map(
      [
        lot(58, 227, "Rua Brasil", 20.1),
        lot(16, 203, "Rua Uruguai", 18),
        lot(14, 243, "Rua Argentina"),
      ]
        .map((unit) => [unit.geometryId!, edgeMeasure(unit)] as const)
        .flatMap(([id, value]) => (value ? [[id, value] as const] : [])),
    );
    const { container } = render(<Map2D {...props} lotMeasures={measures} />);
    const layer = container.querySelector(".im-map-dimensions")!;
    expect(layer).toHaveAttribute("pointer-events", "none");
    expect(layer).toHaveAttribute("aria-hidden", "true");
    const nodes = Array.from(layer.querySelectorAll("[data-dimension-lot]"));
    expect(
      nodes.map((node) => `${node.getAttribute("data-dimension-lot")}:${node.textContent}`),
    ).toEqual([
      `${geometry(16)}:11,3 m`,
      `${geometry(16)}:18 m`,
      `${geometry(58)}:11,3 m`,
      `${geometry(58)}:20,1 m`,
    ]);
    for (const node of nodes) {
      const angle = Number(node.getAttribute("data-angle"));
      expect(angle).toBeGreaterThanOrEqual(-90);
      expect(angle).toBeLessThan(90);
      expect(node.closest("[data-entity]")).toBeNull();
    }
    expect(
      render(<Map2D {...props} />).container.querySelectorAll("[data-dimension-lot]"),
    ).toHaveLength(0);
  });
  it("atualiza a camada da vista superior do 3D sem refazer os nós", () => {
    expect(DIMENSION_MAX_POLAR).toBeLessThan(Math.PI / 4);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const edges = allLotDimensionEdges(
      ENTITIES,
      new Map([[geometry(58), edgeMeasure(lot(58, 227, "Rua Brasil", 20.1))!]]),
    );
    const nodes = createDimensionNodes(svg, edges);
    expect(nodes).toHaveLength(2);
    const screen = (turn: number) =>
      edges.map((edge) => {
        const r = (turn * Math.PI) / 180;
        const at = ([x, y]: number[]): [number, number] => [
          400 + (x - 73) * 30 * Math.cos(r) - (y - 19) * 30 * Math.sin(r),
          300 + (x - 73) * 30 * Math.sin(r) + (y - 19) * 30 * Math.cos(r),
        ];
        return { ...edge, a: at(edge.a), b: at(edge.b), inside: at(edge.inside) };
      });
    for (const turn of [0, 90, 135, 180, 270]) {
      applyDimensionLayout(
        nodes,
        layoutDimensions(screen(turn), { selectedId: geometry(58) }),
        (p) => p,
        1,
      );
      expect(Array.from(svg.children)).toEqual(nodes.map((node) => node.group));
      for (const { group } of nodes) {
        expect(group.style.visibility).toBe("visible");
        const angle = Number(group.getAttribute("data-angle"));
        expect(angle).toBeGreaterThanOrEqual(-90);
        expect(angle).toBeLessThan(90);
        expect(group.classList.contains("is-selected")).toBe(true);
      }
    }
    applyDimensionLayout(
      nodes,
      layoutDimensions(screen(0).map((d) => ({ ...d, b: d.a }))),
      (p) => p,
      1,
    );
    expect(nodes.every((node) => node.group.style.visibility === "hidden")).toBe(true);
  });
});

describe("ficha do mapa sem referências documentais", () => {
  it("mostra Área, Frente, Lateral e valores, sem planilha, prancha, linha, página ou hash", () => {
    const unit = lot(58, 227, "Rua Brasil", 20.1);
    const { container } = render(
      <CommercialUnitSummary lot={unit} location="Rua Brasil" onSelect={() => {}} />,
    );
    container.querySelectorAll("details").forEach((node) => (node.open = true));
    const text = container.textContent ?? "";
    expect(text).not.toMatch(documentary);
    expect(container.querySelector("details summary")?.textContent).toContain(
      "Detalhes da unidade",
    );
    const terms = Array.from(container.querySelectorAll(".im-dimensions dt")).map(
      (n) => n.textContent,
    );
    expect(terms).toEqual(["Área", "Frente", "Lateral"]);
    const values = Array.from(container.querySelectorAll(".im-dimensions dd")).map(
      (n) => n.textContent,
    );
    expect(values).toEqual(["227 m²", "11,3 m", "20,1 m"]);
    expect(text).toContain("Valor oficial");
    expect(text).toContain("Orçamento");
    expect(text).toMatch(/3\.859,00/);
  });
  it("mantém A confirmar na ficha das exceções, sem medida inferida", () => {
    for (const [n, areaM2] of [
      [14, 243],
      [57, 227],
      [9, 203],
    ] as const) {
      const html = renderToStaticMarkup(
        <CommercialUnitSummary lot={lot(n, areaM2, "Rua Brasil")} onSelect={() => {}} />,
      );
      expect(html).toContain(`${areaM2} m²`);
      expect(html.match(/A confirmar/g)).toHaveLength(2);
      expect(html).not.toMatch(/11,3|20,1|18 m|203,4|227,13/);
      expect(html).not.toMatch(documentary);
    }
  });
  it("preserva a auditoria completa nas telas administrativas", () => {
    const html = renderToStaticMarkup(
      <CommercialEvidence lot={lot(58, 227, "Rua Brasil", 20.1)} />,
    );
    expect(html).toContain("Fontes e revisões");
    expect(html).toContain("Área Externa · linha 56");
    expect(html).toContain("Área orçada · F56");
    expect(html).toContain("Controle Espaços Indumóveis 2027(1).xlsx");
    expect(html).toContain("def456");
    expect(html).toMatch(documentary);
  });
});
