import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { BR_DOTS, LOCAL_DOTS, STATE_OUTLINES, SUL_DOTS, type DotGrid } from "./basemap";
import { clusterPoints, markerRadius, project, type OriginPoint } from "./model";
import type { OriginRoute } from "./routes";

export type OriginLayers = { municipios: boolean; conexoes: boolean; rotas: boolean };
type View = { k: number; cx: number; cy: number };
type Bounds = [west: number, south: number, east: number, north: number];

const BRASIL: Bounds = [-74, -34, -34.5, 5.5];
const SUL: Bounds = [-57.9, -33.9, -47.9, -22.4];
const K_MAX = 420;
const reduced = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function dotsPath(grid: DotGrid) {
  let d = "";
  for (let i = 0; i < grid.runs.length; i += 3) {
    const y = project(0, grid.lat0 - (grid.runs[i] ?? 0) * grid.step)[1].toFixed(3);
    const start = grid.runs[i + 1] ?? 0;
    for (let j = 0; j < (grid.runs[i + 2] ?? 0); j += 1)
      d += `M${grid.lon0 + (start + j) * grid.step} ${y}h0`;
  }
  return d;
}
const worldPath = (line: readonly (readonly [number, number])[]) =>
  line
    .map(([lon, lat], i) => {
      const [x, y] = project(lon, lat);
      return `${i ? "L" : "M"}${x.toFixed(4)} ${y.toFixed(4)}`;
    })
    .join("");
/** Círculo máximo amostrado entre dois pontos (traço geodésico). */
function geodesic(a: { lat: number; lon: number }, b: { lat: number; lon: number }, steps = 12) {
  const rad = Math.PI / 180;
  const vec = (p: { lat: number; lon: number }) => {
    const lat = p.lat * rad;
    const lon = p.lon * rad;
    return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)] as const;
  };
  const va = vec(a);
  const vb = vec(b);
  const omega = Math.acos(Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const line: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const sa = omega ? Math.sin((1 - t) * omega) / Math.sin(omega) : 1 - t;
    const sb = omega ? Math.sin(t * omega) / Math.sin(omega) : t;
    const v = [sa * va[0] + sb * vb[0], sa * va[1] + sb * vb[1], sa * va[2] + sb * vb[2]] as const;
    line.push([Math.atan2(v[1], v[0]) / rad, Math.atan2(v[2], Math.hypot(v[0], v[1])) / rad]);
  }
  return line;
}
function originBounds(points: OriginPoint[]): Bounds {
  if (!points.length) return SUL;
  const lons = points.map((point) => point.lon);
  const lats = points.map((point) => point.lat);
  const span = Math.max(
    Math.max(...lons) - Math.min(...lons),
    Math.max(...lats) - Math.min(...lats),
  );
  const pad = Math.max(0.35, span * 0.16);
  return [
    Math.min(...lons) - pad,
    Math.min(...lats) - pad,
    Math.max(...lons) + pad,
    Math.max(...lats) + pad,
  ];
}
const SCALE_STEPS = [5, 10, 20, 50, 100, 200, 500, 1000, 2000];

