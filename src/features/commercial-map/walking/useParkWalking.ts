import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { referenceMetresToScene, REFERENCE_UNITS_PER_METRE } from "../urbanReference";
import {
  advanceGuidance,
  matchPosition,
  remainingGeometry,
  startGuidance,
  type Guidance,
} from "./guidance";
import {
  distance,
  findWalkingAlternatives,
  type WalkingDestination,
  type WalkingNetwork,
  type WalkingRoute,
} from "./network";
import type { Position } from "./position";
import { watchDevicePosition } from "./watchDevicePosition";
import { ENTITIES, type Point } from "../data/territory";
import { PERMANENT_PARK_LANDMARKS } from "../permanentParkLayout";
import { GATE_03_APPROACH_METRES } from "./pilot";
import { walkingCoverage } from "./coverage";

export function findWalkingDestination(
  network: WalkingNetwork | undefined,
  id: string | undefined,
): WalkingDestination | undefined {
  const direct = network?.destinations.find((candidate) => candidate.id === id);
  if (direct || !id || !network) return direct;
  // A contextual name and its selectable building can share one physical access.
  const landmark = PERMANENT_PARK_LANDMARKS.find((item) => item.existingOwner === id);
  const entry = landmark && network.destinations.find((candidate) => candidate.id === landmark.id);
  const owner = entry && ENTITIES.find((entity) => entity.id === id);
  return owner && entry ? { ...entry, id, label: owner.label } : undefined;
}

export type WalkingOverlay = {
  person: {
    point: Point;
    radius: number;
    approximate: boolean;
    lastKnown?: boolean;
    moving: boolean;
    heading?: number;
  } | null;
  path: Point[];
  alternate: Point[];
  turns: { point: Point; angle: number }[];
  entry: Point | null;
};

type Signal = "idle" | "waiting" | "tracking" | "denied" | "unavailable" | "stale" | "outside";
type Session = {
  active: boolean;
  watching: boolean;
  watchVersion: number;
  following: boolean;
  signal: Signal;
  fix: Position | null;
  surroundings: boolean;
  inCoverage: boolean;
  match: ReturnType<typeof matchPosition>;
  origin: string | null;
  destination: WalkingDestination | null;
  guidance: Guidance | null;
  choices: WalkingRoute[];
  selectedRoute: number;
};
const empty: Session = {
  active: false,
  watching: false,
  watchVersion: 0,
  following: false,
  signal: "idle",
  fix: null,
  match: null,
  surroundings: false,
  inCoverage: false,
  origin: null,
  destination: null,
  guidance: null,
  choices: [],
  selectedRoute: 0,
};
type Event =
  | { type: "open" | "close" | "watch" | "pause" | "follow" | "stop-moving" | "clear-route" }
  | { type: "signal"; signal: Signal; terminal?: boolean }
  | { type: "fix"; fix: Position }
  | { type: "origin"; origin: string | null }
  | { type: "destination"; destination: WalkingDestination }
  | { type: "choose-route"; index: number };

function calculate(network: WalkingNetwork | undefined, state: Session, index = 0) {
  const start = state.origin
    ? { node: state.origin }
    : state.signal === "tracking" && state.match && state.match.samples >= 2
      ? state.match.location
      : null;
  const choices =
    network && start && state.destination
      ? findWalkingAlternatives(network, start, state.destination)
      : [];
  const selectedRoute = choices[index] ? index : 0;
  return {
    choices,
    selectedRoute,
    guidance: choices.length ? startGuidance(choices[selectedRoute]) : null,
  };
}

function reduce(network: WalkingNetwork | undefined, state: Session, event: Event): Session {
  switch (event.type) {
    case "open":
      return { ...state, active: true };
    case "close":
      return empty;
    case "watch":
      return {
        ...state,
        active: true,
        watching: true,
        watchVersion: state.watchVersion + 1,
        following: true,
        signal: state.fix ? "stale" : "waiting",
        match: null,
        origin: null,
        guidance: state.origin ? null : state.guidance,
        choices: state.origin ? [] : state.choices,
        selectedRoute: state.origin ? 0 : state.selectedRoute,
      };
    case "pause":
      return state.following ? { ...state, following: false } : state;
    case "follow":
      return { ...state, following: true };
    case "stop-moving":
      return state.fix?.moving ? { ...state, fix: { ...state.fix, moving: false } } : state;
    case "clear-route":
      return { ...state, destination: null, guidance: null, choices: [], selectedRoute: 0 };
    case "origin": {
      const next = { ...state, origin: event.origin, guidance: null, following: false };
      return { ...next, ...calculate(network, next) };
    }
    case "destination": {
      const next = { ...state, active: true, destination: event.destination, guidance: null };
      return { ...next, ...calculate(network, next) };
    }
    case "choose-route":
      return { ...state, ...calculate(network, state, event.index) };
    case "signal": {
      if (!state.watching) return state;
      const signal = event.signal;
      return {
        ...state,
        signal,
        match: null,
        fix: signal === "denied" ? null : state.fix && { ...state.fix, moving: false },
        watching: !event.terminal && signal !== "denied" && signal !== "idle",
        guidance:
          signal === "denied" && !state.origin
            ? null
            : state.guidance && {
                ...state.guidance,
                offRouteSince: null,
                offRouteCount: 0,
                arrivalSince: null,
              },
      };
    }
    case "fix": {
      if (!state.watching) return state;
      const fix = event.fix;
      const nearGate = distance(GATE_03_APPROACH_METRES, fix.point) <= 8;
      const coverage = walkingCoverage(referenceMetresToScene(fix.point));
      const inside = coverage !== "outside" || nearGate;
      const signal = inside ? "tracking" : "outside";
      const match = inside && network ? matchPosition(network, fix, state.match) : null;
      const next = {
        ...state,
        match,
        fix,
        inCoverage: inside,
        surroundings: coverage !== "park",
        signal,
      } satisfies Session;
      if (!network || !state.destination || state.origin) return next;
      if (!state.guidance) return { ...next, ...calculate(network, next) };
      const guidance = advanceGuidance(network, state.destination, state.guidance, fix, match);
      if (guidance && guidance.route !== state.guidance.route) {
        const recalculated = calculate(network, next);
        return { ...next, ...recalculated, guidance };
      }
      return { ...next, guidance };
    }
  }
}

