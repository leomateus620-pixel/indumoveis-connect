import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, LazyMotion, MotionConfig, useReducedMotion } from "motion/react";

const features = () => import("./motion-features").then((mod) => mod.default);

/** Animações só existem dentro da Dashboard; o pacote de recursos chega por import dinâmico. */
export function DashboardMotion({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

const prefersReduced = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Contagem suave até o valor. Leitores de tela recebem só o valor final. */
export function CountUp({
  value,
  render,
  label,
}: {
  value: number;
  render: (n: number) => ReactNode;
  label: string;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(() => (prefersReduced() ? value : 0));
  const from = useRef(0);
  useEffect(() => {
    if (reduce || prefersReduced()) {
      from.current = value;
      setShown(value);
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: setShown,
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduce]);
  return (
    <>
      <span aria-hidden="true">{render(shown)}</span>
      <span className="sr-only">{label}</span>
    </>
  );
}

export const spring = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;
export const rise = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } },
} as const;
export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } } as const;
