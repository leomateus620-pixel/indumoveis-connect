import { Check } from "lucide-react";
import { SPACE_STATUS } from "@/lib/format";
import { COMMERCIAL_STATUS_COLORS, SALES_MAP_COLORS, SOLD_MARKER } from "./visualTheme";

export function CommercialLotLegend({
  statuses,
  salesActive,
  pavilion,
  variant,
}: {
  statuses: Iterable<string>;
  salesActive?: boolean;
  pavilion?: number;
  variant?: "map-header" | "map-full";
}) {
  const present = new Set(statuses);
  const dense = pavilion === 3 || pavilion === 12;
  const known = Object.entries(SPACE_STATUS).filter(([key]) => {
    if (variant === "map-header") return key === "disponivel" || key === "vendido";
    return variant === "map-full" || present.has(key);
  });
  if (!known.length && !salesActive) return null;
  return (
    <ul
      className={`commercial-lot-legend${variant ? ` commercial-lot-legend-${variant}` : ""}`}
      aria-label="Legenda comercial"
    >
      {salesActive && variant !== "map-header" && (
        <li>
          <i style={{ backgroundColor: SALES_MAP_COLORS.selected }} aria-hidden="true" />
          Selecionado para venda
        </li>
      )}
      {known.map(([status, entry]) => (
        <li key={status}>
          <i
            aria-hidden="true"
            className={status === "vendido" && !pavilion ? "is-hatched" : undefined}
            style={{
              backgroundColor:
                status === "vendido"
                  ? dense
                    ? SOLD_MARKER.cell
                    : pavilion
                      ? SOLD_MARKER.plate
                      : SOLD_MARKER.grass
                  : !pavilion && status === "disponivel"
                    ? SOLD_MARKER.grass
                    : COMMERCIAL_STATUS_COLORS[status],
              backgroundImage:
                status === "vendido" && !pavilion
                  ? `repeating-linear-gradient(135deg, transparent 0 4.5px, ${SOLD_MARKER.hatch} 4.5px 6px)`
                  : undefined,
            }}
          >
            {pavilion && (status === "vendido" || status === "disponivel") && (
              <b style={{ color: status === "vendido" ? SOLD_MARKER.white : "#302c2f" }}>07</b>
            )}
            {status === "vendido" && !dense && pavilion !== 1 && (
              <Check size={10} strokeWidth={3} style={{ background: SOLD_MARKER.plate }} />
            )}
          </i>
          {entry.label}
        </li>
      ))}
    </ul>
  );
}

/** The lot remains the sole pointer target. Its accessible name carries the status. */
export function SoldLotCheck({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      data-sold-lot-check
      aria-hidden="true"
      pointerEvents="none"
    >
      <circle cx="8" cy="8" r="7.5" fill={SALES_MAP_COLORS.sold} stroke={SALES_MAP_COLORS.check} />
      <path
        d="m4.8 8.1 2.1 2.1 4.4-4.4"
        fill="none"
        stroke={SALES_MAP_COLORS.check}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
