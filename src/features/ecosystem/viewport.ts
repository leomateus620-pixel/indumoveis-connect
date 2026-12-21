import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { Box, Measurement } from "./layout";

export type Camera = { x: number; y: number; zoom: number };
export const fit: Camera = { x: 0, y: 0, zoom: 1 };
export function useSurface() {
  const frame = useRef<HTMLDivElement>(null);
  const [size, update] = useState({ width: 0, height: 0, baseFont: 16, fonts: false });
  useLayoutEffect(() => {
    const element = frame.current!;
    let disposed = false,
      ready = false;
    const measure = () => {
      const width = element.clientWidth,
        height = element.clientHeight,
        baseFont = parseFloat(getComputedStyle(document.documentElement).fontSize);
      if (!disposed)
        update((s) =>
          s.width === width && s.height === height && s.fonts === ready && s.baseFont === baseFont
            ? s
            : { width, height, baseFont, fonts: ready },
        );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    window.visualViewport?.addEventListener("resize", measure);
    void document.fonts.ready.then(() => {
      ready = true;
      measure();
    });
    return () => {
      disposed = true;
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);
  return { frame, ...size };
}
export function textMeasure(): Measurement {
  const ctx = document.createElement("canvas").getContext("2d");
  const memo = new Map<string, number>();
  return (label, font, strong) => {
    if (!ctx) return label.length * font * 0.6;
    const key = font + ":" + strong + ":" + label;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    ctx.font = strong
      ? `700 ${font}px "Plus Jakarta Sans",system-ui`
      : `500 ${font}px Figtree,system-ui`;
    const width = ctx.measureText(label).width;
    memo.set(key, width);
    return width;
  };
}

type Point = { x: number; y: number };
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));
function position(points: Map<number, Point>) {
  const [a, b] = [...points.values()];
  return b
    ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
    : { ...a, d: 0 };
}
export function useViewport(width: number, height: number, initial: Camera, sceneHeight: number) {
  const stage = useRef<HTMLDivElement>(null),
    scale = useRef<HTMLOutputElement>(null);
  const current = useRef(initial),
    raf = useRef(0),
    suppress = useRef(false);
  const pointers = useRef(new Map<number, Point>());
  const origin = useRef({ x: 0, y: 0, d: 0 });
  function draw() {
    const { x, y, zoom } = current.current;
    if (stage.current)
      stage.current.style.transform = `translate3d(${x}px,${y}px,0) scale(${zoom})`;
    if (scale.current) scale.current.textContent = Math.round(zoom * 100) + "%";
  }
  function move(next: Camera, animate = false) {
    const zoom = clamp(next.zoom, 0.75, 2.8);
    const delta = (a: number, b: number, content = b) =>
      clamp(a, Math.min(0, b - zoom * content) - b * 0.32, Math.max(0, (1 - zoom) * b) + b * 0.32);
    current.current = { x: delta(next.x, width), y: delta(next.y, height, sceneHeight), zoom };
    if (stage.current) stage.current.dataset.ease = String(animate);
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(draw);
  }
  function transform(before: Point, after: Point, multiplier: number) {
    const { x, y, zoom } = current.current,
      z = clamp(zoom * multiplier, 0.75, 2.8);
    return {
      x: after.x - ((before.x - x) * z) / zoom,
      y: after.y - ((before.y - y) * z) / zoom,
      zoom: z,
    };
  }
  function zoom(multiplier: number, box?: Box) {
    const { x, y, zoom } = current.current;
    const point = box
      ? { x: x + box.x * zoom, y: y + box.y * zoom }
      : { x: width / 2, y: height / 2 };
    move(transform(point, point, multiplier), true);
  }
  function reveal(box?: Box) {
    if (!box) return;
    const { x, y, zoom } = current.current;
    const shift = (start: number, end: number, limit: number) =>
      start < 8 ? 8 - start : end > limit - 8 ? limit - 8 - end : 0;
    const left = box.x - (box.inline ? box.radius : box.width / 2);
    const right = box.x + (box.inline ? box.width + box.radius + 14 : box.width / 2);
    move(
      {
        x: x + shift(left * zoom + x, right * zoom + x, width),
        y: y + shift((box.y - box.radius) * zoom + y, box.bottom * zoom + y, height),
        zoom,
      },
      true,
    );
  }
  useLayoutEffect(() => {
    draw();
    return () => cancelAnimationFrame(raf.current);
  });
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest("input"))) return;
    const ps = pointers.current;
    if (!ps.size) suppress.current = false;
    ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
    origin.current = position(ps);
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const ps = pointers.current;
    if (!ps.has(e.pointerId)) return;
    ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const prev = origin.current,
      now = position(ps);
    if (
      !suppress.current &&
      Math.hypot(now.x - prev.x, now.y - prev.y) < 6 &&
      Math.abs(now.d - prev.d) < 5
    )
      return;
    suppress.current = true;
    if (!e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const local = (p: Point) => ({ x: p.x - rect.left, y: p.y - rect.top });
    move(transform(local(prev), local(now), prev.d && now.d ? now.d / prev.d : 1));
    origin.current = now;
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const ps = pointers.current;
    ps.delete(e.pointerId);
    if (ps.size) origin.current = position(ps);
  }
  return {
    stage,
    scale,
    current,
    move,
    zoom,
    reveal,
    handlers: {
      onPointerDown: start,
      onPointerMove: drag,
      onPointerUp: end,
      onPointerCancel: end,
      onPointerLeave: (e: PointerEvent<HTMLDivElement>) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) end(e);
      },
      onClickCapture: (e: React.MouseEvent) => {
        if (suppress.current && e.detail) {
          e.preventDefault();
          e.stopPropagation();
          suppress.current = false;
        }
      },
    },
  };
}

export function usePresentation(skip: boolean) {
  const [active, set] = useState(!skip);
  useEffect(() => {
    if (!active) return;
    const done = () => set(false);
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    if (m.matches) done();
    const id = window.setTimeout(done, 900);
    const events = ["pointerdown", "keydown", "wheel", "visibilitychange"];
    events.forEach((e) => document.addEventListener(e, done, { capture: true, once: true }));
    return () => {
      clearTimeout(id);
      events.forEach((e) => document.removeEventListener(e, done, true));
    };
  }, [active]);
  return active;
}
