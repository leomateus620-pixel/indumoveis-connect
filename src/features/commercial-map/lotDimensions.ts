import type { MapEntity, Point } from "./data/territory";
import { pointInPolygon } from "./geometry";

/** Texts already formatted from the confirmed record of one lot. The street is
 * the documented frontage, never a side of the screen. */
export type LotEdgeMeasure = { frontage: string; side: string; street: string };
export type LotEdgeMeasures = ReadonlyMap<string, LotEdgeMeasure>;
export type DimensionAxis = "frontage" | "side";
export type LotDimensionEdge = {
  lotId: string;
  axis: DimensionAxis;
  text: string;
  a: Point;
  b: Point;
  /** A point inside the lot: the text stays on this side of the edge. */
  inside: Point;
};
export type ScreenDimension = Omit<LotDimensionEdge, "a" | "b" | "inside"> & {
  a: Point;
  b: Point;
  inside: Point;
};
export type DimensionBox = { left: number; top: number; right: number; bottom: number };
export type PlacedDimension = {
  lotId: string;
  axis: DimensionAxis;
  text: string;
  x: number;
  y: number;
  /** Degrees, always inside [-90, 90): the text is never upside down. */
  angle: number;
  length: number;
  /** Direction of the lot interior on the rotated vertical axis. */
  sign: 1 | -1;
  box: DimensionBox;
  selected: boolean;
  visible: boolean;
};

/** In the 3D view the dimensions read as a plan, so they appear only while the
 * camera is this close to vertical (radians from straight down). */
export const DIMENSION_MAX_POLAR = 0.62;

/** Screen pixels. The drawing has no metre scale: nothing here is measured. */
export const DIMENSION_STYLE = {
  fontPixels: 11,
  characterPixels: 6.2,
  textInset: 12,
  lineInset: 4.5,
  lineMargin: 5,
  clearance: 26,
  selectedClearance: 4,
  collisionMargin: 2,
} as const;

function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  );
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}
function polygonDistance(p: Point, polygon: readonly Point[]) {
  if (pointInPolygon(p, polygon as Point[])) return 0;
  return Math.min(
    ...polygon.map((a, i) => segmentDistance(p, a, polygon[(i + 1) % polygon.length])),
  );
}

/** The frontage is the edge that meets the documented street in the drawing;
 * the side is a neighbouring edge, preferably the free one of a corner. A lot
 * without an individual divisa or without a street to anchor gets no edge. */
