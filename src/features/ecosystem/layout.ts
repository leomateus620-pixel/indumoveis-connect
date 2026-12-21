import { type Node, type Edge, type Graph } from "./graph";

export type Measurement = (text: string, size: number, bold: boolean) => number;
export type Box = {
  id: string;
  node: Node;
  x: number;
  y: number;
  radius: number;
  width: number;
  bottom: number;
  nameSize: number;
  captionSize: number;
  role: "axis" | "member" | "unit";
  row: number;
  // Distance from the button's left edge to the centre of its medallion.
  anchor: number;
  side?: "left" | "right";
  label: string;
  caption: string;
};
export type Segment = { x1: number; y1: number; x2: number; y2: number; edges: string[] };
const fallback: Measurement = (text, size) => text.length * size * 0.58;

export function captionLines(
  label: string,
  width: number,
  font: number,
  strong: boolean,
  measure: Measurement,
) {
  if (!label) return 0;
  let lines = 1,
    line = "";
  for (const word of label.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (measure(next, font, strong) <= width) {
      line = next;
      continue;
    }
    if (line) lines++;
    line = word;
    if (measure(word, font, strong) > width) {
      line = "";
      for (const char of word) {
        if (measure(line + char, font, strong) > width) {
          lines++;
          line = "";
        }
        line += char;
      }
    }
  }
  return lines;
}

// Shorten a current caption only when the official wording cannot fit the available space.
// The accessible name and the details always use the complete source text.
function abbreviated(node: Node) {
  if (node.kind === "office") return node.subtitle.replace(/ da Indumóveis$/iu, "");
  if (node.kind === "central") return node.subtitle;
  return (node.area?.name ?? node.subtitle)
    .replace(/^Comissão (?:d[aeo]s? )?/iu, "")
    .replace(/^(Espaço|Mostra|Concurso de|Acolhimento e|Salão d[eo]) /iu, "")
    .replace(
      / (?:Indumóveis|de Recursos|e Divulgação|e Suprimentos|e Informática|e Ambientação do Parque)$/iu,
      "",
    );
}

function captions(
  node: Node,
  w: number,
  font: number,
  sub: number,
  available: number,
  measure: Measurement,
) {
  const words = node.title.split(" ");
  const shortName =
    node.person && words.length > 2 ? [words[0], words.at(-1)].join(" ") : node.title;
  const shortRole = abbreviated(node);
  const name = node.person ? shortName : shortRole;
  const role = node.person ? shortRole : node.people.length > 1 ? node.subtitle : "";
  const variants = [
    [node.title, node.subtitle],
    [node.title, role],
    [name, node.person ? node.subtitle : role],
    [name, role],
    [node.person && words.length > 1 ? words[0] + " " + words.at(-1)?.[0] + "." : name, role],
    [node.person ? words[0] : name, role],
    [shortRole, ""],
    [node.person ? words[0] : "", ""],
    ["", ""],
  ];
  for (const [label, caption] of variants) {
    const h =
      captionLines(label, w - 3, font, true, measure) * font * 1.22 +
      (caption ? 2 + captionLines(caption, w - 3, sub, false, measure) * sub * 1.2 : 0);
    if (h <= available) return { label, caption, text: h };
  }
  return { label: "", caption: "", text: 0 };
}

