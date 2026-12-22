import { Arrival, preview as arrivalPreview } from "./arrival/session";
import { ArrivalPanel } from "./arrival/ArrivalPanel";
import { useWalkingReload } from "./walking/useWalkingReload";
import { CommercialUnitSummary } from "./CommercialUnitSummary";
import { mapUnitNote } from "./unit-summary";
import { lotAnnotations } from "./lotDimensions";
import { termFor } from "@/lib/terminology";
import { useUnitTerms } from "@/lib/use-unit-terms";
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import type { ComponentType, MouseEventHandler, RefAttributes } from "react";
import {
  Car,
  Search,
  X,
  Scan,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ChevronUp,
  ChevronDown,
  Box,
  Map as MapIcon,
  Check,
  BarChart3,
  Route as RouteIcon,
} from "lucide-react";
import { ENTITIES } from "./data/territory";
import type { Point } from "./data/territory";
import type {
  MapHandle,
  MapInsets,
  MapLightingMode,
  MapQuality,
  MapRendererProps,
  MapView,
  ReportPavilionProjections,
} from "./types";
import { MapControlIcon, MapSaleIcon, MapViewIcon } from "./MapViewIcon";
import { MapNavigationHelp } from "./MapNavigationHelp";
import { pavilionSalesCount } from "./pavilionSalesProgress";
import { MAP_CONTROL_COLORS, SALES_MAP_COLORS } from "./visualTheme";
import { Map2D } from "./Map2D";
import { searchEntities, searchLandmarks } from "./search";
import { PERMANENT_PARK_LANDMARKS } from "./permanentParkLayout";
import { MOTION } from "./motion";
import { readQualityPreference, writeQualityPreference } from "./qualityPreference";
import { readLightingPreference, writeLightingPreference } from "./lightingPreference";
import { area, SPACE_STATUS } from "@/lib/format";
import type {
  CommercialLot,
  CommercialSegmentAggregate,
  CommercialSegmentKey,
} from "@/lib/commercial";
import { soldGroupKey, formatCommercialPercent } from "@/lib/commercial";
import {
  PavilionSalesProgressMarkers,
  type PavilionMarkerLayerHandle,
} from "./PavilionSalesProgressMarkers";
import { readReloadPose, saveReloadPose } from "./parkReload";
import { readParkReturn, saveParkReturn } from "@/features/pavilion-interior/parkReturn";
import {
  interiorPavilionNumber,
  type InteriorPavilionNumber,
} from "@/features/pavilion-interior/presentation";
import type { ParkPavilionNumber } from "@/features/pavilion-interior/connections";
import { useCommercialSaleMode } from "@/features/guided-sales/sale-mode-context";
import { CommercialLotLegend } from "./CommercialLotLegend";
import type { WalkingNetwork } from "./walking/network";
import { referenceMetresToScene } from "./urbanReference";
import { findWalkingDestination, useParkWalking } from "./walking/useParkWalking";
import { INDOMOVEIS_WALKING_PILOT } from "./walking/pilot";
import { WalkingPanel } from "./walking/WalkingPanel";
import "./map.css";
import "./walking/walking.css";
import "./commercial-lot-legend.css";

type Renderer = ComponentType<MapRendererProps & RefAttributes<MapHandle>>;
type MapMenu = "search" | "display" | "help" | "more";
const MENU_LABELS = {
  search: { label: "Busca do mapa", title: "Localizar no parque" },
  display: { label: "Visualização e camadas", title: "Visualização e camadas" },
  help: { label: "Ajuda de navegação", title: "Como navegar" },
  more: { label: "Mais ações do mapa", title: "Ações da câmera" },
} as const;
type Selection = {
  id: string | null;
  panelId: string | null;
  phase: "closed" | "opening" | "open" | "closing";
  expanded: boolean;
};
type Action =
  { type: "select"; id: string } | { type: "close" } | { type: "settle" } | { type: "expand" };
function selectionReducer(state: Selection, action: Action): Selection {
  if (action.type === "select")
    return state.id === action.id && state.phase !== "closing"
      ? state
      : {
          ...state,
          id: action.id,
          panelId: action.id,
          phase: state.phase === "open" ? "open" : "opening",
        };
  if (action.type === "close") return { ...state, id: null, phase: "closing" };
  if (action.type === "expand") return { ...state, expanded: !state.expanded };
  return state.phase === "closing"
    ? { ...state, panelId: null, phase: "closed", expanded: false }
    : { ...state, phase: "open" };
}
interface WorkspaceProps {
  active?: boolean;
  userId?: string;
  editionId?: string;
  editionYear?: number;
  walkingPreview?: WalkingNetwork;
  walkingGeolocation?: Geolocation;
  restorePark?: boolean;
  initialPavilionNumber?: ParkPavilionNumber;
  parkSearch?: { status?: string; space?: string; deal?: string };
  onOpenInterior?: (pavilionNumber: InteriorPavilionNumber) => void;
  statuses?: Record<string, string>;
  lotsByGeometry?: ReadonlyMap<string, CommercialLot>;
  renderExternalReview?: (lot: CommercialLot) => React.ReactNode;
  pavilionProgress?: readonly CommercialSegmentAggregate[];
  onOpenCommercialDashboard?: (segment: CommercialSegmentKey) => void;
  highlightedIds?: string[];
  externalSelection?: string;
  notice?: string;
  commercialState?: "loading" | "confirmed" | "unavailable";
  onCloseExternal?: () => void;
  onChooseMember?: (space: string) => void;
}
const emptyStatuses: Record<string, string> = {};
const emptyIds: string[] = [];
const emptyProgress: readonly CommercialSegmentAggregate[] = [];

