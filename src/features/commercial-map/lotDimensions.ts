import type { CommercialLot } from "@/lib/commercial";
import { V1_LOT_FACES, type MapEntity, type Point } from "./data/territory";
import { pointInPolygon } from "./geometry";
import { edgeMeasure, mapArea } from "./measurements";

type Segment = { a: Point; b: Point };
type LotEdgeMeasure = NonNullable<ReturnType<typeof edgeMeasure>>;
type LotDimensionEdge = Segment & {
  spaceId: string;
  lotId: string;
  axis: "frontage" | "side";
  text: string;
  inside: Point;
  alternate?: Segment;
};
export type LotAnnotation = {
  spaceId: string;
  lotId: string;
  number: string;
  area: string;
  sold: boolean;
  polygon: Point[];
  inside: Point;
  edges: LotDimensionEdge[];
};

function same(a: Point, b: Point) {
  return a[0] === b[0] && a[1] === b[1];
}

/** Verified V1 rectangles only. Check the four authored segments against the
 * actual ring (either winding) and the named street, never camera direction.
 * The 0.10 drawing-unit probe crosses the ink gap of <= 1 PDF point. */
export function lotDimensionEdges(
  entity: MapEntity,
  entities: readonly MapEntity[],
  measure?: LotEdgeMeasure,
): LotDimensionEdge[] {
  const { polygon, id: lotId, anchor: inside } = entity;
  const face = V1_LOT_FACES.get(lotId);
  if (
    !measure ||
    !face ||
    entity.kind !== "lot" ||
    entity.schematicBoundary ||
    polygon.length !== 4 ||
    measure.geometryId !== lotId ||
    measure.number !== entity.numbers?.[0] ||
    measure.areaM2 !== entity.declaredAreaM2 ||
    measure.street !== face.street ||
    // 0029 identifies both records by the same page, block, face and street.
    measure.locators.some(
      (locator) => locator !== `p. 1 · Quadra ${face.block} · face ${face.face} · ${face.street}`,
    )
  )
    return [];
  const road = entities.find((e) => e.kind === "road" && e.label === face.street);
  if (!road) return [];
  const [left, right] = face.front,
    [rearLeft, rearRight] = face.back;
  const ring = [left, right, rearRight, rearLeft];
  if (
    !ring.every((a, i) => {
      const b = ring[(i + 1) % 4];
      return polygon.some(
        (p, j) => same(p, a) && (same(polygon[(j + 1) % 4], b) || same(polygon[(j + 3) % 4], b)),
      );
    })
  )
    return [];
  const offset = face.face === "Norte" ? -0.1 : 0.1;
  if (
    ![0.1, 0.5, 0.9].every((t) =>
      pointInPolygon([left[0] + (right[0] - left[0]) * t, left[1] + offset], road.polygon),
    )
  )
    return [];
  const base = { spaceId: measure.spaceId, lotId, inside };
  return [
    { ...base, axis: "frontage", text: "Frente · " + measure.frontage, a: left, b: right },
    {
      ...base,
      axis: "side",
      text: "Lateral · " + measure.side,
      a: left,
      b: rearLeft,
      alternate: { a: right, b: rearRight },
    },
  ];
}

/** Prepared once per reconciled inventory, independent of selection/zoom.
 * Only an individual declared area can appear inside an individual polygon. */
export function lotAnnotations(
  entities: readonly MapEntity[],
  lots?: ReadonlyMap<string, CommercialLot>,
): LotAnnotation[] {
  if (!lots?.size) return [];
  const counts = new Map<string, number>();
  for (const lot of lots.values()) counts.set(lot.id, (counts.get(lot.id) ?? 0) + 1);
  const result: LotAnnotation[] = [];
  for (const entity of entities) {
    if (entity.kind !== "lot" || entity.schematicBoundary) continue;
    const lot = lots.get(entity.id);
    if (!lot || counts.get(lot.id) !== 1) continue;
    const data = mapArea(lot);
    if (
      !data ||
      data.geometryId !== entity.id ||
      data.number !== entity.numbers?.[0] ||
      data.areaM2 !== entity.declaredAreaM2
    )
      continue;
    result.push({
      spaceId: data.spaceId,
      lotId: entity.id,
      number: String(data.number).padStart(2, "0"),
      area: data.area,
      sold: lot.status === "vendido",
      polygon: entity.polygon,
      inside: entity.anchor,
      edges: lotDimensionEdges(entity, entities, edgeMeasure(lot) ?? undefined),
    });
  }
  return result;
}

export type ScreenDimension = Segment &
  Pick<LotDimensionEdge, "lotId" | "axis" | "text" | "inside" | "alternate">;