export type Layout = ReturnType<typeof layout>;
export function layout(
  graph: Graph,
  units: Node[],
  width: number,
  height: number,
  measure: Measurement = fallback,
  baseFont = 16,
) {
  const linear = baseFont > 24 || width < 285 || height < 270;
  const mobile = width < 600,
    wide = width >= 940;
  const outer = mobile ? 6 : Math.max(13, width * 0.021);
  const compact = width < 900 || height < 600;
  const axis: Box[] = [],
    members: Box[] = [];
  const nodeGap = mobile ? 3 : compact ? 4 : 6;
  const grid = units;
  const count = graph.team.length;
  // Reserve equal slots on each side, including when an office is vacant.
  const pairs = Math.ceil(count / 2);
  const xAxis = width / 2;
  const memberPitch = Math.min(420, (xAxis - outer) / Math.max(1, pairs));
  const horizontal = memberPitch >= 280;
  const band = count ? Math.min(height * 0.135, horizontal ? 58 : 72) : 0;
  const levels = graph.axis.length;
  const head = levels
    ? Math.min(
        height * (grid.length ? (mobile ? 0.36 : 0.425) : 0.8),
        levels * (mobile ? 59 : 77) + band,
      )
    : 0;
  const step = (head - band) / Math.max(1, levels);
  const fan = head + Math.min(12, height * 0.015);
  const fanPad = Math.max(8, Math.min(18, height * 0.022));
  // One shared portrait column keeps both label columns flush even for smaller medallions.
  const axisRadius = Math.max(8, Math.floor(Math.min((step - 10) / 2, mobile ? 17 : 30)));
  const halfWidth = Math.min(325, xAxis - Math.max(outer, 10));
  for (const [i, node] of graph.axis.entries()) {
    const central = node.kind === "central";
    const radius = Math.min(axisRadius, mobile ? (central ? 15 : 17) : central ? 23 : i ? 27 : 30);
    const y = (i + 0.5) * step;
    const w = halfWidth - axisRadius - 14;
    let nameSize = Math.min(step * 0.34, mobile ? 12.5 : wide ? 20 : 16);
    let captionSize = Math.min(step * 0.2, mobile ? 9 : 10.5);
    const caption = wide && height >= 570 ? node.subtitle : abbreviated(node);
    const title = node.title;
    const heightOfLabel = () =>
      Math.max(
        captionLines(title, w - 3, nameSize, true, measure) * nameSize * 1.19,
        captionLines(caption.toUpperCase(), w - 3, captionSize * 1.12, true, measure) *
          captionSize *
          1.25,
      );
    while (heightOfLabel() > step - 4 && nameSize > 9) {
      nameSize -= 0.5;
      captionSize = Math.max(8, captionSize - 0.25);
    }
    const half = Math.max(radius, heightOfLabel() / 2);
    axis.push({
      id: node.id,
      node,
      x: xAxis,
      y,
      width: 2 * halfWidth,
      anchor: halfWidth,
      radius,
      bottom: y + half,
      nameSize,
      captionSize,
      role: "axis",
      row: -1,
      label: title,
      caption,
    });
  }
  for (const [i, node] of graph.team.entries()) {
    const radius = Math.max(
      8,
      Math.min(
        horizontal ? 20 : mobile ? 14 : 17,
        Math.floor(band * (horizontal ? 0.35 : 0.21)),
        memberPitch * 0.26,
      ),
    );
    const left = i % 2 === 0;
    const slot = Math.floor(i / 2);
    const w = horizontal ? Math.min(232, memberPitch - 2 * radius - 60) : memberPitch - 12;
    const span = horizontal ? w + radius * 2 + 14 : w;
    const offset = horizontal ? memberPitch - span + radius - 10 : memberPitch / 2;
    const x = xAxis + (left ? -1 : 1) * (slot * memberPitch + offset);
    const y = head - band + (horizontal ? band / 2 : radius + 5);
    const font = mobile ? 10.5 : horizontal ? 13.5 : 12;
    const sub = mobile ? 9.5 : horizontal ? 11.5 : 10.5;
    const { label, caption, text } = captions(
      node,
      w,
      font,
      sub,
      band - (horizontal ? 4 : radius * 2 + nodeGap + 8),
      measure,
    );
    members.push({
      id: node.id,
      node,
      x,
      y,
      width: span,
      anchor: horizontal ? (left ? span - radius : radius) : span / 2,
      side: horizontal ? (left ? "left" : "right") : undefined,
      radius,
      nameSize: font,
      captionSize: sub,
      role: "member",
      row: -1,
      label,
      caption,
      bottom: horizontal ? y + Math.max(radius, text / 2) : y + radius + nodeGap + text,
    });
  }
  const free = Math.max(1, height - fan - fanPad - 3);
  const limit = mobile ? 4 : width < 900 && height > width ? 6 : 8;
  const preferred = Math.ceil(Math.sqrt(((grid.length * (width - outer * 2)) / free) * 0.69));
  const columns = Math.min(
    Math.max(1, grid.length),
    grid.length <= 24 ? limit : Math.max(limit, preferred),
  );
  const rows = Math.max(1, Math.ceil(grid.length / columns));
  const pitch = (width - 2 * outer) / columns;
  const stepY = free / rows;
  const gap = Math.min(mobile ? 5 : 9, stepY * 0.11);
  const w = pitch - Math.min(mobile ? 10 : 18, pitch * 0.14);
  const nameSize = Math.min(
    mobile ? 10.5 : width > 1370 ? 14.5 : 13.5,
    Math.max(mobile ? 10 : 9, w * 0.114),
    Math.max(9, stepY * 0.146),
  );
  const captionSize = Math.min(mobile ? 9 : 12, Math.max(8.5, nameSize * 0.87));
  const radius = Math.max(
    3,
    Math.floor(Math.min(w * 0.38, stepY * (mobile ? 0.206 : 0.192), mobile ? 22 : 30)),
  );
  const placed = grid.map((node, i): Box => {
    const row = Math.floor(i / columns);
    const x = outer + ((i % columns) + 0.5) * pitch;
    const y = fan + fanPad + row * stepY + radius;
    const { label, caption, text } = captions(
      node,
      w,
      nameSize,
      captionSize,
      stepY - 2 * radius - gap - nodeGap,
      measure,
    );
    return {
      id: node.id,
      node,
      x,
      y,
      width: w,
      radius,
      nameSize,
      captionSize,
      role: "unit",
      row,
      label,
      caption,
      anchor: w / 2,
      bottom: y + radius + (text ? nodeGap + text : 0),
    };
  });
  const boxes = [...axis, ...members, ...placed];
  return {
    boxes,
    segments: linear ? [] : connect(boxes, graph.edges, pitch, fan),
    fan,
    linear,
    columns,
    rows,
    nodeGap,
    axisDiameter: axisRadius * 2,
  };
}