export function lotDimensionEdges(
  entity: MapEntity,
  entities: readonly MapEntity[],
  measure: LotEdgeMeasure | undefined,
): LotDimensionEdge[] {
  if (!measure || entity.kind !== "lot" || entity.schematicBoundary || entity.polygon.length < 4)
    return [];
  const road = entities.find((item) => item.kind === "road" && item.label === measure.street);
  if (!road) return [];
  const polygon = entity.polygon;
  const inside: Point = [
    polygon.reduce((sum, p) => sum + p[0], 0) / polygon.length,
    polygon.reduce((sum, p) => sum + p[1], 0) / polygon.length,
  ];
  const edges = polygon.map((a, index) => {
    const b = polygon[(index + 1) % polygon.length];
    const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return { index, a, b, mid, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const shortest = Math.min(...edges.map((edge) => edge.length));
  const facing = edges
    .map((edge) => {
      // Step out of the lot before measuring: a street touching only a corner
      // of a lateral edge must not win over the face that runs along it.
      const out = Math.hypot(edge.mid[0] - inside[0], edge.mid[1] - inside[1]) || 1;
      const probe: Point = [
        edge.mid[0] + ((edge.mid[0] - inside[0]) / out) * shortest * 0.15,
        edge.mid[1] + ((edge.mid[1] - inside[1]) / out) * shortest * 0.15,
      ];
      return { edge, gap: polygonDistance(probe, road.polygon) };
    })
    .sort((x, y) => x.gap - y.gap)[0];
  if (!facing || facing.gap > shortest * 0.5) return [];
  const front = facing.edge;
  const others = entities.filter((item) => item.kind === "lot" && item.id !== entity.id);
  const free = (mid: Point) =>
    !others.some((lot) => polygonDistance(mid, lot.polygon) < shortest * 0.02);
  const neighbours = [
    edges[(front.index + 1) % edges.length],
    edges[(front.index + edges.length - 1) % edges.length],
  ];
  const side = neighbours.sort(
    (x, y) =>
      Number(free(y.mid)) - Number(free(x.mid)) || y.mid[0] - x.mid[0] || y.mid[1] - x.mid[1],
  )[0];
  return [
    { lotId: entity.id, axis: "frontage", text: measure.frontage, a: front.a, b: front.b, inside },
    { lotId: entity.id, axis: "side", text: measure.side, a: side.a, b: side.b, inside },
  ];
}

export function allLotDimensionEdges(entities: readonly MapEntity[], measures?: LotEdgeMeasures) {
  if (!measures?.size) return [];
  return entities.flatMap((entity) => lotDimensionEdges(entity, entities, measures.get(entity.id)));
}

/** Any baseline direction, read left to right. An upright edge always reads
 * bottom to top, as on a printed plan: within three degrees of vertical the
 * text snaps to it, so a moving camera cannot flip it back and forth. */
export function readableAngle(degrees: number) {
  let angle = ((degrees % 360) + 360) % 360;
  if (angle > 180) angle -= 360;
  if (angle > 90) angle -= 180;
  if (angle <= -90) angle += 180;
  return Math.abs(angle) > 87 ? -90 : angle;
}

export function dimensionTextWidth(text: string) {
  return text.length * DIMENSION_STYLE.characterPixels;
}

const overlaps = (a: DimensionBox, b: DimensionBox, margin: number) =>
  a.left < b.right + margin &&
  a.right > b.left - margin &&
  a.top < b.bottom + margin &&
  a.bottom > b.top - margin;

/** Places every dimension from the edge as it is drawn now, so it follows pan,
 * zoom and rotation. The selected lot comes first and keeps both of its
 * dimensions; a neighbour that would collide with them is left out. */
export function layoutDimensions(
  items: readonly ScreenDimension[],
  options: {
    selectedId?: string | null;
    obstacles?: readonly DimensionBox[];
    viewport?: { width: number; height: number };
  } = {},
): PlacedDimension[] {
  const style = DIMENSION_STYLE;
  const placed = items.map((item) => {
    const dx = item.b[0] - item.a[0],
      dy = item.b[1] - item.a[1];
    const length = Math.hypot(dx, dy);
    const angle = readableAngle((Math.atan2(dy, dx) * 180) / Math.PI);
    const radians = (angle * Math.PI) / 180;
    const cos = Math.cos(radians),
      sin = Math.sin(radians);
    const midX = (item.a[0] + item.b[0]) / 2,
      midY = (item.a[1] + item.b[1]) / 2;
    const depth = (item.inside[0] - midX) * -sin + (item.inside[1] - midY) * cos;
    const sign: 1 | -1 = depth >= 0 ? 1 : -1;
    const x = midX - sin * sign * style.textInset,
      y = midY + cos * sign * style.textInset;
    const halfWidth = dimensionTextWidth(item.text) / 2,
      halfHeight = (style.fontPixels * 1.15) / 2;
    const spanX = Math.abs(cos) * halfWidth + Math.abs(sin) * halfHeight,
      spanY = Math.abs(sin) * halfWidth + Math.abs(cos) * halfHeight;
    const selected = item.lotId === options.selectedId;
    const finite = Number.isFinite(x + y + length);
    return {
      lotId: item.lotId,
      axis: item.axis,
      text: item.text,
      x: midX,
      y: midY,
      angle,
      length,
      sign,
      box: { left: x - spanX, right: x + spanX, top: y - spanY, bottom: y + spanY },
      selected,
      // The edge must hold the text and the lot must be deep enough for it.
      visible:
        finite &&
        length >=
          dimensionTextWidth(item.text) + (selected ? style.selectedClearance : style.clearance) &&
        Math.abs(depth) >= style.textInset + style.fontPixels,
    } satisfies PlacedDimension;
  });
  const accepted: DimensionBox[] = [];
  const order = placed
    .map((item, index) => ({ item, index }))
    .sort((a, b) => Number(b.item.selected) - Number(a.item.selected) || a.index - b.index);
  for (const { item } of order) {
    if (!item.visible) continue;
    const { box } = item;
    const view = options.viewport;
    if (view && (box.right < 0 || box.left > view.width || box.bottom < 0 || box.top > view.height))
      item.visible = false;
    else if (
      !item.selected &&
      (accepted.some((other) => overlaps(box, other, style.collisionMargin)) ||
        options.obstacles?.some((other) => overlaps(box, other, style.collisionMargin)))
    )
      item.visible = false;
    if (item.visible) accepted.push(box);
  }
  return placed;
}

const SVG = "http://www.w3.org/2000/svg";
export type DimensionNode = { edge: LotDimensionEdge; group: SVGGElement };

/** Imperative twin of the markup in Map2D, for the overlay above the 3D canvas. */
export function createDimensionNodes(parent: SVGElement, edges: readonly LotDimensionEdge[]) {
  parent.replaceChildren();
  return edges.map((edge) => {
    const group = document.createElementNS(SVG, "g");
    group.setAttribute("data-dimension-lot", edge.lotId);
    group.setAttribute("data-axis", edge.axis);
    group.style.visibility = "hidden";
    for (const name of ["im-dimension-casing", "im-dimension-line"]) {
      const line = document.createElementNS(SVG, "line");
      line.setAttribute("class", name);
      group.appendChild(line);
    }
    const text = document.createElementNS(SVG, "text");
    text.textContent = edge.text;
    group.appendChild(text);
    parent.appendChild(group);
    return { edge, group };
  });
}

/** `unit` is the size of one screen pixel in the coordinates of the parent. */
export function applyDimensionLayout(
  nodes: readonly DimensionNode[],
  placed: readonly PlacedDimension[],
  toParent: (point: Point) => Point,
  unit: number,
) {
  nodes.forEach(({ group }, index) => {
    const item = placed[index];
    if (!item?.visible) {
      group.style.visibility = "hidden";
      return;
    }
    const [x, y] = toParent([item.x, item.y]);
    group.setAttribute(
      "transform",
      `translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${item.angle.toFixed(2)}) scale(${unit})`,
    );
    group.setAttribute("data-angle", item.angle.toFixed(2));
    group.classList.toggle("is-selected", item.selected);
    const half = Math.max(0, item.length / 2 - DIMENSION_STYLE.lineMargin);
    for (const line of group.querySelectorAll("line")) {
      line.setAttribute("x1", String(-half));
      line.setAttribute("x2", String(half));
      line.setAttribute("y1", String(item.sign * DIMENSION_STYLE.lineInset));
      line.setAttribute("y2", String(item.sign * DIMENSION_STYLE.lineInset));
    }
    group.querySelector("text")?.setAttribute("y", String(item.sign * DIMENSION_STYLE.textInset));
    group.style.visibility = "visible";
  });
}