function routeTurns(path: Point[]) {
  const turns: WalkingOverlay["turns"] = [];
  for (let i = 1; i < path.length - 1; i++) {
    const [a, b, c] = path.slice(i - 1, i + 2);
    const incoming = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const outgoing = Math.atan2(c[0] - b[0], c[1] - b[1]);
    if (distance(a, b) >= 1.4 && distance(b, c) >= 1.4 && Math.cos(incoming - outgoing) < 0.8)
      turns.push({ point: b, angle: outgoing });
  }
  return turns;
}

export function useParkWalking(
  network: WalkingNetwork | undefined,
  geolocationOverride?: Geolocation,
) {
  const [state, dispatch] = useReducer(
    (previous: Session, event: Event) => reduce(network, previous, event),
    empty,
  );
  const pause = useCallback(() => dispatch({ type: "pause" }), []);
  const previous = useRef<Position | null>(null);
  useEffect(() => {
    if (!state.watching) {
      previous.current = null;
      return;
    }
    const geo = geolocationOverride ?? navigator.geolocation;
    if (!window.isSecureContext || !geo) {
      dispatch({ type: "signal", signal: "unavailable", terminal: true });
      return;
    }
    return watchDevicePosition(geo, previous, {
      position: (fix) => dispatch({ type: "fix", fix }),
      idle: () => dispatch({ type: "stop-moving" }),
      signal: (signal) => dispatch({ type: "signal", signal }),
    });
  }, [state.watching, state.watchVersion, geolocationOverride]);
  const route = state.fix && !state.inCoverage && !state.origin ? undefined : state.guidance?.route;
  // Route geometry is rebuilt only when the route or meaningful progress changes.
  const progress = state.guidance ? Math.floor(state.guidance.progress / 2) * 2 : 0;
  const arrived = state.guidance?.arrived ?? false;
  const overlayRoute = useMemo(() => {
    if (!route || !network) return { path: [], alternate: [], turns: [], entry: null };
    const path = arrived
      ? []
      : remainingGeometry({ ...startGuidance(route), progress }).map(referenceMetresToScene);
    const other = state.choices[state.selectedRoute === 0 ? 1 : 0];
    const alternate =
      !arrived && progress < 6 && other ? other.path.map(referenceMetresToScene) : [];
    return {
      path,
      alternate,
      turns: routeTurns(path),
      entry: referenceMetresToScene(network.nodes[route.entry].point),
    };
  }, [route, network, progress, arrived, state.choices, state.selectedRoute]);
  const lastKnown = state.signal === "stale";
  const fix = state.inCoverage && (state.signal === "tracking" || lastKnown) ? state.fix : null;
  const overlay = useMemo<WalkingOverlay | null>(
    () =>
      state.active && (fix || route)
        ? {
            ...overlayRoute,
            person: fix
              ? {
                  point: referenceMetresToScene(fix.centre),
                  radius: fix.radius * REFERENCE_UNITS_PER_METRE,
                  approximate: lastKnown || fix.accuracy > 10,
                  lastKnown,
                  moving: fix.moving,
                  heading:
                    fix.heading === undefined
                      ? undefined
                      : (() => {
                          const [x, z] = referenceMetresToScene([
                            fix.centre[0] + Math.sin(fix.heading),
                            fix.centre[1] + Math.cos(fix.heading),
                          ]);
                          const [cx, cz] = referenceMetresToScene(fix.centre);
                          return Math.atan2(x - cx, z - cz);
                        })(),
                }
              : null,
          }
        : null,
    [state.active, overlayRoute, fix, route, lastKnown],
  );
  return { state, dispatch, overlay, pause };
}