// Each segment keeps the IDs which actually traverse it. Adjacent horizontal spans are
// split at junctions before rendering, so a shared spine never gets a double stroke.
function connect(boxes: Box[], edges: Edge[], pitch: number, fan: number) {
  const byId = new Map(boxes.map((n) => [n.id, n]));
  const segments: Segment[] = [];
  const gutters = new Map<number, { y: number; edge: string }[]>();
  const trunks = new Map<string, { x: number; targets: { x: number; edge: string }[] }>();
  for (const edge of edges) {
    const a = byId.get(edge.from),
      b = byId.get(edge.to);
    if (!a || !b) continue;
    const line = (x1: number, y1: number, x2: number, y2: number) =>
      segments.push({ x1, y1, x2, y2, edges: [edge.id] });
    if (a.role === "axis" && b.role === "axis") {
      if (a.y < b.y && !boxes.some((n) => n.role === "axis" && n.y > a.y && n.y < b.y))
        line(a.x, a.y + a.radius + 2, b.x, b.y - b.radius - 2);
      continue;
    }
    if (b.role !== "unit") continue;
    const x = b.row === 0 ? b.x : b.x - pitch / 2;
    const trunk = trunks.get(a.id) ?? { x: a.x, targets: [] };
    if (a.role === "axis" && boxes.some((n) => n.role === "axis" && n.y > a.y)) continue;
    if (a.role === "unit") {
      // Nested branches exit through their own gutter, above all labels.
      trunk.x = a.x + pitch / 2;
      line(a.x + a.radius + 2, a.y, trunk.x, a.y);
      line(trunk.x, a.y, trunk.x, fan);
    }
    trunk.targets.push({ x, edge: edge.id });
    trunks.set(a.id, trunk);
    if (!b.row) line(x, fan, b.x, b.y - b.radius - 2);
    else {
      const arms = gutters.get(x) ?? [];
      arms.push({ y: b.y, edge: edge.id });
      gutters.set(x, arms);
      line(x, b.y, b.x + Math.sign(x - b.x) * (b.radius + 2), b.y);
    }
  }
  for (const [x, arms] of gutters) {
    let y = fan;
    for (const destination of [...new Set(arms.map((a) => a.y))].sort((a, b) => a - b)) {
      segments.push({
        x1: x,
        x2: x,
        y1: y,
        y2: destination,
        edges: arms.filter((a) => a.y >= destination).map((a) => a.edge),
      });
      y = destination;
    }
  }
  for (const [id, { x, targets }] of trunks) {
    const parent = byId.get(id)!;
    if (parent.role === "axis")
      segments.push({
        x1: x,
        x2: x,
        y1: parent.y + parent.radius + 2,
        y2: fan,
        edges: targets.map((t) => t.edge),
      });
    const marks = [...new Set([x, ...targets.map((t) => t.x)])].sort((a, b) => a - b);
    for (let i = 1; i < marks.length; i++) {
      const x1 = marks[i - 1],
        x2 = marks[i];
      const used = targets.filter((t) => Math.min(x, t.x) <= x1 && Math.max(x, t.x) >= x2);
      if (used.length) segments.push({ x1, x2, y1: fan, y2: fan, edges: used.map((t) => t.edge) });
    }
  }
  return segments;
}

export function directional(boxes: Box[], id: string, key: string) {
  const current = boxes.find((b) => b.id === id);
  if (!current) return;
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  const sign = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
  const sorted = boxes
    .map((b) => {
      const dx = b.x - current.x,
        dy = b.y - current.y;
      return { b, major: (horizontal ? dx : dy) * sign, minor: Math.abs(horizontal ? dy : dx) };
    })
    .filter((o) => o.major > 2)
    .sort((a, b) => a.major + 2 * a.minor - b.major - 2 * b.minor);
  return sorted[0]?.b;
}