export type DimensionBox = { left: number; top: number; right: number; bottom: number };
type Viewport = { width: number; height: number; top?: number };
export type AnnotationView = {
  selectedId?: string | null;
  viewport: Viewport;
  project: (p: Point) => Point;
};
const dimensionInset = 19;
// Separating axes for the rotated label and an upright obstacle. Testing
// just the outer box hides perfectly readable sides at oblique angles.
function overlaps(line: ReturnType<typeof place>, b: DimensionBox) {
  const a = line.box;
  const w = (b.right - b.left) / 2,
    h = (b.bottom - b.top) / 2;
  const dx = (a.left + a.right - b.left - b.right) / 2,
    dy = (a.top + a.bottom - b.top - b.bottom) / 2;
  if (
    Math.abs(dx) >= (a.right - a.left) / 2 + w + 3 ||
    Math.abs(dy) >= (a.bottom - a.top) / 2 + h + 3
  )
    return false;
  const r = (line.angle * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return (
    Math.abs(dx * c + dy * s) < line.labelWidth / 2 + w * Math.abs(c) + h * Math.abs(s) + 3 &&
    Math.abs(dy * c - dx * s) < (line.compact ? 12 : 15) + w * Math.abs(s) + h * Math.abs(c)
  );
}
function fits(box: DimensionBox, view: Viewport) {
  return (
    box.left >= 2 &&
    box.right <= view.width - 2 &&
    box.top >= (view.top ?? 0) + 2 &&
    box.bottom <= view.height - 2
  );
}

/** Keep near-vertical lettering stable. Only the lettering snaps; the line
 * and both terminals retain the precise projected direction. */
export function readableAngle(degrees: number) {
  const angle = ((((degrees + 90) % 180) + 180) % 180) - 90;
  return Math.abs(angle) > 87 ? -90 : angle;
}

function place(item: ScreenDimension, seg: Segment, selected: boolean) {
  const dx = seg.b[0] - seg.a[0],
    dy = seg.b[1] - seg.a[1];
  const length = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const textAngle = readableAngle(angle);
  const x = (seg.a[0] + seg.b[0]) / 2,
    y = (seg.a[1] + seg.b[1]) / 2;
  const cos = dx / length,
    sin = dy / length;
  const depth = (item.inside[0] - x) * -sin + (item.inside[1] - y) * cos;
  const sign = depth >= 0 ? 1 : -1;
  const compact = selected && (length < 154 || Math.abs(depth) < 76);
  const inset = compact ? 13 : dimensionInset;
  const cx = x - sin * sign * inset,
    cy = y + cos * sign * inset;
  const labelWidth =
    Math.ceil(item.text.length * (compact ? 5.5 : selected ? 6.65 : 6.1)) + (compact ? 9 : 14);
  const halfHeight = compact ? 10 : 12;
  const r = (textAngle * Math.PI) / 180;
  const spanX = (Math.abs(Math.cos(r)) * labelWidth) / 2 + Math.abs(Math.sin(r)) * halfHeight;
  const spanY = (Math.abs(Math.sin(r)) * labelWidth) / 2 + Math.abs(Math.cos(r)) * halfHeight;
  return {
    lotId: item.lotId,
    axis: item.axis,
    selected,
    x,
    y,
    angle: textAngle,
    lineAngle: angle,
    sign,
    length,
    labelWidth,
    compact,
    inset,
    box: { left: cx - spanX, top: cy - spanY, right: cx + spanX, bottom: cy + spanY },
    visible:
      Number.isFinite(length + depth) &&
      length >= labelWidth + (compact ? 18 : selected ? 24 : 40) &&
      Math.abs(depth) >= (selected ? 46 : 61),
  };
}

export function layoutDimensions(
  items: readonly ScreenDimension[],
  options: {
    selectedId?: string | null;
    obstacles?: readonly DimensionBox[];
    viewport?: Viewport;
  } = {},
) {
  const accepted: DimensionBox[] = [];
  const candidates = items.map((item, index) => ({
    item,
    index,
    selected: item.lotId === options.selectedId,
  }));
  candidates.sort((a, b) => Number(b.selected) - Number(a.selected));
  const placed: ReturnType<typeof place>[] = [];
  for (const { item, index, selected } of candidates) {
    let line = place(item, item, selected);
    // Keep the west side of V1 through rotation. Only use its documented twin
    // if the label itself falls behind the sheet or outside the usable view.
    if (item.alternate && options.viewport && !fits(line.box, options.viewport)) {
      line = place(item, item.alternate, selected);
    }
    if (
      line.visible &&
      ((options.viewport && !fits(line.box, options.viewport)) ||
        accepted.some((other) => overlaps(line, other)) ||
        options.obstacles?.some((other) => overlaps(line, other)))
    )
      line.visible = false;
    if (line.visible) accepted.push(line.box);
    placed[index] = line;
  }
  return placed;
}

export function projectAnnotations(
  lots: readonly LotAnnotation[],
  { project, viewport, selectedId }: AnnotationView,
) {
  const centers = new Map<string, Point>();
  const obstacles: DimensionBox[] = [];
  const items: ScreenDimension[] = [];
  const segment = ({ a, b }: Segment) => ({ a: project(a), b: project(b) });
  for (const lot of lots) {
    const inside = project(lot.inside);
    const [x, y] = inside;
    const selected = lot.lotId === selectedId;
    const w = selected ? 31 : 29,
      h = selected ? 24 : 22;
    const box = { left: x - w, right: x + w, top: y - h, bottom: y + h };
    if (!fits(box, viewport)) continue;
    const polygon = lot.polygon.map(project);
    if (
      polygon.some((p) => !Number.isFinite(p[0] + p[1])) ||
      ![x - w, x + w].every((u) => [y - h, y + h].every((v) => pointInPolygon([u, v], polygon)))
    )
      continue;
    centers.set(lot.lotId, inside);
    obstacles.push(box);
    // Do not leave a single long side floating among far-away numbers.
    const near = polygon.every(([u, v], i) => {
      const [u2, v2] = polygon[(i + 1) % polygon.length];
      return Math.hypot(u2 - u, v2 - v) >= (selected ? 110 : 147);
    });
    if (near)
      for (const edge of lot.edges)
        items.push({
          ...edge,
          ...segment(edge),
          inside,
          alternate: edge.alternate && segment(edge.alternate),
        });
  }
  return { centers, lines: layoutDimensions(items, { viewport, selectedId, obstacles }) };
}

// CSS pixels relative to the stage, below the floating navigation dock.
export function annotationViewport(
  width: number,
  height: number,
  insets: { right: number; bottom: number },
) {
  return { width: width - insets.right, height: height - insets.bottom, top: 66 };
}
