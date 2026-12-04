import { boundaryPath } from "@/features/commercial-map/commercialPresentation";
import { polygonBounds } from "@/features/commercial-map/geometry";
import type { PavilionSoldGroup } from "./sold-group";

export function PavilionSoldOutline({
  group,
  selectedCode,
}: {
  group: PavilionSoldGroup;
  selectedCode?: string;
}) {
  const label = group.label;
  const labelPlacement =
    label &&
    group.members.find((environment) => {
      const part = environment.parts.find(({ kind }) => kind === "interior");
      if (!part) return false;
      const bounds = polygonBounds(part.polygon);
      return bounds.maxX - bounds.minX > label.length * 5.5 + 12 && bounds.maxY - bounds.minY > 32;
    });
  return (
    <g aria-hidden="true" pointerEvents="none" data-sale-outline="true">
      <path
        className="arq-sold-outline"
        d={boundaryPath(group.outline)}
        fill="none"
        stroke="#b66d20"
        strokeWidth={3}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {group.members
        .find((member) => member.code === selectedCode)
        ?.parts.filter((part) => part.kind === "interior")
        .map((part) => (
          <path
            key={part.id}
            d={part.path}
            fill="none"
            stroke="#224f66"
            strokeWidth={2}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      {labelPlacement && (
        <text
          x={labelPlacement.label[0]}
          y={labelPlacement.label[1] + 17}
          textAnchor="middle"
          className="arq-sold-group-label"
          fill="#59310e"
          fontSize={10}
          fontWeight={700}
        >
          {label}
        </text>
      )}
    </g>
  );
}