export function CommercialMapWorkspace({
  active = true,
  userId,
  editionId,
  editionYear,
  walkingPreview,
  walkingGeolocation,
  restorePark = true,
  initialPavilionNumber,
  parkSearch,
  onOpenInterior,
  statuses = emptyStatuses,
  lotsByGeometry,
  renderExternalReview,
  pavilionProgress = emptyProgress,
  onOpenCommercialDashboard,
  highlightedIds = emptyIds,
  externalSelection,
  notice,
  commercialState = "unavailable",
  onCloseExternal,
  onChooseMember,
}: WorkspaceProps) {
  const terms = useUnitTerms();
  const names = terms.heading(["external", "automobile"]).toLowerCase();
  const article =
    termFor(terms.map, "external").article === "a" &&
    termFor(terms.map, "automobile").article === "a"
      ? "a"
      : "o";
  const externalTerm =
    terms.unit("external") === terms.unit("automobile") ? terms.unit("external") : "Unidade";
  const searchName = `${externalTerm}, pavilhão, via ou estrutura`;
  const searchTool = `Buscar ${searchName.toLowerCase()}`;
  const directory = useMemo(
    () =>
      ENTITIES.map((entity) => {
        const unit = lotsByGeometry?.get(entity.id);
        return unit ? { ...entity, label: `${terms.unit(unit.segmentKey)} ${unit.code}` } : entity;
      }),
    [lotsByGeometry, terms],
  );
  const unitTitle = useRef<HTMLHeadingElement>(null);
  const focusMember = useRef(false);
  const initialPavilionId = initialPavilionNumber
    ? `indumoveis:pavilion:${initialPavilionNumber}`
    : null;
  const savedPavilion = interiorPavilionNumber(initialPavilionNumber);
  const [reloadPose] = useState(() => readReloadPose(editionId, userId));
  const [savedPark] = useState(
    () =>
      reloadPose ??
      (restorePark && (!initialPavilionNumber || savedPavilion)
        ? readParkReturn(editionId, savedPavilion, userId)
        : null),
  );
  const firstExternalSelection = useRef(true);
  const workspace = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLElement>(null);
  const map = useRef<MapHandle>(null),
    lightMap = useRef<MapHandle>(null),
    origin = useRef<HTMLElement | null>(null),
    closeButton = useRef<HTMLButtonElement>(null);
  const progressLayer = useRef<PavilionMarkerLayerHandle>(null);
  const projectPavilions = useCallback<ReportPavilionProjections>(
    (projections, viewport) => progressLayer.current?.project(projections, viewport),
    [],
  );
  const initialSelection = savedPark ? savedPark.selectionId : initialPavilionId;
  const [selection, dispatch] = useReducer(selectionReducer, {
    id: initialSelection,
    panelId: initialSelection,
    phase: initialSelection ? "open" : "closed",
    expanded: false,
  });
  const [view, setView] = useState<MapView>(savedPark?.view ?? "perspective");
  const [viewRevision, setViewRevision] = useState(0);
  const [orientationFree, setOrientationFree] = useState(savedPark?.orientationFree ?? false);
  const selectionOrigin = useRef<{ view: MapView; orientationFree: boolean } | null>(null);
  const presentation = useRef({ view, orientationFree });
  presentation.current = { view, orientationFree };
  const [quality, setQuality] = useState<MapQuality>("auto");
  const [lighting, setLighting] = useState<MapLightingMode>("natural");
  useEffect(() => {
    setQuality(readQualityPreference());
    setLighting(readLightingPreference());
  }, []);
  const [showNumbers, setShowNumbers] = useState(reloadPose?.numbers ?? true);
  const [showProgress, setShowProgress] = useState(reloadPose?.progress ?? true);
  const [menu, setMenu] = useState<MapMenu | null>(null);
  const menuPrefix = useId();
  const walkingPanelId = useId();
  const menuOrigin = useRef<HTMLButtonElement | null>(null);
  const menuClose = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [menuRight, setMenuRight] = useState(12);
  const [retainedMenu, setRetainedMenu] = useState<typeof menu>(null);
  const displayedMenu = menu ?? retainedMenu;
  useEffect(() => {
    if (menu === "search") searchInput.current?.focus({ preventScroll: true });
    else if (menu) menuClose.current?.focus({ preventScroll: true });
  }, [menu]);
  useEffect(() => {
    if (menu) {
      setRetainedMenu(menu);
      return;
    }
    const timer = setTimeout(
      () => setRetainedMenu(null),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : MOTION.menuClose,
    );
    return () => clearTimeout(timer);
  }, [menu]);
  const [query, setQuery] = useState(""),
    [location, setLocation] = useState("");
  const [landmarkNotice, setLandmarkNotice] = useState("");
  const saleMode = useCommercialSaleMode();
  const salesActive = !!saleMode?.active;
  const [saleNotice, setSaleNotice] = useState("");
  const saleSelectedGeometryIds = useMemo(() => {
    const ids = new Set<string>();
    if (salesActive && saleMode?.selectedIds && lotsByGeometry) {
      for (const [geometryId, lot] of lotsByGeometry) {
        if (lot.status === "disponivel" && saleMode.selectedIds.has(lot.id)) ids.add(geometryId);
      }
    }
    return ids;
  }, [salesActive, saleMode?.selectedIds, lotsByGeometry]);
  // Contextual identification of a permanent structure after a click on it.
  // It is transient and never competes with the commercial inspection.
  const [identified, setIdentified] = useState<string | null>(null);
  const identifiedName = useMemo(
    () => PERMANENT_PARK_LANDMARKS.find((landmark) => landmark.id === identified)?.name ?? null,
    [identified],
  );
  useEffect(() => {
    if (!identified) return;
    const timer = window.setTimeout(() => setIdentified(null), 6000);
    return () => window.clearTimeout(timer);
  }, [identified]);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [Renderer, setRenderer] = useState<Renderer | null>(null);
  const [engineWanted, setEngineWanted] = useState(savedPark?.camera?.kind !== "2d");
  const [representation, setRepresentation] = useState<"preparing" | "ready" | "recovering" | "2d">(
    savedPark?.camera?.kind === "2d" ? "2d" : "preparing",
  );
  const [attempt, setAttempt] = useState(0),
    [expanded, setExpanded] = useState(false);
  const recovery = useRef(0),
    lastTarget = useRef<Point | undefined>(undefined);
  const lightGesture = useRef(false),
    lightNavigated = useRef(false);
  const readInitialTarget = useCallback(
    () =>
      lightNavigated.current
        ? (lightMap.current?.getTarget() ?? lastTarget.current)
        : lastTarget.current,
    [],
  );
  const canPresent = useCallback(() => !lightGesture.current, []);
  const [insets, setInsets] = useState<MapInsets>({ right: 0, bottom: 0 });
  const [landscapeLayout, setLandscapeLayout] = useState(false);
  const [compactHeader, setCompactHeader] = useState(false);
  const pilot = walkingPreview ?? INDOMOVEIS_WALKING_PILOT;
  const walkingNetwork =
    editionYear === pilot.editionYear && (walkingPreview || pilot.validation === "approved")
      ? pilot
      : undefined;
  const walking = useParkWalking(walkingNetwork, walkingGeolocation);
  useWalkingReload(userId, editionId, walking.state.watching, walking.dispatch);
  const [walkingPicked, setWalkingPicked] = useState<{ id: string; label: string } | null>(null);
  const pauseWalking = walking.pause;
  const [arrival, setArrival] = useState<Arrival>();
  const arrivalButton = useRef<HTMLButtonElement>(null);
  const showArrival =
    arrivalPreview &&
    editionYear === 2027 &&
    representation === "ready" &&
    !salesActive &&
    !walking.state.active;
  function openArrival() {
    if (!showArrival) return;
    setMenu(null);
    pauseWalking();
    setArrival(
      new Arrival(() => {
        setArrival(undefined);
        requestAnimationFrame(() => arrivalButton.current?.focus({ preventScroll: true }));
      }),
    );
  }
  useEffect(() => {
    if (!active || !showArrival) setArrival(undefined);
  }, [active, showArrival]);
  const walkingButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const leave = () => setWalkingPicked(null);
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, []);
  const walkingCameraPrivate = useRef(false);
  const walkingPerson = walking.overlay?.person;
  const walkingFollowing = walking.state.following;
  const manualWalkingRoute = walking.state.origin ? walking.state.guidance?.route : undefined;
  const manualWalkingPath = useMemo(
    () => manualWalkingRoute?.path.map(referenceMetresToScene),
    [manualWalkingRoute],
  );
  const recenterWalking = () => {
    walking.dispatch({ type: "follow" });
    if (walkingPerson) {
      walkingCameraPrivate.current = true;
      handle()?.followWalkingPoint?.(walkingPerson.point);
    }
  };
  useEffect(() => {
    if (!active || !walkingFollowing || !walkingPerson || walkingPerson.lastKnown) return;
    walkingCameraPrivate.current = true;
    (representation === "ready" ? map.current : lightMap.current)?.followWalkingPoint?.(
      walkingPerson.point,
    );
  }, [active, walkingFollowing, walkingPerson, representation]);
  useEffect(() => {
    if (!active || !manualWalkingPath) return;
    walkingCameraPrivate.current = true;
    (representation === "ready" ? map.current : lightMap.current)?.frameWalkingPath?.(
      manualWalkingPath,
    );
  }, [active, manualWalkingPath, representation]);
  const endWalking = () => {
    walking.dispatch({ type: "close" });
    setWalkingPicked(null);
    if (walkingCameraPrivate.current) {
      lastTarget.current = undefined;
      handle()?.restoreCommercial();
    }
    requestAnimationFrame(() => walkingButton.current?.focus({ preventScroll: true }));
  };
  const walkingAction = (id: string) => {
    const destination = findWalkingDestination(walkingNetwork, id);
    return destination ? (
      <button
        type="button"
        className="im-map-action im-walking-route-action"
        onClick={() => walking.dispatch({ type: "destination", destination })}
      >
        <RouteIcon size={17} /> Traçar rota a pé
      </button>
    ) : (
      walking.state.active && (
        <p className="im-walking-missing">Sem caminho validado para este destino.</p>
      )
    );
  };
  const entity = ENTITIES.find((e) => e.id === selection.panelId);
  const interiorPavilion =
    entity?.kind === "pavilion" ? interiorPavilionNumber(entity.id.split(":").at(-1)) : undefined;
  const pavilionNumber =
    entity?.kind === "pavilion" ? Number(entity.id.split(":").at(-1)) : undefined;
  const activeProgress = pavilionProgress.find(
    (segment) => segment.pavilionNumber === pavilionNumber,
  );
  const externalLot = entity?.kind === "lot" ? lotsByGeometry?.get(entity.id) : undefined;
  const annotations = useMemo(() => lotAnnotations(ENTITIES, lotsByGeometry), [lotsByGeometry]);
  const note = mapUnitNote(
    entity?.notes,
    terms.map,
    externalLot?.segmentKey ?? (interiorPavilion ? `p${interiorPavilion}` : undefined),
  );
  const selectedDeal = externalLot?.status === "vendido" ? externalLot.deal : undefined;
  const groupKey = soldGroupKey(externalLot);
  const soldGroup = useMemo(() => {
    if (!groupKey || !lotsByGeometry) return undefined;
    const ids = new Set<string>();
    for (const [geometryId, lot] of lotsByGeometry) {
      if (soldGroupKey(lot) === groupKey) ids.add(geometryId);
    }
    return ids.size > 1 ? { ids, label: selectedDeal?.companyName } : undefined;
  }, [lotsByGeometry, selectedDeal, groupKey]);
  const results = useMemo(
    () => [
      ...searchEntities(directory, query, location).map((entity) => ({
        type: "entity" as const,
        entity,
      })),
      ...searchLandmarks(PERMANENT_PARK_LANDMARKS, query, location).map((landmark) => ({
        type: "landmark" as const,
        landmark,
      })),
    ],
    [query, location, directory],
  );
  const locations = useMemo(
    () => [
      ...new Set(
        ENTITIES.filter((e) => e.kind === "lot" || e.kind === "pavilion").map((e) => e.location),
      ),
    ],
    [],
  );
  const handle = () => (representation === "ready" ? map.current : lightMap.current);
  const select = useCallback(
    (id: string, keyboard = false) => {
      if (!ENTITIES.some((e) => e.id === id)) return;
      pauseWalking();
      if (!selectionOrigin.current) {
        selectionOrigin.current = { ...presentation.current };
        const focused = document.activeElement;
        origin.current =
          focused instanceof HTMLElement &&
          focused !== document.body &&
          !focused.closest(".im-map-popover")
            ? focused
            : (workspace.current?.querySelector<HTMLButtonElement>("button[data-map-search]") ??
              null);
      }
      performance.mark("indumoveis:selection-input");
      setInspectedId((previous) => (previous && previous !== id ? null : previous));
      lightNavigated.current = false;
      dispatch({ type: "select", id });
      setMenu(null);
      if (keyboard) requestAnimationFrame(() => closeButton.current?.focus());
    },
    [pauseWalking],
  );
  const previousPavilion = useRef(initialPavilionId);
  useEffect(() => {
    if (active && previousPavilion.current !== initialPavilionId) {
      previousPavilion.current = initialPavilionId;
      if (initialPavilionId && selection.id !== initialPavilionId) select(initialPavilionId);
    }
  }, [active, initialPavilionId, selection.id, select]);
  useEffect(() => {
    if (!active || !editionId || !userId) return;
    const save = () => {
      if (walkingCameraPrivate.current) return;
      const camera = (
        representation === "ready" ? map.current : lightMap.current
      )?.captureCamera?.();
      if (camera)
        saveReloadPose(editionId, userId, {
          camera,
          selectionId: selection.id,
          view,
          orientationFree,
          numbers: showNumbers,
          progress: showProgress,
        });
    };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [
    active,
    editionId,
    userId,
    representation,
    selection.id,
    view,
    orientationFree,
    showNumbers,
    showProgress,
  ]);
  const close = useCallback(() => {
    const saved = selectionOrigin.current;
    if (saved) {
      setView(saved.view);
      setOrientationFree(saved.orientationFree);
      selectionOrigin.current = null;
    }
    setInspectedId(null);
    dispatch({ type: "close" });
    onCloseExternal?.();
    const returnTo = origin.current?.isConnected
      ? origin.current
      : workspace.current?.querySelector<HTMLButtonElement>("button[data-map-search]");
    returnTo?.focus({ preventScroll: true });
  }, [onCloseExternal]);
  const selectFromMap = (id: string, keyboard = false) => {
    const entry = ENTITIES.find((candidate) => candidate.id === id);
    if (walking.state.active && entry) {
      pauseWalking();
      setWalkingPicked({ id, label: entry.label });
      setMenu(null);
      return;
    }
    if (salesActive && entry?.kind === "lot") {
      const lot = lotsByGeometry?.get(id);
      if (lot) {
        setSaleNotice("");
        saleMode?.toggleLot(lot);
      } else {
        setSaleNotice(
          commercialState === "loading"
            ? "Aguarde a consulta da disponibilidade."
            : "Esta unidade não tem um vínculo comercial confirmado.",
        );
      }
      return;
    }
    select(id, keyboard);
  };
  const dismissMenu = useCallback(() => {
    menuOrigin.current?.focus({ preventScroll: true });
    setMenu(null);
  }, []);
  const toggleMenu = (next: MapMenu, originButton: HTMLButtonElement) => {
    if (menu === next) {
      dismissMenu();
      return;
    }
    menuOrigin.current = originButton;
    const bounds = stage.current?.getBoundingClientRect();
    const trigger = originButton.getBoundingClientRect();
    if (bounds) {
      const width = Math.min(360, bounds.width - 24);
      setMenuRight(Math.max(12, Math.min(bounds.right - trigger.right, bounds.width - width - 12)));
    }
    setMenu(next);
  };
  const chooseView = (next: MapView) => {
    pauseWalking();
    setView(next);
    setViewRevision((revision) => revision + 1);
    setOrientationFree(false);
  };
  useEffect(() => {
    if (firstExternalSelection.current) {
      firstExternalSelection.current = false;
      if (savedPark) return;
    }
    if (externalSelection) select(externalSelection);
  }, [externalSelection, select, savedPark]);
  useEffect(() => {
    if (selection.phase !== "opening" && selection.phase !== "closing") return;
    const timer = setTimeout(
      () => dispatch({ type: "settle" }),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : selection.phase === "closing"
          ? MOTION.panelClose
          : MOTION.panelOpen,
    );
    return () => clearTimeout(timer);
  }, [selection.phase]);
  useEffect(() => {
    if (selection.id) {
      performance.mark("indumoveis:selection-dom");
      if (panel.current) panel.current.scrollTop = 0;
      if (focusMember.current) {
        unitTitle.current?.focus({ preventScroll: true });
        focusMember.current = false;
      }
    }
    // Each renderer owns selection framing and its original return pose.
  }, [selection.id]);
  useEffect(() => {
    const el = workspace.current,
      canvas = stage.current;
    if (!active || !el || !canvas) return;
    const update = () => {
      {
        const viewport = window.visualViewport;
        el.style.setProperty(
          "--map-available",
          `${Math.max(180, (viewport?.height ?? window.innerHeight) - el.getBoundingClientRect().top + (viewport?.offsetTop ?? 0))}px`,
        );
      }
      // The drive temporarily hides the sheet. Retain the commercial insets
      // so a hidden zero-sized panel cannot trigger a second lot fit.
      if (el.hasAttribute("data-arrival")) return;
      const p = panel.current?.getBoundingClientRect(),
        s = canvas.getBoundingClientRect();
      const landscape = s.width > s.height * 1.4 && s.height < 400;
      setLandscapeLayout(landscape);

      // Classify the actual side sheet by its horizontal placement. A compact
      // desktop sheet still occupies the right edge, even when content is short.
      const sidePanel = !!p && p.width < s.width * 0.55 && p.left > s.left + s.width * 0.45;
      const sideWidth = p && sidePanel ? p.width + 24 : 0;
      setCompactHeader(s.width - (landscape ? sideWidth : 0) < 650);
      const trigger = menuOrigin.current?.getBoundingClientRect();
      if (trigger) {
        const width = Math.min(360, s.width - 24);
        setMenuRight(Math.max(12, Math.min(s.right - trigger.right, s.width - width - 12)));
      }
      const next = {
        right: sideWidth,
        bottom: p && !sidePanel ? p.height + 16 : 0,
      };
      setInsets((old) => (old.right === next.right && old.bottom === next.bottom ? old : next));
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    observer.observe(canvas);
    if (panel.current) observer.observe(panel.current);
    update();
    window.visualViewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
    };
  }, [active, expanded, inspectedId, selection.panelId, selection.expanded]);
  const recoveryCamera = useRef<MapRendererProps["initialCamera"]>(undefined);
  const fail = useCallback((reason: string) => {
    console.warn("[Indumóveis map]", reason);
    recoveryCamera.current = map.current?.captureCamera?.() ?? recoveryCamera.current;
    lastTarget.current = map.current?.getTarget() ?? lightMap.current?.getTarget();
    setRenderer(null);
    if (reason === "sustained-low-frame-rate") {
      setEngineWanted(false);
      setRepresentation("2d");
    } else if (recovery.current === 0) {
      recovery.current = 1;
      setRepresentation("recovering");
      setAttempt((a) => a + 1);
    } else {
      setEngineWanted(false);
      setRepresentation("2d");
    }
  }, []);
  useEffect(() => {
    if (!engineWanted || !active) return;
    let cancelled = false;
    performance.mark("indumoveis:geometry-available");
    import("./MapRenderer")
      .then((module) => {
        if (!cancelled) {
          if (lightNavigated.current)
            lastTarget.current = lightMap.current?.getTarget() ?? lastTarget.current;
          performance.mark("indumoveis:renderer-chunk");
          setRenderer(() => module.default);
        }
      })
      .catch((error) => {
        if (!cancelled) fail(String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, fail, engineWanted, active]);
  useEffect(() => {
    if (!active || (representation !== "preparing" && representation !== "recovering")) return;
    let elapsed = 0,
      last = performance.now();
    const resumeClock = () => {
      last = performance.now();
    };
    const timer = setInterval(() => {
      const now = performance.now();
      // Waiting for an already usable SVG gesture or a hidden tab is not a
      // renderer failure. Charge only visible, unblocked preparation time.
      if (!document.hidden && !lightGesture.current) elapsed += now - last;
      last = now;
      if (elapsed < 4500) return;
      clearInterval(timer);
      setEngineWanted(false);
      setRenderer(null);
      setRepresentation("2d");
    }, 250);
    document.addEventListener("visibilitychange", resumeClock);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resumeClock);
    };
  }, [active, representation, attempt]);
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      if (arrival || e.key !== "Escape" || e.defaultPrevented) return;
      if (menu) {
        e.preventDefault();
        dismissMenu();
      } else if (selection.id) {
        e.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [active, arrival, menu, selection.id, close, dismissMenu]);
  useEffect(() => {
    const change = () => {
      setExpanded(document.fullscreenElement === workspace.current);
    };
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    if (!active && document.fullscreenElement === workspace.current && document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    if (!active) setExpanded(false);
  }, [active]);
  async function fullscreen() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setExpanded(false);
      return;
    }
    try {
      if (workspace.current?.requestFullscreen) await workspace.current.requestFullscreen();
      else setExpanded(true);
    } catch {
      setExpanded(false);
    }
  }
  function changeRepresentation() {
    lastTarget.current = handle()?.getTarget();
    if (representation === "2d") {
      recovery.current = 1;
      setEngineWanted(true);
      setRepresentation("recovering");
      setAttempt((a) => a + 1);
    } else {
      setEngineWanted(false);
      setRenderer(null);
      setRepresentation("2d");
    }
  }
  const common: MapRendererProps = {
    lotAnnotations: annotations,
    editionYear,
    active,
    arrival,
    showNumbers: arrival ? false : showNumbers,
    selectedId: selection.id,
    inspectedId,
    view,
    viewRevision,
    quality,
    lighting,
    gesture: "move",
    insets,
    onSelect: selectFromMap,
    onDeselect: walking.state.active ? () => setWalkingPicked(null) : close,
    onLandmark: (id) => {
      if (id) pauseWalking();
      if (walking.state.active) {
        const landmark = id && PERMANENT_PARK_LANDMARKS.find((item) => item.id === id);
        if (landmark) setWalkingPicked({ id: landmark.id, label: landmark.name });
      } else setIdentified(id);
    },
    walkingOverlay: walking.overlay,
    walkingContext: walking.state.active,
    walkingCameraPrivate:
      walkingCameraPrivate.current || (!!walkingPerson && walkingFollowing) || !!manualWalkingPath,
    onManualNavigation: pauseWalking,
    onReady: () => {},
    onFailure: fail,
    statuses,
    saleSelectedGeometryIds,
    highlightedIds,
    soldGroup,
    initialFocus: lastTarget.current,
    initialCamera: recoveryCamera.current ?? savedPark?.camera,
    onManualOrientation: () => {
      if (!arrival) setOrientationFree(true);
    },
  };
  const tool = (
    label: string,
    icon: React.ReactNode,
    action: MouseEventHandler<HTMLButtonElement>,
    {
      pressed,
      visibleLabel,
      opens,
      className,
      salesToggle = false,
    }: {
      pressed?: boolean;
      visibleLabel?: string;
      opens?: MapMenu;
      className?: string;
      salesToggle?: boolean;
    } = {},
  ) => (
    <button
      type="button"
      className={`im-map-button ${visibleLabel ? "im-map-button-labeled" : ""} ${className ?? ""}`}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      data-map-search={opens === "search" ? true : undefined}
      aria-expanded={opens ? menu === opens : undefined}
      aria-controls={opens && menu === opens ? `${menuPrefix}-${opens}` : undefined}
      data-guided-sales-toggle={salesToggle || undefined}
      onClick={action}
    >
      {icon}
      {visibleLabel && <span className="im-map-button-label">{visibleLabel}</span>}
      <span className="im-map-tooltip" aria-hidden="true">
        {label}
      </span>
    </button>
  );
  const menuTool = (
    name: MapMenu,
    icon: React.ReactNode,
    label: string = MENU_LABELS[name].label,
  ) => tool(label, icon, (event) => toggleMenu(name, event.currentTarget), { opens: name });
  const status = entity ? statuses[entity.id] : undefined;
  const summaryArea = externalLot ? externalLot.areaM2 : entity?.declaredAreaM2;
  const activeView = orientationFree ? "perspective" : view;
  const viewControls = compactHeader ? (
    <select
      className="im-map-view-select"
      aria-label="Vista do mapa"
      disabled={representation !== "ready"}
      value={representation !== "ready" ? "2d" : activeView}
      onChange={(event) => chooseView(event.target.value as MapView)}
    >
      {representation !== "ready" && <option value="2d">Planta 2D</option>}
      <option value="perspective">3D</option>
      <option value="top">Superior</option>
      <option value="front">Oblíqua</option>
    </select>
  ) : (
    <div className="im-map-control-group im-map-views" role="group" aria-label="Vistas do mapa">
      {(
        [
          ["perspective", "3D"],
          ["top", "Superior"],
          ["front", "Oblíqua"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={representation === "ready" && activeView === value}
          disabled={representation !== "ready"}
          onClick={() => chooseView(value)}
        >
          <MapViewIcon view={value} />
          {label}
        </button>
      ))}
    </div>
  );
  const fullscreenButton = tool(
    expanded ? "Sair da tela cheia" : "Tela cheia",
    <MapControlIcon name={expanded ? "shrink" : "expand"} />,
    () => void fullscreen(),
    { pressed: expanded },
  );
  const cameraTools = (
    <>
      {tool("Aproximar", <MapControlIcon name="zoomIn" />, () => handle()?.zoom(1.2))}
      {tool("Afastar", <MapControlIcon name="zoomOut" />, () => handle()?.zoom(1 / 1.2))}
      {representation === "ready" && (
        <>
          {tool("Girar à esquerda", <MapControlIcon name="rotateLeft" />, () =>
            handle()?.rotate(-1),
          )}
          {tool("Girar à direita", <MapControlIcon name="rotateRight" />, () =>
            handle()?.rotate(1),
          )}
        </>
      )}
    </>
  );
  const navigationControls = (
    <div className="im-map-control-group im-map-navigation" role="group" aria-label="Câmera">
      {!compactHeader && cameraTools}
      {tool(
        inspectedId ? "Reenquadrar pavilhão" : "Reenquadrar área Indumóveis",
        <MapControlIcon name="frame" />,
        () => {
          pauseWalking();
          if (inspectedId) handle()?.focus(inspectedId);
          else handle()?.restoreCommercial();
        },
      )}
      {!compactHeader && fullscreenButton}
    </div>
  );
  const qualityText = {
    auto: "Automática",
    light: "Leve",
    balanced: "Equilibrada",
    detailed: "Detalhada",
  }[quality];
  const displayText =
    representation === "ready"
      ? qualityText + " · " + (lighting === "warm" ? "Quente" : "Natural")
      : "Planta leve 2D";
  const displayTools = (
    <div className="im-map-control-group im-map-display" role="group" aria-label="Exibição e ajuda">
      {compactHeader && menuTool("more", <MapControlIcon name="more" />)}
      {menuTool("display", <MapControlIcon name="layers" />)}
      {menuTool("help", <MapControlIcon name="help" />)}
    </div>
  );
  const headerActions = (
    <div className="im-map-header-actions">
      <button
        ref={walkingButton}
        type="button"
        className="im-map-button im-map-button-labeled im-walking-toggle"
        aria-label="Navegar pelo parque"
        title="Navegar pelo parque"
        aria-expanded={walking.state.active}
        aria-controls={walking.state.active ? walkingPanelId : undefined}
        onClick={() => {
          if (walking.state.active) endWalking();
          else {
            if (menu) setMenu(null);
            walking.dispatch({ type: "open" });
          }
        }}
      >
        <MapControlIcon name="walk" />
        <span className="im-map-button-label">
          <span className="im-map-walk-detail">Navegar pelo parque</span>
          <span className="im-map-walk-short" aria-hidden="true">
            Navegar
          </span>
        </span>
      </button>
      {showArrival && (
        <button
          type="button"
          ref={arrivalButton}
          aria-label="Chegar à Indumóveis"
          title="Chegar à Indumóveis"
          className="im-map-button im-map-button-labeled im-arrival-open"
          onClick={openArrival}
        >
          <Car />
          <span className="im-map-button-label">Chegar à Indumóveis</span>
        </button>
      )}
      {saleMode?.canUse &&
        tool(
          "Modo Comercialização",
          <MapSaleIcon active={salesActive} />,
          () => {
            if (!salesActive && entity?.kind === "lot") {
              close();
              workspace.current
                ?.querySelector<HTMLButtonElement>("[data-guided-sales-toggle]")
                ?.focus();
            }
            if (menu) setMenu(null);
            setSaleNotice("");
            saleMode.toggleMode();
          },
          {
            pressed: salesActive,
            visibleLabel: "Comercialização",
            className: "im-map-sale-toggle",
            salesToggle: true,
          },
        )}
      {menuTool("search", <Search />, searchTool)}
    </div>
  );
  return (
    <div
      ref={workspace}
      data-guided-sales-host=""
      data-arrival={arrival ? true : undefined}
      className={`im-map-workspace ${expanded ? "is-expanded" : ""} ${compactHeader ? "has-compact-header" : ""} ${landscapeLayout ? "is-landscape" : ""} ${salesActive ? "is-sales-active" : ""}`}
      style={
        {
          "--im-open": `${MOTION.panelOpen}ms`,
          "--im-close": `${MOTION.panelClose}ms`,
          "--im-hover": `${MOTION.hover}ms`,
          "--im-menu": `${MOTION.menuOpen}ms`,
          "--im-menu-close": `${MOTION.menuClose}ms`,
          "--im-tooltip": `${MOTION.tooltip}ms`,
          "--im-expand": `${MOTION.panelExpand}ms`,
          "--im-menu-right": `${menuRight}px`,
          "--im-detail-bottom": `${insets.bottom}px`,
          "--im-detail-side": `${insets.right}px`,
          "--im-wine": MAP_CONTROL_COLORS.wine,
          "--im-ruby": MAP_CONTROL_COLORS.ruby,
          "--im-ruby-deep": MAP_CONTROL_COLORS.rubyDeep,
          "--im-ruby-rim": MAP_CONTROL_COLORS.rim,
          "--im-glass-tint": MAP_CONTROL_COLORS.glassTint,
          "--im-glass-shade": MAP_CONTROL_COLORS.glassShade,
          "--im-glass-ink": MAP_CONTROL_COLORS.ink,
        } as React.CSSProperties
      }
    >
      <header className="im-map-header">
        <div className="im-map-heading">
          <h1>Mapa Comercial</h1>
          {selection.id &&
            tool("Voltar à vista anterior", <ArrowLeft />, close, { className: "im-map-return" })}
        </div>
        <div className="im-map-header-utility">
          <div className="im-map-stock-key">
            <CommercialLotLegend statuses={Object.values(statuses)} variant="map-header" />
            {salesActive && (
              <button
                type="button"
                className="im-map-selection-key"
                aria-label="Explicar seleção para venda"
                aria-expanded={menu === "display"}
                aria-controls={menu === "display" ? `${menuPrefix}-display` : undefined}
                onClick={(event) => toggleMenu("display", event.currentTarget)}
              >
                <i aria-hidden="true" style={{ background: SALES_MAP_COLORS.selected }} />
                <span>
                  Seleção<span className="im-map-selection-key-detail"> para venda</span>
                </span>
              </button>
            )}
          </div>
          {headerActions}
        </div>
      </header>
      <div
        ref={stage}
        className="im-map-stage"
        data-representation={representation}
        data-popover={menu ?? undefined}
      >
        {arrival && <ArrivalPanel session={arrival} retry={openArrival} />}
        <div className="im-map-nav-area">
          <nav className="im-map-dock" data-quality={quality} aria-label="Navegação do mapa">
            {viewControls}
            {navigationControls}
            {displayTools}
          </nav>
        </div>
        {representation !== "ready" && (
          <Map2D
            {...common}
            ref={lightMap}
            onPavilionProjection={pavilionProgress.length ? projectPavilions : undefined}
            onNavigate={() => {
              lightNavigated.current = true;
              pauseWalking();
            }}
            onGestureChange={(active) => {
              lightGesture.current = active;
            }}
            onReady={() => {
              performance.mark("indumoveis:2d-interactive");
            }}
          />
        )}
        {Renderer && (
          <div className={`im-map-renderer ${representation === "ready" ? "is-ready" : ""}`}>
            <Renderer
              {...common}
              ref={map}
              onPavilionProjection={pavilionProgress.length ? projectPavilions : undefined}
              readInitialTarget={readInitialTarget}
              canPresent={canPresent}
              onReady={() => {
                performance.mark("indumoveis:3d-interactive");
                setRepresentation("ready");
              }}
            />
          </div>
        )}
        {walking.state.active && (
          <WalkingPanel
            id={walkingPanelId}
            walking={walking}
            network={walkingNetwork}
            preview={!!walkingPreview}
            close={endWalking}
            recenter={recenterWalking}
            picked={walkingPicked}
            clearPicked={() => setWalkingPicked(null)}
          />
        )}
        <PavilionSalesProgressMarkers
          ref={progressLayer}
          segments={showProgress ? pavilionProgress : emptyProgress}
          selectedPavilion={pavilionNumber}
          insets={insets}
        />
        <div
          className={`im-map-caption ${representation === "ready" ? "im-map-live" : ""}`}
          role="status"
          aria-live="polite"
        >
          {representation === "ready" ? (
            orientationFree ? (
              "Orientação livre"
            ) : view === "top" ? (
              "Vista superior"
            ) : view === "front" ? (
              "Vista oblíqua"
            ) : (
              "Perspectiva 3D"
            )
          ) : (
            <>
              <span className={`im-map-dot ${representation !== "2d" ? "is-busy" : ""}`} />
              {representation === "preparing"
                ? "Planta disponível · preparando 3D"
                : representation === "recovering"
                  ? "Planta disponível · recuperando 3D"
                  : "Planta 2D"}
            </>
          )}
        </div>
        {representation === "ready" && (
          <div className="im-map-attribution" style={{ bottom: Math.max(5, insets.bottom + 5) }}>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              aria-label="Entorno: dados de OpenStreetMap, licença ODbL"
            >
              © OpenStreetMap
            </a>
            <span aria-hidden="true"> · </span>
            <a href="/landscape/santa-rosa/creditos.txt" target="_blank" rel="noreferrer">
              Créditos da paisagem
            </a>
          </div>
        )}
        {(notice || commercialState !== "confirmed") && (
          <div className="im-map-notice" role="status">
            {commercialState === "loading"
              ? "Consultando disponibilidade…"
              : notice || "Situação comercial não confirmada."}
          </div>
        )}
        {salesActive && saleNotice && (
          <div className="im-map-sales-notice" role="status">
            {saleNotice}
          </div>
        )}
        {identifiedName && (
          <div
            className="im-map-identity"
            role="status"
            aria-live="polite"
            style={{ bottom: Math.max(5, insets.bottom + 5) + 28 }}
          >
            <strong>{identifiedName}</strong>
            <span>Estrutura permanente do parque · sem situação comercial</span>
            {identified && walkingAction(identified)}
          </div>
        )}
        {displayedMenu && (
          <section
            className={`im-map-popover im-map-popover-${displayedMenu} ${!menu ? "closing" : ""}`}
            id={`${menuPrefix}-${displayedMenu}`}
            aria-hidden={!menu}
            aria-label={MENU_LABELS[displayedMenu].label}
          >
            <div inert={!menu}>
              <div className="im-map-popover-title">
                <h2>{MENU_LABELS[displayedMenu].title}</h2>
                <button
                  ref={menuClose}
                  type="button"
                  className="im-map-button"
                  aria-label={displayedMenu === "help" ? "Fechar ajuda" : "Fechar menu"}
                  onClick={dismissMenu}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              {displayedMenu === "more" ? (
                <div className="im-map-mobile-camera" role="group" aria-label="Câmera">
                  {cameraTools}
                  {fullscreenButton}
                </div>
              ) : displayedMenu === "search" ? (
                <>
                  <label className="im-map-search">
                    <Search size={18} />
                    <input
                      ref={searchInput}
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setLandmarkNotice("");
                      }}
                      aria-label={searchName}
                      placeholder={searchName}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          workspace.current
                            ?.querySelector<HTMLButtonElement>(".im-map-result:not(:disabled)")
                            ?.focus();
                        }
                      }}
                    />
                    {query && tool("Limpar busca", <X />, () => setQuery(""))}
                  </label>
                  <select
                    aria-label="Localização"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  >
                    <option value="">Todo o recorte</option>
                    {locations.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                  {landmarkNotice && <p role="status">{landmarkNotice}</p>}
                  <div className="im-map-results" role="group" aria-label="Resultados da busca">
                    {results.length ? (
                      results.map((result) => (
                        <button
                          className="im-map-result"
                          key={
                            result.type === "entity"
                              ? result.entity.id
                              : `landmark:${result.landmark.id}`
                          }
                          aria-pressed={
                            result.type === "entity"
                              ? salesActive && result.entity.kind === "lot"
                                ? saleSelectedGeometryIds.has(result.entity.id)
                                : selection.id === result.entity.id
                              : undefined
                          }
                          onClick={(e) => {
                            if (result.type === "entity")
                              selectFromMap(result.entity.id, e.detail === 0);
                            else if (walking.state.active) {
                              pauseWalking();
                              setWalkingPicked({
                                id: result.landmark.id,
                                label: result.landmark.name,
                              });
                              dismissMenu();
                            } else if (handle()?.focusLandmark(result.landmark.id)) {
                              pauseWalking();
                              setIdentified(result.landmark.id);
                              setLandmarkNotice("");
                              dismissMenu();
                            } else
                              setLandmarkNotice(
                                "Não foi possível enquadrar esta estrutura no momento.",
                              );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                              e.preventDefault();
                              const rows = Array.from(
                                workspace.current?.querySelectorAll<HTMLButtonElement>(
                                  ".im-map-result:not(:disabled)",
                                ) ?? [],
                              );
                              const index = rows.indexOf(e.currentTarget);
                              rows[
                                Math.max(
                                  0,
                                  Math.min(
                                    rows.length - 1,
                                    index + (e.key === "ArrowDown" ? 1 : -1),
                                  ),
                                )
                              ]?.focus();
                            }
                          }}
                        >
                          <span className="im-map-result-icon" aria-hidden="true">
                            {result.type === "entity" && result.entity.kind === "pavilion" ? (
                              <Box />
                            ) : result.type === "entity" && result.entity.kind === "lot" ? (
                              <Scan />
                            ) : (
                              <MapIcon />
                            )}
                          </span>
                          <span className="im-map-result-copy">
                            <strong>
                              {result.type === "entity"
                                ? result.entity.label
                                : result.landmark.name}
                            </strong>
                            <small>
                              {result.type === "entity"
                                ? result.entity.location
                                : representation === "ready"
                                  ? "Estrutura do parque"
                                  : "Disponível no mapa 3D"}
                            </small>
                          </span>
                          {result.type === "entity" &&
                          (salesActive && result.entity.kind === "lot"
                            ? saleSelectedGeometryIds.has(result.entity.id)
                            : selection.id === result.entity.id) ? (
                            <Check className="im-map-result-check" aria-hidden="true" />
                          ) : result.type === "entity" && statuses[result.entity.id] ? (
                            <span className="im-map-result-status">
                              {SPACE_STATUS[statuses[result.entity.id]]?.label ?? "Não confirmada"}
                            </span>
                          ) : null}
                        </button>
                      ))
                    ) : (
                      <p>Nenhum resultado. Tente outro número ou localização.</p>
                    )}
                  </div>
                </>
              ) : displayedMenu === "display" ? (
                <div className="im-map-display-panel">
                  <section aria-label="Visualização">
                    <div className="im-map-display-section-heading">
                      <h3>Visualização</h3>
                      <span>{displayText}</span>
                    </div>
                    <div className="im-map-display-fields">
                      <label>
                        Qualidade gráfica
                        <select
                          value={quality}
                          onChange={(e) => {
                            const next = e.target.value as MapQuality;
                            setQuality(next);
                            writeQualityPreference(next);
                          }}
                        >
                          <option value="auto">Automática</option>
                          <option value="light">Leve</option>
                          <option value="balanced">Equilibrada</option>
                          <option value="detailed">Detalhada</option>
                        </select>
                      </label>
                      {representation !== "2d" && (
                        <label>
                          Iluminação
                          <select
                            value={lighting}
                            onChange={(e) => {
                              const next = e.target.value as MapLightingMode;
                              setLighting(next);
                              writeLightingPreference(next);
                            }}
                          >
                            <option value="natural">Natural</option>
                            <option value="warm">Quente</option>
                          </select>
                        </label>
                      )}
                    </div>
                    <div className="im-map-display-actions">
                      <button
                        className="im-map-action"
                        onClick={() => handle()?.restoreCommercial()}
                      >
                        <MapControlIcon name="frame" /> Enquadrar área Indumóveis
                      </button>
                      {representation === "ready" && (
                        <button
                          className="im-map-action"
                          onClick={() => handle()?.restoreOverview()}
                        >
                          <Scan /> Enquadrar parque completo
                        </button>
                      )}
                      <button className="im-map-action" onClick={changeRepresentation}>
                        {representation === "2d" ? <Box /> : <MapIcon />}
                        {representation === "2d" ? "Tentar visualização 3D" : "Usar planta leve 2D"}
                      </button>
                    </div>
                  </section>
                  <section aria-label="Camadas">
                    <h3>Camadas</h3>
                    <label className="im-map-layer-toggle">
                      <input
                        type="checkbox"
                        checked={showNumbers}
                        onChange={(e) => setShowNumbers(e.target.checked)}
                      />
                      Números d{article}s {names}
                    </label>
                    {!!pavilionProgress.length && (
                      <label className="im-map-layer-toggle">
                        <input
                          type="checkbox"
                          checked={showProgress}
                          onChange={(e) => setShowProgress(e.target.checked)}
                        />
                        Ocupação dos pavilhões
                      </label>
                    )}
                    <CommercialLotLegend
                      statuses={Object.values(statuses)}
                      salesActive={salesActive}
                      variant="map-full"
                    />
                    {salesActive && (
                      <p className="im-map-display-note">
                        O verde-petróleo indica {article}s {names} incluíd{article}s na seleção para
                        venda.
                      </p>
                    )}
                    <ul className="im-map-feature-key" aria-label="Símbolos do parque">
                      <li>
                        <i className="im-key im-key-lot" /> Contorno de {externalTerm.toLowerCase()}
                      </li>
                      <li>
                        <i className="im-key im-key-building" /> Pavilhão ou apoio
                      </li>
                      <li>
                        <i className="im-key im-key-green" /> Área natural
                      </li>
                    </ul>
                  </section>
                </div>
              ) : (
                <MapNavigationHelp
                  twoDimensional={representation !== "ready"}
                  directions={
                    <>
                      {tool("Mover para cima", <ArrowUp />, () => handle()?.pan(0, -1))}
                      {tool("Mover para esquerda", <ArrowLeft />, () => handle()?.pan(-1, 0))}
                      {tool("Mover para direita", <ArrowRight />, () => handle()?.pan(1, 0))}
                      {tool("Mover para baixo", <ArrowDown />, () => handle()?.pan(0, 1))}
                    </>
                  }
                />
              )}
            </div>
          </section>
        )}
        {entity && (
          <aside
            ref={panel}
            className={`im-map-detail ${selection.phase} ${selection.expanded ? "is-expanded" : ""}`}
            data-unit={!!externalLot}
            aria-label="Detalhes da área"
            aria-live="polite"
            aria-hidden={selection.phase === "closing"}
          >
            <div inert={selection.phase === "closing"}>
              <div className="im-map-detail-heading">
                <div className="im-map-detail-top">
                  <span className="im-map-detail-kind">
                    {interiorPavilion === 8 ? (
                      <img
                        src="/brand/fornecedores-construcao/placa-08.svg"
                        alt=""
                        width={32}
                        height={27}
                      />
                    ) : entity.kind === "pavilion" ? (
                      <Box aria-hidden="true" />
                    ) : (
                      <MapIcon aria-hidden="true" />
                    )}
                    {entity.kind === "pavilion"
                      ? "Pavilhão"
                      : entity.kind === "lot"
                        ? externalLot?.segmentKey === "automobile"
                          ? "Salão do Automóvel"
                          : "Área externa"
                        : "Referência do parque"}
                  </span>
                  <button
                    ref={closeButton}
                    className="im-map-button"
                    aria-label="Fechar ficha"
                    onClick={close}
                  >
                    <X />
                  </button>
                </div>
                {!externalLot && (
                  <>
                    <h2>{entity.label}</h2>
                    <p className="im-map-location">{entity.location}</p>
                  </>
                )}
              </div>
              {externalLot ? (
                <>
                  <CommercialUnitSummary
                    lot={externalLot}
                    headingRef={unitTitle}
                    inventory={lotsByGeometry}
                    location={
                      externalLot.physical?.street ??
                      entity.location.replace(/^(Área externa|Salão do Automóvel) · /, "")
                    }
                    onSelect={(member) => {
                      if (!member.geometryId) return;
                      focusMember.current = true;
                      select(member.geometryId);
                      onChooseMember?.(member.id);
                    }}
                    onStart={close}
                  >
                    {renderExternalReview?.(externalLot)}
                  </CommercialUnitSummary>
                  {walkingAction(entity.id)}
                </>
              ) : (
                <>
                  <div className="im-map-detail-summary">
                    {summaryArea != null ? (
                      <>
                        <strong>{area(summaryArea)}</strong>
                        <span>
                          {entity.kind === "pavilion"
                            ? interiorPavilion === 13
                              ? "Área total declarada na planta"
                              : "Área total declarada do edifício"
                            : "Área declarada na planta"}
                        </span>
                      </>
                    ) : (
                      <span>Área não confirmada</span>
                    )}
                    {entity.kind === "lot" && (
                      <span>
                        {status
                          ? (SPACE_STATUS[status]?.label ?? "Situação não confirmada")
                          : "Situação não confirmada"}
                      </span>
                    )}
                    {activeProgress && (
                      <div className="im-map-pavilion-progress">
                        <strong>
                          {formatCommercialPercent(
                            activeProgress.total > 0 ? activeProgress.soldPercent : null,
                          )}
                        </strong>
                        <span>{pavilionSalesCount(activeProgress, terms.map)}</span>
                      </div>
                    )}
                  </div>
                  {walkingAction(entity.id)}
                  {interiorPavilion && onOpenInterior && (
                    <button
                      className="im-map-action im-map-action-primary im-map-interior-action"
                      onClick={() => {
                        if (editionId)
                          saveParkReturn(
                            {
                              editionId,
                              selectionId: entity.id,
                              camera: walkingCameraPrivate.current
                                ? undefined
                                : handle()?.captureCamera?.(),
                              view,
                              orientationFree,
                              search: parkSearch,
                            },
                            userId,
                          );
                        onOpenInterior(interiorPavilion);
                      }}
                    >
                      <ArrowRight size={18} /> Acesso Interno
                    </button>
                  )}
                  <button
                    className="im-map-expand"
                    aria-expanded={selection.expanded}
                    aria-label={selection.expanded ? "Recolher ficha" : "Mais detalhes"}
                    onClick={() => dispatch({ type: "expand" })}
                  >
                    {selection.expanded ? <ChevronDown /> : <ChevronUp />}
                    <span>{selection.expanded ? "Recolher ficha" : "Mais detalhes"}</span>
                  </button>
                  <div
                    className="im-map-detail-body"
                    inert={!selection.expanded && insets.bottom > 0}
                  >
                    <div>
                      {entity.kind === "lot" && (
                        <dl>
                          <dt>Situação comercial</dt>
                          <dd
                            className={`im-map-commercial-status ${status ? "is-confirmed" : ""}`}
                          >
                            {status
                              ? (SPACE_STATUS[status]?.label ?? "Não confirmada")
                              : "Não confirmada"}
                          </dd>
                        </dl>
                      )}
                      {note && <p>{note}</p>}
                      {entity.kind === "pavilion" && (
                        <>
                          {activeProgress && onOpenCommercialDashboard && (
                            <button
                              className="im-map-action"
                              onClick={() => onOpenCommercialDashboard(activeProgress.key)}
                            >
                              <BarChart3 size={18} /> Ver na dashboard comercial
                            </button>
                          )}
                          <button
                            className={`im-map-action ${interiorPavilion ? "" : "im-map-action-primary"}`}
                            onClick={() => {
                              setInspectedId(entity.id);
                            }}
                          >
                            <Box size={18} />
                            Inspecionar sem cobertura
                          </button>
                          {!interiorPavilion && (
                            <p>
                              Casca arquitetônica com piso e acessos. Espaços internos ainda não
                              cadastrados nesta base.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
        <span className="im-map-live" aria-live="polite">
          {selection.id
            ? externalLot
              ? `${terms.unit(externalLot.segmentKey)} ${externalLot.code}`
              : ENTITIES.find((e) => e.id === selection.id)?.label
            : ""}
        </span>
      </div>
    </div>
  );
}
