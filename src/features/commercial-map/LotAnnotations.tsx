import { forwardRef, memo, useImperativeHandle, useRef } from "react";
import { SoldLotCheck } from "./CommercialLotLegend";
import type { Point } from "./data/territory";
import { projectAnnotations, type AnnotationView, type LotAnnotation } from "./lotDimensions";

export type AnnotationLayer = {
  draw(
    view: AnnotationView,
    toParent?: (point: Point) => Point,
    unit?: number,
  ): ReadonlyMap<string, Point>;
};
const identity = (point: Point) => point;
const empty: LotAnnotation[] = [];
function show(node: SVGGElement, visible: boolean) {
  const value = visible ? "visible" : "hidden";
  if (node.style.visibility !== value) node.style.visibility = value;
}

/** Both projections reuse exactly the same SVG. React owns content, the
 * existing camera frame updates only transforms, visibility and line lengths. */
export const LotAnnotations = memo(
  forwardRef<AnnotationLayer, { lots?: readonly LotAnnotation[] }>(function LotAnnotations(
    { lots = empty },
    ref,
  ) {
    const layer = useRef<SVGGElement>(null);
    useImperativeHandle(ref, () => {
      const nodes = lots.map((lot, index) => {
        const group = layer.current!.children[index] as SVGGElement;
        const center = group.children[0] as SVGGElement;
        const edges = Array.from(
          group.querySelectorAll<SVGGElement>("[data-dimension-lot]"),
          (edge) => ({
            edge,
            id: lot.lotId + edge.dataset.axis,
            label: edge.children[1],
            background: edge.querySelector("rect")!,
            lines: edge.querySelectorAll("line"),
            ticks: edge.querySelectorAll("path"),
          }),
        );
        return { lot, group, center, edges };
      });
      return {
        draw(view, toParent = identity, unit = 1) {
          const { centers, lines } = projectAnnotations(lots, view);
          const positions = new Map(lines.map((line) => [line.lotId + line.axis, line]));
          for (const { lot, group, center, edges } of nodes) {
            const point = centers.get(lot.lotId);
            if (group.style.display !== (point ? "" : "none"))
              group.style.display = point ? "" : "none";
            if (!point) continue;
            group.classList.toggle("is-selected", lot.lotId === view.selectedId);
            const [x, y] = toParent(point);
            center.setAttribute("transform", `translate(${x} ${y}) scale(${unit})`);
            for (const { id, edge, label, background, lines: strokes, ticks } of edges) {
              const line = positions.get(id);
              show(edge, !!line?.visible);
              if (!line?.visible) continue;
              const [mx, my] = toParent([line.x, line.y]);
              edge.setAttribute(
                "transform",
                `translate(${mx} ${my}) scale(${unit}) rotate(${line.lineAngle}) translate(0 ${line.sign * line.inset})`,
              );
              edge.classList.toggle("is-compact", line.compact);
              edge.setAttribute("data-angle", String(line.angle));
              label.setAttribute("transform", `rotate(${line.angle - line.lineAngle})`);
              background.setAttribute("y", line.compact ? "-9" : "-11");
              background.setAttribute("height", line.compact ? "18" : "22");
              background.setAttribute("width", String(line.labelWidth));
              background.setAttribute("x", String(-line.labelWidth / 2));
              const half = line.length / 2 - 8;
              for (const stroke of strokes) {
                stroke.setAttribute("x1", String(-half));
                stroke.setAttribute("x2", String(half));
              }
              for (const tick of ticks) tick.setAttribute("d", `M${-half} -6v12 M${half} -6v12`);
            }
          }
          return centers;
        },
      };
    }, [lots]);
    return (
      <g ref={layer} className="im-map-dimensions" pointerEvents="none" aria-hidden="true">
        {lots.map((lot) => (
          <g key={lot.spaceId} style={{ display: "none" }} data-annotation={lot.lotId}>
            <g data-area-lot={lot.lotId}>
              <text className="im-annotation-number" x={lot.sold ? -7 : 0} y="-9">
                {lot.number}
              </text>
              {lot.sold && <SoldLotCheck x={9} y={-16} size={14} />}
              <text className="im-annotation-area" y="12">
                {lot.area}
              </text>
            </g>
            {lot.edges.map((e) => (
              <g key={e.axis} data-dimension-lot={lot.lotId} data-axis={e.axis}>
                <g fill="none">
                  <line className="im-dimension-casing" />
                  <line className="im-dimension-line" />
                  <path className="im-dimension-casing" />
                  <path className="im-dimension-line" />
                </g>
                <g>
                  <rect y="-11" height="22" rx="7" />
                  <text>{e.text}</text>
                </g>
              </g>
            ))}
          </g>
        ))}
      </g>
    );
  }),
);
