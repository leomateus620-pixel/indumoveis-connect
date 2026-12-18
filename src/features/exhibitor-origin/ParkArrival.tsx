import { useMemo } from "react";
import {
  projectReferenceNode,
  REFERENCE_WAYS,
  URBAN_REFERENCE_PROVENANCE,
} from "@/features/commercial-map/urbanReference";
import { PARK_ACCESS } from "./model";

/** Esquema do entorno do parque a partir da referência OpenStreetMap já usada no mapa comercial. */
export function ParkArrival() {
  const drawing = useMemo(() => {
    const ways = Object.values(REFERENCE_WAYS).map((way) => ({
      major: /primary|secondary|trunk|tertiary/.test(way.tags["highway"] ?? ""),
      road: !!way.tags["highway"],
      points: way.nodes.map((id) => projectReferenceNode(id)),
    }));
    const all = ways.flatMap((way) => way.points);
    const xs = all.map((point) => point[0]);
    const ys = all.map((point) => point[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
    return { ways, box, gate: projectReferenceNode(PARK_ACCESS.osmNode) };
  }, []);
  const [x0, y0, x1, y1] = drawing.box;
  const pad = (x1 - x0) * 0.04;
  return (
    <figure className="ox-arrival">
      <svg
        viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}`}
        role="img"
        aria-label="Esquema das vias do entorno com o acesso veicular do parque em destaque"
      >
        {drawing.ways
          .filter((way) => way.road)
          .map((way, index) => (
            <polyline
              key={index}
              className={way.major ? "ox-arrival-major" : "ox-arrival-road"}
              points={way.points.map((point) => point.join(",")).join(" ")}
            />
          ))}
        <circle
          className="ox-arrival-halo"
          cx={drawing.gate[0]}
          cy={drawing.gate[1]}
          r={(x1 - x0) * 0.035}
        />
        <circle
          className="ox-arrival-gate"
          cx={drawing.gate[0]}
          cy={drawing.gate[1]}
          r={(x1 - x0) * 0.014}
        />
      </svg>
      <figcaption>
        <strong>Chegada ao parque</strong> · {PARK_ACCESS.label}, destino das rotas rodoviárias.
        Esquema do entorno sem escala cartográfica.{" "}
        <a href={URBAN_REFERENCE_PROVENANCE.copyrightUrl} target="_blank" rel="noreferrer">
          {URBAN_REFERENCE_PROVENANCE.attribution}
        </a>
      </figcaption>
    </figure>
  );
}
