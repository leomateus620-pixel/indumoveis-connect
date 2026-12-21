import { describe, it, expect } from "vitest";
import type { Directory } from "@/lib/ecosystem";
import { buildGraph, filteredNodes, focusContext, matchSelection } from "./graph";
import { layout, directional, captionLines } from "./layout";

const source = (count = 24): Directory => {
  const data: Directory = {
    editionId: "test",
    areas: [{ id: "core", name: "Comissão Central", is_coordinating: true }],
    peopleCount: count + 2,
    areaCount: count + 1,
    people: [
      { id: "a", name: "Ana Teste", portrait: null },
      { id: "b", name: "Carlos Exemplo", portrait: null },
    ],
    links: [
      { id: "1", kind: "office", title: "Presidência", commissionId: "core", personId: "a" },
      { id: "2", kind: "office", title: "Vice-presidência", commissionId: "core", personId: "b" },
    ],
    leadership: { president: "1", vice: "2" },
    relations: [
      { id: "ab", from: "office:1", to: "office:2", order: 1 },
      { id: "bc", from: "office:2", to: "area:core", order: 2 },
    ],
  };
  for (let i = 0; i < count; i++) {
    const id = String(i);
    data.areas.push({ id, name: "Comissão de Ensaio " + id, is_coordinating: false });
    data.people.push({ id, name: "Participante Sintético " + id, portrait: null });
    data.links.push({
      id: "l" + id,
      commissionId: id,
      personId: id,
      title: "Integra",
      kind: "commission",
    });
    data.relations!.push({ id: "e" + id, from: "area:core", to: "area:" + id, order: i });
  }
  return data;
};
describe("Relações e participação", () => {
  it("não promove integrantes nem estende o caminho a um irmão", () => {
    const g = buildGraph(source());
    const active = focusContext(g, "area:1", true);
    expect([...active.edges]).toEqual(["e1", "bc", "ab"]);
    expect(active.nodes.has("area:2")).toBe(false);
    expect(focusContext(g, "area:core", true).edges.has("e1")).toBe(false);
    expect(focusContext(g, "area:core").edges.has("e1")).toBe(true);
  });
  it("preserva duas lotações da mesma pessoa e a seleção por contexto", () => {
    const d = source(3);
    d.links.push({ personId: "1", commissionId: "2", kind: "commission", title: "Integra" });
    d.links.push({ ...d.links.at(-1)! });
    const g = buildGraph(d);
    expect(g.members("2")).toHaveLength(2);
    expect(g.nodes.get("area:2")?.person).toBeUndefined();
    expect(matchSelection(g, { person: "1", area: "2" })?.id).toBe("area:2");
    expect(matchSelection(g, { person: "1", area: "0" })).toBeUndefined();
  });
  it("exclui ciclos, referências inacessíveis e ligações inventadas", () => {
    const d = source(5);
    d.relations!.push(
      { id: "cycle", from: "area:2", to: "area:core", order: 99 },
      { id: "invalid", from: "area:gone", to: "area:1", order: 1 },
    );
    const g = buildGraph(d);
    expect(g.rejected).toBe(3);
    expect(g.parents.has("area:2")).toBe(false);
    expect(filteredNodes(g, "independent").map((n) => n.id)).toEqual(["area:2"]);
  });
  it("separa entidade e lotação pendente da presidência em exercício", () => {
    const d = source(1);
    d.leadership = { president: "1" };
    d.links[1] = { ...d.links[1], kind: "entity", commissionId: null };
    d.people.push({ id: "p", name: "Pendente", portrait: null });
    const g = buildGraph(d);
    expect(g.axis.map((n) => n.id)).toEqual(["office:1", "area:core"]);
    expect(matchSelection(g, { person: "b" })?.kind).toBe("entity");
    expect(matchSelection(g, { person: "p" })?.kind).toBe("pending");
    expect(g.directory).toHaveLength(2);
    expect(g.branches.map((n) => n.id)).toEqual(["area:0"]);
    expect(filteredNodes(g, "all")).toEqual(g.branches);
    expect(g.edges.some((e) => e.from === "office:1")).toBe(false);
  });
  it("mantém a pessoa da Central em sua segunda comissão e conta apenas uma pessoa", () => {
    const d = source(2);
    d.links.push({ personId: "1", commissionId: "core", kind: "commission", title: "Integra" });
    const g = buildGraph(d);
    expect(g.team).toHaveLength(0);
    expect(g.central?.people.some((p) => p.id === "1")).toBe(true);
    expect(g.visibleCount).toBe(4);
    expect(matchSelection(g, { person: "1", area: "1" })?.id).toBe("area:1");
    expect(matchSelection(g, { person: "1", area: "core" })?.id).toBe("area:core");
  });
  it("admite 22 áreas sem pessoas nem comando confirmado", () => {
    const d = source(21);
    const g = buildGraph({ ...d, people: [], links: [], relations: [], leadership: undefined });
    expect(g.nodes.size).toBe(22);
    expect(g.edges).toHaveLength(0);
    expect(g.axis.map((n) => n.id)).toEqual(["area:core"]);
  });
});
describe("Enquadramento e corredores", () => {
  it.each([
    [1460, 740],
    [1536, 670],
    [1440, 748],
    [1280, 574],
    [1024, 626],
    [768, 882],
    [390, 708],
    [360, 676],
  ])("cobre todas as unidades uma única vez, sem recortar a %ix%i", (w, h) => {
    const g = buildGraph(source(73));
    const chart = layout(g, g.branches, w, h);
    expect(chart.linear).toBe(false);
    const shown: string[] = [];
    for (const b of chart.boxes) {
      if (b.role === "unit") shown.push(b.id);
      expect(b.bottom).toBeLessThanOrEqual(h);
      expect(b.x - b.radius).toBeGreaterThan(0);
      expect(b.x + b.radius).toBeLessThan(w);
      for (const segment of chart.segments) {
        const x = Math.max(
          Math.min(segment.x1, segment.x2),
          Math.min(b.x, Math.max(segment.x1, segment.x2)),
        );
        const y = Math.max(
          Math.min(segment.y1, segment.y2),
          Math.min(b.y, Math.max(segment.y1, segment.y2)),
        );
        if (Math.hypot(x - b.x, y - b.y) < b.radius)
          throw Error("Interseção entre conector e retrato");
        const left = b.x - b.anchor;
        const top = b.role === "axis" ? b.y - b.radius : b.y + b.radius + chart.nodeGap;
        if (
          Math.max(segment.x1, segment.x2) > left &&
          Math.min(segment.x1, segment.x2) < left + b.width &&
          Math.max(segment.y1, segment.y2) > top &&
          Math.min(segment.y1, segment.y2) < b.bottom
        )
          throw Error("Interseção entre conector e legenda");
      }
    }
    expect(shown).toEqual(g.branches.map((b) => b.id));
  });
  it("centraliza os quatro níveis, espelha os dois cargos e conserva a composição da Central na ficha", () => {
    const d = source();
    d.people.push({ id: "c", name: "Exemplo de Presidência Superior", portrait: null });
    d.links.push({
      id: "3",
      kind: "office",
      title: "Presidência CCP",
      personId: "c",
      commissionId: null,
    });
    d.leadership!.ccp = "3";
    d.relations!.push({ id: "ca", from: "office:3", to: "office:1", order: 0 });
    for (let i = 0; i < 6; i++) {
      const id = "other" + i;
      d.people.push({ id, name: "Exemplo lateral " + i, portrait: null });
      if (i < 5)
        d.links.push({
          id,
          kind: i < 2 ? "office" : i === 2 ? "commission" : "entity",
          title: "Participação " + i,
          personId: id,
          commissionId: i < 3 ? "core" : null,
        });
    }
    const g = buildGraph(d);
    for (const [width, height] of [
      [1460, 740],
      [1280, 575],
      [768, 880],
      [360, 672],
    ]) {
      const chart = layout(g, g.branches, width, height);
      expect(chart.boxes).toHaveLength(30);
      const axis = chart.boxes.filter((n) => n.role === "axis");
      for (const b of axis) {
        expect(b.x).toBe(width / 2);
        expect(b.anchor).toBe(b.width / 2);
      }
      const spine = chart.segments.filter((line) => line.y1 < chart.fan);
      expect(spine).toHaveLength(4);
      for (const line of spine) {
        expect(line.x1).toBe(width / 2);
        expect(line.x2).toBe(width / 2);
      }
      expect(chart.boxes.slice(0, 4).map((b) => b.id)).toEqual([
        "office:3",
        "office:1",
        "office:2",
        "area:core",
      ]);
      expect(chart.boxes.filter((b) => b.role === "unit")).toHaveLength(24);
      const team = chart.boxes.filter((b) => b.role === "member");
      expect(team).toHaveLength(2);
      expect(team[0].x).toBeLessThan(width / 2);
      expect(team[1].x).toBeGreaterThan(width / 2);
      expect(team[0].x + team[1].x).toBeCloseTo(width);
      expect(team[0].anchor + team[1].anchor).toBeCloseTo(team[0].width);
      expect(chart.boxes.some((b) => b.node.person?.id === "other2")).toBe(false);
      expect(new Set(team.map((b) => b.y)).size).toBe(1);
      expect(g.central?.people).toHaveLength(5);
      expect(g.directory).toHaveLength(3);
      expect(matchSelection(g, { person: "other2", area: "core" })).toBe(g.central);
      expect(matchSelection(g, { person: "other2" })).toBe(g.central);
      expect(g.visibleCount).toBe(30);
      const core = chart.boxes[3];
      for (const member of team) {
        expect(member.y - member.radius).toBeGreaterThan(core.bottom);
        expect(member.bottom).toBeLessThan(chart.fan);
        const left = member.x - member.anchor;
        const right = left + member.width;
        expect(core.x < left || core.x > right).toBe(true);
        expect(g.parents.has(member.id)).toBe(false);
      }
      expect(chart.boxes.some((b) => g.directory.includes(b.node))).toBe(false);
      expect(new Set(chart.segments.flatMap((s) => s.edges)).size).toBe(27);
      expect(directional(chart.boxes, "office:3", "ArrowDown")?.id).toBe("office:1");
      expect(chart.boxes.every((b) => b.bottom <= height)).toBe(true);
    }
  });
  it.each([0, 1, 2, 3, 4])(
    "mantém o centro com %i cargos laterais, inclusive em larguras ímpares",
    (count) => {
      const d = source();
      for (let i = 0; i < count; i++) {
        const id = "officer" + i;
        d.people.push({ id, name: "Pessoa " + i, portrait: null });
        d.links.push({
          id,
          commissionId: "core",
          kind: "office",
          title: "Cargo " + i,
          personId: id,
        });
      }
      const g = buildGraph(d);
      for (const width of [361, 769, 1365]) {
        const { boxes } = layout(g, g.branches, width, 700);
        for (const b of boxes.filter((n) => n.role === "axis")) expect(b.x).toBe(width / 2);
        for (const b of boxes.filter((n) => n.role === "member")) {
          const left = b.x - b.anchor;
          expect(left + b.width < width / 2 || left > width / 2).toBe(true);
          expect(left).toBeGreaterThan(0);
          expect(left + b.width).toBeLessThan(width);
        }
      }
    },
  );
  it("exibe o último resultado e percorre os vizinhos com o teclado", () => {
    const g = buildGraph(source(62));
    const chart = layout(g, g.branches, 1440, 720);
    expect(chart.boxes.at(-1)?.id).toBe("area:61");
    expect(directional(chart.boxes, "office:1", "ArrowDown")?.id).toBe("office:2");
    expect(directional(chart.boxes, "area:61", "ArrowLeft")?.id).toBe("area:60");
  });
  it("usa lista legível para ampliação de texto e altura extrema", () => {
    const g = buildGraph(source());
    expect(layout(g, g.branches, 1280, 720, undefined, 32).linear).toBe(true);
    expect(layout(g, g.branches, 390, 248).linear).toBe(true);
    expect(
      captionLines("Nome de teste " + "W".repeat(45), 128, 16, true, (s) => s.length * 10),
    ).toBeGreaterThan(3);
  });
  it("guarda a parte compartilhada das ligações uma única vez", () => {
    const g = buildGraph(source());
    const { segments } = layout(g, g.branches, 1440, 740);
    expect(new Set(segments.map((s) => [s.x1, s.y1, s.x2, s.y2].join(","))).size).toBe(
      segments.length,
    );
    expect(segments.some((s) => s.edges.includes("e1") && s.edges.includes("e7"))).toBe(true);
  });
});
