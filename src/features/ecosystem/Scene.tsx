import { memo, type CSSProperties } from "react";
import {
  Aperture,
  BadgeCheck,
  Building2,
  CalendarDays,
  Car,
  ClipboardCheck,
  Code2,
  Compass,
  Flame,
  HandHeart,
  Handshake,
  HardHat,
  Headset,
  Lightbulb,
  Mail,
  MapPinned,
  Megaphone,
  Mic,
  Network,
  PanelsTopLeft,
  PenTool,
  Scale,
  ShieldCheck,
  Truck,
  UsersRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Portrait } from "@/components/app/Identity";
import type { Node } from "./graph";
import type { Box, Segment } from "./layout";

const symbols: Record<string, LucideIcon> = {
  imprensa: Mic,
  "marketing-divulgacao": Megaphone,
  comercializacao: Handshake,
  infraestrutura: HardHat,
  "captacao-recursos": HandHeart,
  credenciamento: BadgeCheck,
  "espaco-mao-na-massa": Wrench,
  recepcao: Headset,
  "logistica-suprimentos": Truck,
  "concurso-design-indumoveis": PenTool,
  "salao-imoveis": Building2,
  "mostra-arq-design": PanelsTopLeft,
  juridica: Scale,
  inovacao: Lightbulb,
  eventos: CalendarDays,
  servicos: MapPinned,
  seguranca: ShieldCheck,
  ppci: Flame,
  "acolhimento-voluntariado": HandHeart,
  "tecnologia-informatica": Code2,
  "arquitetura-ambientacao-parque": Compass,
  central: Network,
  "central-l12": Mail,
  "central-l28": Car,
  "central-l30": ClipboardCheck,
};
export function Badge({ node }: { node: Node }) {
  const Icon = symbols[node.area?.slug ?? ""] ?? (node.people.length ? UsersRound : Aperture);
  return (
    <span className="org-glyph">
      <Icon strokeWidth={1.65} aria-hidden />
    </span>
  );
}
export function Face({ node }: { node: Node }) {
  if (node.person) return <Portrait person={node.person} className="org-photo" />;
  if (node.people.length > 1 && node.kind !== "central")
    return (
      <span className="org-collective" data-count={Math.min(node.people.length, 3)}>
        {node.people.slice(0, 3).map((p) => (
          <Portrait key={p.id} className="org-photo" person={p} />
        ))}
      </span>
    );
  return <Badge node={node} />;
}
export function ChartNode({
  box,
  index,
  highlight,
  selected,
  activate,
  hover,
  focus,
}: {
  box: Box;
  index: number;
  highlight: boolean;
  selected: boolean;
  activate: () => void;
  hover: (id?: string) => void;
  focus: () => void;
}) {
  const { node, x, y, width, radius, nameSize, captionSize, role } = box;
  const axis = role === "axis";
  return (
    <button
      type="button"
      data-node={node.id}
      data-role={role}
      data-kind={node.kind}
      data-side={box.side}
      data-small={radius < 19}
      title={[node.title, node.subtitle].filter(Boolean).join(" · ")}
      data-lit={highlight}
      className="org-node"
      style={
        {
          "--size": radius * 2 + "px",
          "--width": width + "px",
          "--name": nameSize + "px",
          "--caption": captionSize + "px",
          "--delay":
            (axis ? index * 95 : role === "member" ? 335 : Math.min(640, 300 + index * 25)) + "ms",
          left: x - box.anchor,
          top: y - radius,
        } as CSSProperties
      }
      onPointerMove={(e) => {
        if (!e.buttons && e.pointerType === "mouse" && (e.movementX || e.movementY)) hover(node.id);
      }}
      onPointerLeave={() => hover()}
      aria-pressed={selected}
      aria-label={[node.title, node.subtitle, selected ? "Selecionado" : ""]
        .filter(Boolean)
        .join(" · ")}
      onFocus={focus}
      onBlur={() => hover()}
      onClick={activate}
    >
      {axis && (
        <span className="org-caption org-position">
          <small>{box.caption}</small>
        </span>
      )}
      <span className="org-medallion" aria-hidden>
        <Face node={node} />
      </span>
      <span className="org-caption">
        {box.label && <strong>{box.label}</strong>}
        {!axis && box.caption && <small>{box.caption}</small>}
      </span>
    </button>
  );
}
export const Lines = memo(function Lines({
  segments,
  active,
}: {
  segments: Segment[];
  active: Set<string>;
}) {
  return (
    <svg className="org-lines" aria-hidden="true">
      {segments.map(({ x1, x2, y1, y2, edges }, i) => (
        <path
          key={i}
          d={`M${x1},${y1}L${x2},${y2}`}
          data-lit={edges.some((id) => active.has(id))}
          style={{ "--delay": Math.min(290, 100 + i * 12) + "ms" } as CSSProperties}
        />
      ))}
    </svg>
  );
});

export const Laminate = memo(function Laminate() {
  return (
    <svg className="org-veneer" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="org-grain" x1=".03" x2=".24" y1=".14" y2=".86">
          <stop stopColor="#f9c081" stopOpacity=".04" />
          <stop offset=".36" stopColor="#ecc596" stopOpacity=".85" />
          <stop offset=".7" stopColor="#bc7359" stopOpacity=".36" />
          <stop offset="1" stopColor="#efb078" stopOpacity=".06" />
        </linearGradient>
        <g id="org-layer" fill="none" stroke="url(#org-grain)">
          {Array.from({ length: 54 }, (_, i) => (
            <path
              key={i}
              strokeWidth={i % 8 === 0 ? 1.25 : 0.72}
              d={`M-118,${45 - i * 0.56} C${344 - i * 2.6},${106 + i * 0.41} ${60 + i * 2.1},${163 + i * 1.85} ${-48 + i * 0.94},${327 + i * 2.2} S-215,${705 + i * 1.3} 95,832`}
            />
          ))}
        </g>
      </defs>
      <use href="#org-layer" />
      <use href="#org-layer" transform="translate(1450 12) scale(-1.08 1.12)" />
    </svg>
  );
});