export function OriginMap({
  points,
  host,
  selected,
  layers,
  routes,
  onSelect,
}: {
  points: OriginPoint[];
  host: { lat: number; lon: number } | null;
  selected?: string | undefined;
  layers: OriginLayers;
  routes: OriginRoute[];
  onSelect: (ibge: string) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ k: 60, cx: -54.5, cy: project(0, -27.9)[1] });
  const viewRef = useRef(view);
  viewRef.current = view;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const tween = useRef(0);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => setSize({ w: element.clientWidth, h: element.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const kMin = useMemo(() => (size.w ? Math.min(size.w / 46, size.h / 46) * 0.8 : 4), [size]);
  const clampView = useCallback(
    (next: View): View => ({
      k: Math.max(kMin, Math.min(K_MAX, next.k)),
      cx: Math.max(-76, Math.min(-32, next.cx)),
      cy: Math.max(project(0, 7)[1], Math.min(project(0, -35)[1], next.cy)),
    }),
    [kMin],
  );
  const go = useCallback(
    (target: View, animate = true) => {
      cancelAnimationFrame(tween.current);
      const to = clampView(target);
      if (!animate || reduced()) return setView(to);
      const from = viewRef.current;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 280);
        const e = 1 - (1 - t) ** 3;
        setView({
          k: from.k * (to.k / from.k) ** e,
          cx: from.cx + (to.cx - from.cx) * e,
          cy: from.cy + (to.cy - from.cy) * e,
        });
        if (t < 1) tween.current = requestAnimationFrame(step);
      };
      tween.current = requestAnimationFrame(step);
    },
    [clampView],
  );
  useEffect(() => () => cancelAnimationFrame(tween.current), []);
  const fit = useCallback(
    (bounds: Bounds, animate = true) => {
      const { w, h } = sizeRef.current;
      if (!w || !h) return;
      const [x0, y1] = project(bounds[0], bounds[1]);
      const [x1, y0] = project(bounds[2], bounds[3]);
      go(
        { k: Math.min(w / (x1 - x0), h / (y1 - y0)), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 },
        animate,
      );
    },
    [go],
  );

  // Enquadramento inicial pelos pontos reais da edição.
  const pointsKey = points.map((point) => point.ibge).join(",");
  const framed = useRef("");
  useEffect(() => {
    if (!size.w || !size.h) return;
    const key = `${pointsKey}`;
    if (framed.current === key) return;
    const first = framed.current === "";
    framed.current = key;
    fit(originBounds(points), !first);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reenquadra quando o conjunto de municípios muda
  }, [pointsKey, size.w > 0 && size.h > 0, fit]);

  const zoomAt = useCallback(
    (factor: number, px?: number, py?: number, animate = false) => {
      const current = viewRef.current;
      const { w, h } = sizeRef.current;
      const k = Math.max(kMin, Math.min(K_MAX, current.k * factor));
      const ax = px ?? w / 2;
      const ay = py ?? h / 2;
      const wx = current.cx + (ax - w / 2) / current.k;
      const wy = current.cy + (ay - h / 2) / current.k;
      go({ k, cx: wx - (ax - w / 2) / k, cy: wy - (ay - h / 2) / k }, animate);
    },
    [go, kMin],
  );
  const zoomRef = useRef(zoomAt);
  zoomRef.current = zoomAt;
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const dy = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
      const rect = element.getBoundingClientRect();
      zoomRef.current(
        Math.exp(-dy * (event.ctrlKey ? 0.01 : 0.0018)),
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    cancelAnimationFrame(tween.current);
  };
  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    const others = [...pointers.current.entries()].filter(([id]) => id !== event.pointerId);
    pointers.current.set(event.pointerId, next);
    const other = others[0]?.[1];
    if (other) {
      const rect = event.currentTarget.getBoundingClientRect();
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(next.x - other.x, next.y - other.y);
      if (before > 0)
        zoomAt(
          after / before,
          (next.x + other.x) / 2 - rect.left,
          (next.y + other.y) / 2 - rect.top,
        );
      return;
    }
    const current = viewRef.current;
    setView(
      clampView({
        ...current,
        cx: current.cx - (next.x - previous.x) / current.k,
        cy: current.cy - (next.y - previous.y) / current.k,
      }),
    );
  };
  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId);
  };
  const onKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    const move = 70 / view.k;
    const by: Record<string, () => void> = {
      ArrowLeft: () => go({ ...view, cx: view.cx - move }, false),
      ArrowRight: () => go({ ...view, cx: view.cx + move }, false),
      ArrowUp: () => go({ ...view, cy: view.cy - move }, false),
      ArrowDown: () => go({ ...view, cy: view.cy + move }, false),
      "+": () => zoomAt(1.4, undefined, undefined, true),
      "=": () => zoomAt(1.4, undefined, undefined, true),
      "-": () => zoomAt(1 / 1.4, undefined, undefined, true),
      "0": () => fit(originBounds(points)),
    };
    const action = by[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const paths = useMemo(
    () => ({
      br: dotsPath(BR_DOTS),
      sul: dotsPath(SUL_DOTS),
      local: dotsPath(LOCAL_DOTS),
      states: STATE_OUTLINES.map(({ ring }) => {
        const line: [number, number][] = [];
        for (let i = 0; i < ring.length; i += 2)
          line.push([(ring[i] ?? 0) / 100, (ring[i + 1] ?? 0) / 100]);
        return `${worldPath(line)}Z`;
      }).join(""),
    }),
    [],
  );
  const links = useMemo(
    () =>
      host
        ? points
            .filter((point) => !point.isHost)
            .map((point) => ({ ibge: point.ibge, d: worldPath(geodesic(point, host)) }))
        : [],
    [points, host],
  );
  const roads = useMemo(
    () =>
      routes
        .filter((route) => route.status === "ok" && route.line.length > 1)
        .map((route) => ({ ibge: route.ibge, d: worldPath(route.line) })),
    [routes],
  );

  const toScreen = (lon: number, lat: number) => {
    const [x, y] = project(lon, lat);
    return { x: (x - view.cx) * view.k + size.w / 2, y: (y - view.cy) * view.k + size.h / 2 };
  };
  const byId = new Map(points.map((point) => [point.ibge, point]));
  const clusters = clusterPoints(
    points.map((point) => ({
      id: point.ibge,
      weight: point.sales,
      ...toScreen(point.lon, point.lat),
    })),
    34,
  ).filter(
    (cluster) =>
      cluster.x > -40 && cluster.y > -40 && cluster.x < size.w + 40 && cluster.y < size.h + 40,
  );
  const activate = (members: string[], anchor: string) => {
    if (members.length > 1 && view.k < K_MAX * 0.9) {
      const group = members.map((id) => byId.get(id)).filter((point) => !!point);
      fit(originBounds(group));
      return;
    }
    onSelect(anchor);
  };

  const kmPerPx = (111.32 * Math.cos(Math.atan(Math.sinh((-view.cy * Math.PI) / 180)))) / view.k;
  const scaleKm = SCALE_STEPS.find((step) => step / kmPerPx >= 56) ?? 2000;
  const transform = `translate(${size.w / 2 - view.cx * view.k} ${size.h / 2 - view.cy * view.k}) scale(${view.k})`;

  return (
    <div className="ox-map-frame" ref={frame}>
      <svg
        className="ox-map-svg"
        width={size.w}
        height={size.h}
        tabIndex={0}
        role="application"
        aria-label="Mapa de origem dos expositores. Arraste ou use as setas para mover, + e − para aproximar, 0 para enquadrar as origens. A lista ao lado traz os mesmos municípios."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <g transform={transform}>
          <path className="ox-states" d={paths.states} />
          <path className="ox-dots" d={paths.br} />
          {view.k >= 28 && <path className="ox-dots ox-dots-fine" d={paths.sul} />}
          {view.k >= 110 && <path className="ox-dots ox-dots-fine" d={paths.local} />}
          {layers.conexoes &&
            links.map((link) => (
              <path
                key={link.ibge}
                className="ox-link"
                data-active={link.ibge === selected || undefined}
                d={link.d}
              />
            ))}
          {layers.rotas &&
            roads.map((road) => (
              <path
                key={road.ibge}
                className="ox-road"
                data-active={road.ibge === selected || undefined}
                data-dim={(!!selected && road.ibge !== selected) || undefined}
                d={road.d}
              />
            ))}
        </g>
      </svg>
      {layers.municipios &&
        clusters.map((cluster) => {
          const point = byId.get(cluster.anchor);
          if (!point) return null;
          const grouped = cluster.members.length - 1;
          const total = cluster.members.reduce((sum, id) => sum + (byId.get(id)?.sales ?? 0), 0);
          const radius = markerRadius(grouped ? total : point.sales);
          const active = cluster.members.includes(selected ?? "");
          const shown = active && selected ? (byId.get(selected) ?? point) : point;
          return (
            <button
              key={cluster.anchor}
              type="button"
              className="ox-marker"
              data-host={cluster.members.some((id) => byId.get(id)?.isHost) || undefined}
              data-active={active || undefined}
              aria-pressed={active}
              aria-label={
                grouped
                  ? `${point.name}/${point.state} e mais ${grouped} ${grouped === 1 ? "município agrupado" : "municípios agrupados"}: ${total} vendas. Ativar aproxima o mapa.`
                  : `${point.name}/${point.state}: ${point.sales} ${point.sales === 1 ? "venda" : "vendas"}, ${point.cnpjs} ${point.cnpjs === 1 ? "CNPJ" : "CNPJs"}`
              }
              style={{ left: cluster.x, top: cluster.y, zIndex: active ? 3 : grouped ? 2 : 1 }}
              onClick={() => activate(cluster.members, cluster.anchor)}
            >
              <span className="ox-marker-dot" style={{ width: radius * 2, height: radius * 2 }} />
              {grouped > 0 && <span className="ox-marker-group">+{grouped}</span>}
              <span className="ox-marker-label">
                {shown.name}
                <b className="tnum">{grouped && !active ? total : shown.sales}</b>
                {grouped > 0 && <i>agrupado</i>}
              </span>
            </button>
          );
        })}
      <div className="ox-map-presets" role="group" aria-label="Enquadramento do mapa">
        <button type="button" onClick={() => fit(originBounds(points))}>
          Enquadrar origens
        </button>
        <button type="button" onClick={() => fit(SUL)}>
          Sul
        </button>
        <button type="button" onClick={() => fit(BRASIL)}>
          Brasil
        </button>
      </div>
      <div className="ox-map-zoom" role="group" aria-label="Zoom do mapa">
        <button
          type="button"
          aria-label="Aproximar"
          onClick={() => zoomAt(1.5, undefined, undefined, true)}
        >
          <Plus aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Afastar"
          onClick={() => zoomAt(1 / 1.5, undefined, undefined, true)}
        >
          <Minus aria-hidden />
        </button>
      </div>
      <div className="ox-map-scale" aria-hidden>
        <span style={{ width: scaleKm / kmPerPx }} />
        {scaleKm} km
      </div>
    </div>
  );
}
