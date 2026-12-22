import { useEffect, useRef, useSyncExternalStore, type PointerEvent } from "react";
import {
  ArrowUp,
  Camera,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Flag,
  Map as MapIcon,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  View,
  X,
} from "lucide-react";
import { type Arrival, cameras } from "./session";
import "./arrival.css";

export function ArrivalPanel({ session, retry }: { session: Arrival; retry: () => void }) {
  const hud = useSyncExternalStore(session.subscribe, session.read, session.read);
  const { phase } = hud;
  const panel = useRef<HTMLDivElement>(null);
  const driving = phase === "driving";
  const explore = phase === "explore" || phase === "orbit";
  const pointers = useRef(new Map<number, { kind: string; start: number }>());
  useEffect(() => {
    const pressed = new Set<string>();
    const release = () => {
      pressed.clear();
      pointers.current.clear();
      session.clear();
    };
    const pause = () => {
      release();
      if (
        !["overview", "explore", "arrived", "failure", "preparing", "leaving"].includes(
          session.state.phase,
        )
      )
        session.send("pause");
    };
    const hidden = () => {
      if (document.hidden) pause();
    };
    const key = (e: KeyboardEvent) => {
      const down = e.type === "keydown";
      if (down && (e.altKey || e.metaKey || e.ctrlKey)) return;
      if (e.code === "Tab" && down) {
        const all = Array.from(
          panel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [],
        ).filter((v) => v.offsetWidth);
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === all.length - 1)) {
          e.preventDefault();
          all[e.shiftKey ? all.length - 1 : 0]?.focus({ preventScroll: true });
        }
        return;
      }
      const state = session.state.phase;
      const toggle = e.code === "Escape" || e.code === "KeyP";
      if (
        !toggle &&
        !(state === "driving" && /^(Key[WASDQEC]|Arrow(Up|Down|Left|Right))$/.test(e.code))
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (toggle) {
        if (!down || e.repeat) return;
        if (state === "paused" || state === "orbit") session.send("resume");
        else if (state === "driving" || state === "approach") pause();
        else if (e.code === "Escape") session.close();
        return;
      }
      if (e.code === "KeyC") {
        if (down && !e.repeat) session.send("camera");
        return;
      }
      if (down) pressed.add(e.code);
      else pressed.delete(e.code);
      const has = (code: string, alt = "") => pressed.has(code) || pressed.has(alt);
      session.input.gas = has("KeyW", "ArrowUp");
      session.input.brake = has("KeyS", "ArrowDown");
      session.input.turn = +has("KeyD", "ArrowRight") - +has("KeyA", "ArrowLeft");
      session.input.look = +has("KeyE") - +has("KeyQ");
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      release();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [session, phase]);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, [phase]);
  function control(kind: "turn" | "look" | "gas" | "brake") {
    const move = (e: PointerEvent<HTMLElement>) => {
      const ptr = pointers.current.get(e.pointerId);
      if (ptr?.kind !== kind) return;
      if (kind === "turn" || kind === "look") {
        const value = Math.max(
          -1,
          Math.min(1, (e.clientX - ptr.start) / (kind === "look" ? 92 : 46)),
        );
        session.input[kind] = value;
        if (kind === "turn") e.currentTarget.style.setProperty("--steer", value * 37 + "px");
      } else session.input[kind] = true;
    };
    const up = (e: PointerEvent<HTMLElement>) => {
      if (!pointers.current.delete(e.pointerId)) return;
      if (kind === "turn" || kind === "look") session.input[kind] = 0;
      else session.input[kind] = false;
      e.currentTarget.style.removeProperty("--steer");
    };
    return {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const rect = e.currentTarget.getBoundingClientRect();
        pointers.current.set(e.pointerId, {
          kind,
          start: kind === "turn" ? rect.left + rect.width / 2 : e.clientX,
        });
        move(e);
      },
      onPointerMove: move,
      onPointerUp: up,
      onLostPointerCapture: up,
      onPointerCancel: up,
    };
  }
  const send = session.send;
  const km =
    hud.remaining < 1000
      ? hud.remaining + " m"
      : (hud.remaining / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " km";
  const start = (
    <button className="ar-primary" onClick={() => send("start")}>
      <CarFront />
      Dirigir até o Portão 3
    </button>
  );
  const close = (
    <button onClick={session.close}>
      <X />
      Voltar ao mapa
    </button>
  );
  const resume = (
    <button className="ar-primary" onClick={() => send("resume")}>
      <Play />
      Retomar
    </button>
  );
  const recover = (
    <button onClick={() => send("recover")}>
      <Navigation />
      Voltar à via
    </button>
  );
  return (
    <div
      className="ar"
      data-phase={phase}
      role="dialog"
      aria-label="Chegar à Indumóveis"
      aria-modal="true"
      ref={panel}
      tabIndex={-1}
    >
      {!explore && <div aria-hidden className="ar-shield" {...(driving ? control("look") : {})} />}
      {phase === "preparing" && (
        <div className="ar-sheet" role="status">
          Preparando o trajeto…{close}
        </div>
      )}
      {phase === "failure" && (
        <div className="ar-sheet" role="alert">
          Não foi possível preparar a rua.<button onClick={retry}>Tentar novamente</button>
          {close}
        </div>
      )}
      {phase === "overview" && (
        <>
          <div className="ar-route">
            <span>Santa Rosa · RS</span>
            <strong>
              Cotrirosa <span>→</span> Portão 3
            </strong>
            <small>{km} · Percurso virtual em revisão</small>
          </div>
          <button className="ar-close" aria-label="Voltar ao mapa" onClick={session.close}>
            <X />
          </button>
          <div className="ar-actions">
            <button onClick={() => send("explore")}>
              <MapIcon />
              Explorar trajeto
            </button>
            {start}
          </div>
        </>
      )}
      {phase === "explore" && (
        <div className="ar-actions">
          {close}
          {start}
        </div>
      )}
      {phase === "orbit" && (
        <div className="ar-actions">
          <button onClick={() => send("pause")}>
            <Pause />
            Opções
          </button>
          {resume}
        </div>
      )}
      {phase === "approach" && (
        <div className="ar-actions">
          <button onClick={() => send("skip")}>
            Pular transição
            <ChevronRight />
          </button>
        </div>
      )}
      {driving && (
        <>
          <div className="ar-head">
            <div className="ar-guide">
              <span className={hud.red ? "ar-red" : ""}>
                {hud.red ? <i /> : hud.remaining < 80 ? <Flag /> : <ArrowUp />}
              </span>
              <div>
                <strong>{hud.message}</strong>
                <small>{km} até o Portão 3</small>
              </div>
            </div>
            <button
              aria-label={"Alternar câmera · " + cameras[hud.camera]}
              title={cameras[hud.camera]}
              onClick={() => send("camera")}
            >
              <Camera />
            </button>
            <button aria-label="Pausar" onClick={() => send("pause")}>
              <Pause />
            </button>
          </div>
          <div className="ar-speed">
            <strong>{hud.kmh}</strong>km/h
          </div>
          {hud.blocked ? (
            <div className="ar-actions">{recover}</div>
          ) : (
            <>
              <div className="ar-keys">
                {hud.red
                  ? "Ciclo demonstrativo"
                  : "W/S · acelerar e frear　 A/D · virar　 Q/E · olhar　 C · câmera"}
              </div>
              <div className="ar-touch">
                <button className="ar-stick" aria-label="Esterçar" {...control("turn")}>
                  <ChevronLeft />
                  <i />
                  <ChevronRight />
                </button>
                <button aria-label="Frear" {...control("brake")}>
                  Frear
                </button>
                <button className="ar-primary" aria-label="Acelerar" {...control("gas")}>
                  Acelerar
                </button>
              </div>
            </>
          )}
        </>
      )}
      {phase === "paused" && (
        <div className="ar-sheet">
          <h2>Viagem pausada</h2>
          <button aria-pressed={hud.assisted} onClick={() => send("assist")}>
            Direção assistida · {hud.assisted ? "Ligada" : "Desligada"}
          </button>
          <small>
            A assistência orienta o volante e reduz a velocidade nas curvas. Você controla os
            pedais.
          </small>
          {resume}
          <button onClick={() => send("orbit")}>
            <View />
            Explorar do alto
          </button>
          {recover}
          <button onClick={() => send("start")}>
            <RotateCcw />
            Reiniciar
          </button>
          {close}
        </div>
      )}
      {phase === "arrived" && (
        <div className="ar-finish">
          <h2>Você chegou à Indumóveis 2027</h2>
          <div>
            <button className="ar-primary" onClick={() => send("park")}>
              <Flag />
              Explorar o parque
            </button>
            <button onClick={() => send("start")}>
              <RotateCcw />
              Dirigir de novo
            </button>
            {close}
          </div>
        </div>
      )}
    </div>
  );
}
