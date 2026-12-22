import type { Commands } from "./drive";
export const preview = import.meta.env.DEV || import.meta.env.VITE_ARRIVAL_PREVIEW === "1";
export const cameras = ["Acompanhamento", "Motorista", "Esquerda", "Direita", "Aérea"] as const;
export type Phase =
  | "preparing"
  | "overview"
  | "explore"
  | "approach"
  | "driving"
  | "paused"
  | "orbit"
  | "arrived"
  | "leaving"
  | "failure";
export type Action =
  | "start"
  | "skip"
  | "explore"
  | "pause"
  | "resume"
  | "recover"
  | "orbit"
  | "camera"
  | "assist"
  | "park"
  | "lookLeft"
  | "lookRight";
export type Hud = {
  phase: Phase;
  kmh: number;
  remaining: number;
  message: string;
  assisted: boolean;
  camera: number;
  blocked: boolean;
  red: boolean;
};
export class Arrival {
  input: Commands = { gas: false, brake: false, turn: 0, look: 0 };
  state: Hud = {
    phase: "preparing",
    kmh: 0,
    remaining: 0,
    message: "",
    assisted: true,
    camera: 0,
    blocked: false,
    red: true,
  };
  private listeners = new Set<() => void>();
  constructor(readonly close: () => void) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  read = () => this.state;
  publish(patch: Partial<Hud>) {
    if (!Object.entries(patch).some(([k, v]) => this.state[k as keyof Hud] !== v)) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((f) => f());
  }
  send: (a: Action) => void = () => {};
  clear() {
    this.input = { gas: false, brake: false, turn: 0, look: 0 };
  }
}
