import { corridor } from "./arrival/coverage";
import { preview as arrivalPreview, type Arrival } from "./arrival/session";
import type { ArrivalController } from "./arrival/controller";
import { createSoldSurface } from "./soldSurface";
import { forwardRef, useLayoutEffect, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { WALKING_CONTEXT_POLYGONS } from "./walking/coverage";
import { createWalkingLayer } from "./walking/walkingLayer";
import type { WalkingOverlay } from "./walking/useParkWalking";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { configureMapInput, prepareSecondaryPan } from "./mapInput";
import { createReflectionEnvironment } from "./reflectionEnvironment";
import {
  createLandscapeUniforms,
  createRegionalLandscape,
  landscapeQuality,
  type LandscapeDiagnostic,
} from "./regionalLandscape";
import { createMapLighting } from "./mapLighting";
import {
  createInitialGrassMaterial,
  createSurfaceMaterials,
  SURFACE_PALETTE,
} from "./surfaceMaterials";
import { createSoftwareMaterials } from "./softwareMaterials";
import { createVegetation, CONTEXT_WOODLAND } from "./vegetation";
import { createPhotoPavilionSetting } from "./photoPavilionSettingGeometry";
import { getRegisteredParkWoodland } from "./parkPlanting";
import { selectParkLotTrees } from "./parkLotPlanting";
import { createTerrain, TERRAIN } from "./terrain";
import { derivePavilionGround } from "./pavilionGround";
import {
  DAYLIGHT,
  createDaylightSky,
  createDaylightBackground,
  prepareDaylightSky,
} from "./daylight";
import { createSunShadows } from "./sunShadows";
import { createLotGrass } from "./lotGrass";
import type { createUrbanContext } from "./urbanContext";
import type { createPermanentPark } from "./permanentPark";
import type { createParkContextShadows } from "./parkContextShadows";
import {
  PARK_NAVIGATION_FOOTPRINT,
  PERMANENT_PARK_LANDMARKS,
  PARK_CORE_ENTITIES,
  PARK_RENDER_ENTITIES,
} from "./permanentParkLayout";
import type { PermanentParkLandmark } from "./permanentParkLayout";
import { pointInPolygon, polygonBounds } from "./geometry";
import { createParkDetails, deriveParkDetails, lotStatusBands } from "./parkDetails";
import { createCommercialBoundaries } from "./commercialBoundaries";
import {
  interiorLotAnchor,
  lotLabelAxis,
  lotLabelExtent,
  lotLabelFacing,
  lotLabelProjection,
  lotNumberFit,
  LOT_GRAPHICS,
} from "./commercialPresentation";
import { createSolarShadows } from "./solarShadows";
import { isSoftwareRasterizer, ResolutionBudget } from "./performanceBudget";
import { VISUAL_THEME as PALETTE, COMMERCIAL_STATUS_COLORS, SALES_MAP_COLORS } from "./visualTheme";
import {
  STREET_LABEL,
  isWalkway,
  projectedTextMetrics,
  streetLabelCorridor,
  streetLabelPresentation,
  streetLabelVisible,
} from "./labelPolicy";
import { LotAnnotations, type AnnotationLayer } from "./LotAnnotations";
import { annotationViewport } from "./lotDimensions";
import { MAP_BOUNDS, type MapEntity, type Point } from "./data/territory";
import {
  framingDistance,
  framingBoxDistance,
  framingPointsDistance,
  initialQuality,
  isClick,
  MOVEMENT,
  nextAdaptiveQuality,
  resolvePixelRatio,
  readableLabelSize,
  shouldUseLightFallback,
  smoothStep,
  viewDirection,
  NAVIGATION,
  smallestSelectableSpan,
  createNavigationEnvelope,
  constrainNavigationPose,
  minimumNavigationDistance,
  createSelectionNavigationSession,
  normalizedWheelDelta,
  wheelZoomDistance,
  wheelZoomProgress,
  validWheelAnchor,
  WHEEL_ZOOM,
  touchTwistDelta,
  type QualityTier,
} from "./navigation";
import type {
  MapHandle,
  MapLightingMode,
  MapRendererProps,
  MapView,
  PavilionProjection,
} from "./types";
import { pavilionMarkerScale } from "./pavilionSalesProgress";
import { createPavement } from "./pavement";
import { parkSnapshot } from "./parkSnapshot";
import { createArvoredo } from "./arvoredo";
import {
  buildArchitecture,
  getArchitectureDefinition,
  architectureVisualHeight,
} from "./architecture";

type Pose = { position: THREE.Vector3; target: THREE.Vector3 };
type Runtime = MapHandle & {
  setActive(active: boolean): void;
  update(): void;
  setWalkingOverlay(overlay: WalkingOverlay | null): void;
  dispose(): void;
};
const ENTITIES = PARK_CORE_ENTITIES;
function rebasePoseTarget(pose: Pose, target: Point) {
  pose.position.x += target[0] - pose.target.x;
  pose.position.z += target[1] - pose.target.z;
  pose.target.x = target[0];
  pose.target.z = target[1];
}
type Diagnostic = {
  arrival?: Pick<ArrivalController, "stats" | "inspect">;
  phases: Record<string, number>;
  enabled: boolean;
  instance: string;
  active: boolean;
  contextCount: number;
  frames: number;
  createdContexts: number;
  activeContexts: number;
  activeLoops: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  textureBytes: number;
  environmentBytes: number;
  environmentPeakBytes: number;
  environmentPrepareMs: number;
  essentialProgramsPreparationMs: number;
  environmentReadyAt?: number;
  skyPreparationMs: number;
  terrainPreparationMs: number;
  landscape: LandscapeDiagnostic;
  skyReadyAt?: number;
  daylight: {
    mode: MapLightingMode;
    profileKey: string;
    mix: number;
    sunDirection: readonly number[];
    skyDetail: string;
    skyBytes: number;
    environmentPreparations: number;
    shadowDraws: number;
  };
  ambientFrames: number;
  optionalFailures: string[];
  labels: { id: string; scale: number; visible: boolean; textHeightPx: number }[];
  lotLabels: {
    id: string;
    visible: boolean;
    textHeightPx: number;
    rect: { x: number; y: number; w: number; h: number };
    anchor: Point;
    /** Fixed baseline in drawing coordinates and its current reading side. */
    axis: Point;
    facing: 1 | -1;
  }[];
  dpr: number;
  buffer: [number, number];
  tier: QualityTier;
  cameraState: "idle" | "manual" | "transition";
  target: Point;
  position: [number, number, number];
  distance: number;
  polar: number;
  azimuth: number;
  inspectedId: string | null;
  readyAt?: number;
  frameIntervals: number[];
  renderDurations: number[];
  contextLosses: number;
  failureReason?: string;
  slowFrameWindows: number;
  sampledFrameWindows: number;
  selectionDrawAt?: number;
  lastSelectedId?: string | null;
  project(id: string, heightFraction?: number): { x: number; y: number } | null;
  resetSamples(): void;
  loseContext(): void;
  /** Deterministic lab captures only; never used by product controls. */
  setReferencePose(position: [number, number, number], target: Point): void;
  transforms(): { name: string; matrix: number[] }[];
  pickAt(x: number, y: number): string | null;
  navigation: ReturnType<typeof createNavigationEnvelope> | null;
  terrain: {
    bounds: ReturnType<typeof createNavigationEnvelope>["terrainBounds"];
    textureBytes: number;
    pickable: boolean;
    mapsReady: boolean;
  } | null;
  realism: {
    ready: boolean;
    preparationMs: number;
    pbr: {
      requestedWidth: number;
      boundWidth: number;
      peakBytes: number;
      loaded: boolean;
      compressed: boolean;
      source: string;
      textureBytes: number;
      reason?: string;
    } | null;
    grass: ReturnType<typeof createLotGrass>["metadata"] | null;
    planting: ReturnType<typeof createVegetation>["metadata"] | null;
    woodland: ReturnType<typeof createVegetation>["metadata"] | null;
    urban: ReturnType<typeof createUrbanContext>["metadata"] | null;
    shadows: { enabled: boolean; updates: number; textureBytes: number };
    contextShadows?: ReturnType<typeof createParkContextShadows>["metadata"];
    adaptiveResolution: number;
    softwareRasterizer: boolean;
  };
};

declare global {
  interface Window {
    __indumoveisMap?: Diagnostic;
  }
}

const ENTITY_BY_ID = new Map(ENTITIES.map((entity) => [entity.id, entity]));
const STREET_CORRIDORS = new Map(
  ENTITIES.filter((entity) => entity.kind === "road").map((entity) => [
    entity.id,
    streetLabelCorridor(entity, ENTITIES),
  ]),
);
function isGroundReference(entity: MapEntity) {
  return (
    entity.kind === "road" || (entity.kind === "support" && !getArchitectureDefinition(entity))
  );
}
const GROUND_REFERENCE_CORRIDORS = new Map(
  ENTITIES.filter((entity) => isGroundReference(entity) && entity.kind !== "road").map((entity) => {
    const box = boundsOf(entity).box;
    return [
      entity.id,
      { length: Math.max(0, box.width - 0.64), width: Math.max(0, box.depth - 0.64) },
    ];
  }),
);
const PAVILION_LABELS: Record<string, string> = {
  "indumoveis:pavilion:1": "P1 · Mostra",
  "indumoveis:pavilion:3": "P3",
  "indumoveis:pavilion:8": "P8",
  "indumoveis:pavilion:12": "P12",
  "indumoveis:pavilion:13": "P13",
  "indumoveis:pavilion:14": "P14",
};
const WIDTH = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
const DEPTH = MAP_BOUNDS.maxY - MAP_BOUNDS.minY;
const DIAGONAL = Math.hypot(WIDTH, DEPTH);
const CENTER: Point = [
  (MAP_BOUNDS.minX + MAP_BOUNDS.maxX) / 2,
  (MAP_BOUNDS.minY + MAP_BOUNDS.maxY) / 2,
];
const COMMERCIAL_HEIGHT = Math.max(...ENTITIES.map(architectureVisualHeight));
// Drawing coordinates, never metres: use the short dimension of real selectable lots.
const SMALLEST_LOT_SPAN = smallestSelectableSpan(
  ENTITIES.filter((entity) => entity.kind === "lot").map((entity) => entity.polygon),
);
const COMMERCIAL_POLYGONS = ENTITIES.map((entity) => entity.polygon);
/** Generous illustrative height (about 13 m) for identifying a permanent
 * structure by a click on its walls or roof; not a surveyed level. */
const LANDMARK_PICK_HEIGHT = 6;
function polygonGeometry(polygon: Point[], height: number) {
  const triangles = THREE.ShapeUtils.triangulateShape(
    polygon.map(([x, y]) => new THREE.Vector2(x, y)),
    [],
  );
  const vertices: number[] = [];
  for (const [a, b, c] of triangles) {
    const pa = polygon[a],
      pb = polygon[b],
      pc = polygon[c];
    // Sheet y points down. Keep the ground-facing conversion explicit so no
    // accidental mirror or blanket DoubleSide material can hide wrong normals.
    const crossY = (pb[1] - pa[1]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[1] - pa[1]);
    const ordered = crossY >= 0 ? [pa, pb, pc] : [pa, pc, pb];
    for (const p of ordered) vertices.push(p[0], height, p[1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function edges(polygon: Point[], height: number) {
  return polygon.flatMap((p, i) => {
    const next = polygon[(i + 1) % polygon.length];
    return [p[0], height, p[1], next[0], height, next[1]];
  });
}

function boundsOf(entity?: MapEntity) {
  const points = entity?.polygon ?? [
    [MAP_BOUNDS.minX, MAP_BOUNDS.minY],
    [MAP_BOUNDS.maxX, MAP_BOUNDS.maxY],
  ];
  const minX = Math.min(...points.map((p) => p[0])),
    maxX = Math.max(...points.map((p) => p[0]));
  const minY = Math.min(...points.map((p) => p[1])),
    maxY = Math.max(...points.map((p) => p[1]));
  return {
    center: [(minX + maxX) / 2, (minY + maxY) / 2] as Point,
    radius: Math.hypot(maxX - minX, maxY - minY, entity ? architectureVisualHeight(entity) : 0) / 2,
    box: {
      width: maxX - minX,
      depth: maxY - minY,
      height: entity ? architectureVisualHeight(entity) : 0,
    },
  };
}

function statusColor(status?: string) {
  if (status === "vendido") return SALES_MAP_COLORS.sold;
  return COMMERCIAL_STATUS_COLORS[status?.toLowerCase() ?? ""] ?? PALETTE.lot;
}

/** A single browser-only WebGL context. Its lifetime is independent of selection,
 * API refetch, panel state and size. This module is imported only by React.lazy. */
const MapRenderer = forwardRef<MapHandle, MapRendererProps>(function MapRenderer(props, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const annotations = useRef<AnnotationLayer>(null);
  const latest = useRef(props);
  latest.current = props;
  const runtimeRef = useRef<Runtime | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      focus: (id) => runtimeRef.current?.focus(id),
      focusLandmark: (id) => runtimeRef.current?.focusLandmark(id) ?? false,
      zoom: (factor) => runtimeRef.current?.zoom(factor),
      pan: (dx, dy) => runtimeRef.current?.pan(dx, dy),
      rotate: (direction) => runtimeRef.current?.rotate(direction),
      getTarget: () => runtimeRef.current?.getTarget() ?? CENTER,
      captureCamera: () => runtimeRef.current?.captureCamera?.(),
      followWalkingPoint: (point) => runtimeRef.current?.followWalkingPoint?.(point),
      frameWalkingPath: (path) => runtimeRef.current?.frameWalkingPath?.(path),
      restoreOverview: () => runtimeRef.current?.restoreOverview(),
      restoreCommercial: () => runtimeRef.current?.restoreCommercial(),
    }),
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let runtime: Runtime | null = null;
    try {
      runtime = createMapRuntime(host, () => latest.current, annotations);
      runtimeRef.current = runtime;
    } catch (error) {
      latest.current.onFailure(error instanceof Error ? error.message : "renderer-initialization");
    }
    return () => {
      runtime?.dispose();
      runtimeRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    runtimeRef.current?.setActive(props.active !== false);
  }, [props.active]);

  useEffect(() => {
    runtimeRef.current?.update();
  }, [
    props.arrival,
    props.editionYear,
    props.selectedId,
    props.inspectedId,
    props.view,
    props.viewRevision,
    props.quality,
    props.lighting,
    props.gesture,
    props.insets.right,
    props.insets.bottom,
    props.statuses,
    props.showNumbers,
    props.highlightedIds,
    props.soldGroup,
    props.saleSelectedGeometryIds,
    props.onPavilionProjection,
    props.walkingContext,
    props.lotAnnotations,
  ]);

  useEffect(() => {
    runtimeRef.current?.setWalkingOverlay(props.walkingOverlay ?? null);
  }, [props.walkingOverlay]);

  return (
    <>
      <div
        ref={hostRef}
        className="ind-map-renderer"
        data-map-renderer="3d"
        style={{ position: "absolute", inset: 0, overflow: "hidden" }}
      />
      <svg className="im-map-dimensions-overlay" aria-hidden="true" pointerEvents="none">
        <LotAnnotations
          ref={annotations}
          lots={props.showNumbers === false ? undefined : props.lotAnnotations}
        />
      </svg>
    </>
  );
});

export default MapRenderer;

function createMapRuntime(
  host: HTMLDivElement,
  props: () => MapRendererProps,
  annotations: React.RefObject<AnnotationLayer | null>,
): Runtime {
  const rollback: (() => void)[] = [];
  try {
    return initializeMapRuntime(host, props, rollback, annotations);
  } catch (error) {
    for (const release of rollback.reverse()) {
      try {
        release();
      } catch {
        /* Keep the original initialization failure. */
      }
    }
    throw error;
  }
}

function initializeMapRuntime(
  host: HTMLDivElement,
  props: () => MapRendererProps,
  rollback: (() => void)[],
  annotations: React.RefObject<AnnotationLayer | null>,
): Runtime {
  let active = props().active !== false;
  const suspended = () => !active || document.hidden;
  performance.mark("indumoveis-map:renderer-start");
  const canvas = document.createElement("canvas");
  canvas.setAttribute(
    "aria-label",
    "Mapa tridimensional do parque. Use a busca e os controles para consulta por teclado.",
  );
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
  canvas.dataset.mapCanvas = "indumoveis";
  // Request the actual scene context, never a spare capability-probe context.
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!context) throw new Error("webgl2-unavailable");
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: false });
  } catch (error) {
    context.getExtension("WEBGL_lose_context")?.loseContext();
    throw error;
  }
  rollback.push(() => {
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  });
  host.appendChild(canvas);
  renderer.setClearColor(PALETTE.background);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const lighting = createMapLighting(props().lighting ?? "natural");
  renderer.toneMappingExposure = lighting.exposure;
  renderer.shadowMap.enabled = false;
  renderer.info.autoReset = true;
  const scene = new THREE.Scene();
  const commercialGroup = new THREE.Group();
  commercialGroup.name = "indumoveis-commercial-fixed";
  scene.add(commercialGroup);
  let sky = createDaylightSky();
  let fadingSky: typeof sky | null = null;
  const daylightAbort = new AbortController();
  function disposeSky() {
    daylightAbort.abort();
    fadingSky?.dispose();
    sky.dispose();
  }
  rollback.push(disposeSky);
  const landscapeUniforms = createLandscapeUniforms(lighting.skyRadiance, lighting.horizon);
  const landscape = createRegionalLandscape(
    renderer,
    landscapeUniforms,
    (mesh) => renderer.compileAsync(mesh, camera, scene),
    invalidate,
    isNavigating,
    () => (suspended() ? pauseWork() : undefined),
  );
  scene.add(landscape.group);
  rollback.push(() => landscape.dispose());
  const daylightBackground = createDaylightBackground(
    sky.texture,
    lighting.skyRadiance,
    landscapeUniforms,
  );
  scene.background = lighting.horizon;
  scene.add(daylightBackground.mesh);
  rollback.push(() => daylightBackground.dispose());
  const camera = new THREE.PerspectiveCamera(NAVIGATION.fovDegrees, 1, 0.1, DIAGONAL * 15);
  const controls = new OrbitControls(camera, canvas);
  rollback.push(() => controls.dispose());
  controls.enableDamping = false; // direct gesture mapping, independent of RAF cadence
  controls.screenSpacePanning = false;
  controls.enableRotate = true;
  controls.zoomToCursor = true;
  controls.rotateSpeed = 0.6;
  controls.panSpeed = 0.85;
  controls.zoomSpeed = 1.15;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  let softwareRasterizer = false;
  try {
    const extension = context.getExtension("WEBGL_debug_renderer_info");
    if (extension)
      softwareRasterizer = isSoftwareRasterizer(
        context.getParameter(extension.UNMASKED_RENDERER_WEBGL),
      );
  } catch {
    /* Driver metadata is optional; measured adaptation still applies. */
  }
  const automaticTier = () =>
    softwareRasterizer ? ("light" as const) : initialQuality(memory, navigator.hardwareConcurrency);
  let tier = props().quality === "auto" ? automaticTier() : (props().quality as QualityTier);
  let pendingTier: QualityTier | null = null;
  let pendingSoftwareMode: boolean | null = null;
  let width = Math.max(1, host.clientWidth),
    height = Math.max(1, host.clientHeight);
  let disposed = false,
    failed = false,
    essentialProgramsReady = false,
    ready = false,
    frame = 0,
    scheduled = 0,
    optionalTask = 0;
  let environmentTask = 0,
    ambientTimer = 0;
  let environmentTarget: THREE.WebGLRenderTarget | null = null;
  let environmentResource: ReturnType<typeof createReflectionEnvironment> | null = null;
  let environmentAttempted = false;
  let vegetation: ReturnType<typeof createVegetation> | null = null;
  let photoPavilionSetting: ReturnType<typeof createPhotoPavilionSetting> | null = null;
  let contextVegetation: ReturnType<typeof createVegetation> | null = null;
  let lotGrass: ReturnType<typeof createLotGrass> | null = null;
  let urban: ReturnType<typeof createUrbanContext> | null = null;
  let permanentPark: ReturnType<typeof createPermanentPark> | null = null;
  let permanentParkPrepared = false;
  let contextShadows: ReturnType<typeof createParkContextShadows> | null = null;
  let parkDetails: ReturnType<typeof createParkDetails> | null = null;
  let parkDetailsPrepared = false;
  let parkDetailsFailed = false;
  let contextTask = 0;
  let contextAttempted = false;
  let contextPrepared = false;
  const resolutionBudget = new ResolutionBudget({
    software: softwareRasterizer && props().quality === "auto",
  });
  let pendingResolution = false;
  let ambientDisabled = false;
  let ambientSlowFrames = 0;
  type CameraAction = "focus" | "view" | "wheel" | "zoom" | "rotate";
  let transition: {
    from: Pose;
    to: Pose;
    start: number;
    duration: number;
    kind: CameraAction;
  } | null = null;
  let wheelDirection = 0;
  let buttonZoomDirection = 0;
  const selectionSession = createSelectionNavigationSession<Pose>((value) => ({
    position: value.position.clone(),
    target: value.target.clone(),
  }));
  let previousInspected = props().inspectedId;
  let previousView = props().view;
  let previousViewRevision = props().viewRevision;
  let previousQuality = props().quality;
  let previousSelection: string | null = null;
  let originViewport: { width: number; height: number } | undefined;
  let selectionManuallyNavigated = false;
  let previousInsetRight = props().insets.right,
    previousInsetBottom = props().insets.bottom;
  let pendingVisibilityCheck = false;
  let lastActivity = 0,
    lastFrame = 0,
    lastQualityChange = 0;
  let slowWindows = 0,
    fastWindows = 0;
  const adaptiveSamples: number[] = [];
  const activePointers = new Map<
    number,
    {
      x: number;
      y: number;
      currentX: number;
      currentY: number;
      touch: boolean;
      candidate: string | null;
      primary: boolean;
    }
  >();
  let clickCancelled = false;
  let manualPolar = 0,
    manualAzimuth = 0,
    manualOrientationReported = false;
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  rollback.push(() => {
    for (const resource of resources) resource.dispose();
    scene.clear();
  });
  const pickables: THREE.Mesh[] = [];
  const labels: {
    entity: MapEntity;
    anchor: Point;
    multiline: boolean;
    glyphHeight: number;
    text: string;
    size: number;
    width: number;
    height: number;
    vertex: number;
    priority: number;
    vertical: boolean;
    textWidth: number;
    textHeight: number;
    visible: boolean;
    scale: number;
    textHeightPx: number;
    drawn: boolean;
    rect: { x: number; y: number; w: number; h: number };
    axis: Point;
    extent: { along: number; across: number };
    facing: 1 | -1;
    legible: boolean;
  }[] = [];
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const wheelAnchor = new THREE.Vector3();
  const scratch = new THREE.Vector3();
  const scratch2 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const projection = new THREE.Vector3();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reportedLandscapeBytes = 0;
  const diag: Diagnostic = {
    phases: {},
    enabled: new URLSearchParams(window.location.search).get("mapDiagnostics") === "1",
    instance: crypto.randomUUID(),
    active: true,
    contextCount: 1,
    frames: 0,
    createdContexts: 1,
    activeContexts: 1,
    activeLoops: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    programs: 0,
    textureBytes: 5_592_404, // 1024² RGBA label atlas including its complete mip chain.
    environmentBytes: 0,
    environmentPeakBytes: 0,
    environmentPrepareMs: 0,
    essentialProgramsPreparationMs: 0,
    skyPreparationMs: 0,
    terrainPreparationMs: 0,
    landscape: landscape.stats,
    daylight: {
      mode: lighting.mode,
      profileKey: lighting.profileKey,
      mix: lighting.mix,
      sunDirection: DAYLIGHT.sunDirection,
      skyDetail: "simple",
      skyBytes: sky.textureBytes,
      environmentPreparations: 0,
      shadowDraws: 1,
    },
    ambientFrames: 0,
    optionalFailures: [],
    labels: [],
    lotLabels: [],
    dpr: 1,
    buffer: [0, 0],
    tier,
    cameraState: "idle",
    target: [...CENTER],
    position: [0, 0, 0],
    distance: 0,
    polar: 0,
    azimuth: 0,
    inspectedId: null,
    frameIntervals: [],
    renderDurations: [],
    contextLosses: 0,
    slowFrameWindows: 0,
    sampledFrameWindows: 0,
    navigation: null,
    terrain: null,
    realism: {
      ready: false,
      preparationMs: 0,
      pbr: null,
      grass: null,
      planting: null,
      woodland: null,
      urban: null,
      shadows: { enabled: false, updates: 0, textureBytes: 0 },
      adaptiveResolution: resolutionBudget.scale,
      softwareRasterizer,
    },
    transforms() {
      if (!diag.enabled || disposed) return [];
      commercialGroup.updateMatrixWorld(true);
      return [commercialGroup, ...commercialGroup.children].map((object, index) => ({
        name: object.name || `commercial-${index}`,
        matrix: object.matrixWorld.toArray(),
      }));
    },
    pickAt(x, y) {
      if (!diag.enabled || disposed) return null;
      const rect = canvas.getBoundingClientRect();
      return pick(rect.left + x, rect.top + y);
    },
    project(id, heightFraction = 1) {
      const entity = ENTITY_BY_ID.get(id);
      if (!entity) return null;
      projection
        .set(
          entity.anchor[0],
          architectureVisualHeight(entity) * heightFraction + 0.2,
          entity.anchor[1],
        )
        .project(camera);
      return { x: ((projection.x + 1) * width) / 2, y: ((1 - projection.y) * height) / 2 };
    },
    resetSamples() {
      diag.phases.labels = diag.phases.lod = diag.phases.progress = 0;
      diag.frameIntervals.length = 0;
      diag.renderDurations.length = 0;
      lastFrame = 0;
    },
    loseContext() {
      context.getExtension("WEBGL_lose_context")?.loseContext();
    },
    setReferencePose(position, target) {
      if (!diag.enabled || !position.every(Number.isFinite) || !target.every(Number.isFinite))
        return;
      cancelTransition();
      applyPose({
        position: new THREE.Vector3(...position),
        target: new THREE.Vector3(target[0], 0, target[1]),
      });
      invalidate();
    },
  };
  window.__indumoveisMap = diag;
  rollback.push(() => {
    diag.active = false;
    diag.activeContexts = diag.contextCount = diag.activeLoops = 0;
    diag.project = () => null;
    diag.loseContext = () => {};
    diag.setReferencePose = () => {};
    diag.resetSamples = () => {};
    diag.transforms = () => [];
    diag.pickAt = () => null;
  });

  function track<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(value: T): T {
    resources.add(value);
    return value;
  }
  function basic(color: string) {
    return track(new THREE.MeshBasicMaterial({ color }));
  }
  const presentationParams = new URLSearchParams(window.location.search);
  const surfaces = createSurfaceMaterials({
    skyRadiance: lighting.skyRadiance,
    maps: !(diag.enabled && presentationParams.get("mapSurfaceMaps") === "off"),
    software: softwareRasterizer && props().quality === "auto",
  });
  surfaces.setQuality(tier);
  diag.textureBytes += surfaces.textureBytes;
  rollback.push(() => surfaces.dispose());
  const softwareMaterials = createSoftwareMaterials({
    enabled: softwareRasterizer && props().quality === "auto",
  });
  rollback.push(() => softwareMaterials.dispose());
  const sunlight = lighting.sun;
  scene.add(sunlight, lighting.hemisphere, lighting.fill);
  const solarShadows = createSolarShadows(sunlight, ENTITIES);
  scene.add(sunlight.target);
  rollback.push(() => solarShadows.dispose());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  solarShadows.setQuality(tier);
  const extendArrival = () =>
    arrivalPreview && props().editionYear === 2027 && !props().walkingContext;
  function makeEnvelope() {
    const options = {
      bounds: MAP_BOUNDS,
      smallestSelectableSpan: SMALLEST_LOT_SPAN,
      maxStructureHeight: COMMERCIAL_HEIGHT,
      width,
      height,
      insets: props().insets,
      protectedPolygons: COMMERCIAL_POLYGONS,
      explorationPolygons: props().walkingContext
        ? WALKING_CONTEXT_POLYGONS
        : [PARK_NAVIGATION_FOOTPRINT],
      fov: NAVIGATION.fovDegrees,
    };
    const normal = createNavigationEnvelope(options);
    if (!extendArrival()) return normal;
    const extended = createNavigationEnvelope({
      ...options,
      explorationPolygons: [...options.explorationPolygons, ...corridor],
    });
    // The park view, selection and current zoom remain independent of the road.
    return {
      ...extended,
      viewCenter: normal.viewCenter,
      viewBounds: normal.viewBounds,
      fitDistance: normal.fitDistance,
    };
  }
  let envelope = makeEnvelope();
  let arrival: ArrivalController | undefined;
  let currentArrival: Arrival | undefined;
  let returnPose: Pose | undefined;
  let arrivalViewport: { width: number; height: number } | undefined;
  let generation = 0,
    requested = false;
  const streetCamera = () => !!currentArrival && !arrival?.orbit();
  // The urban batches normally omit shadows at map scale. Let those very
  // same meshes receive the street light and restore their original settings.
  let shadowDistrict: THREE.Object3D | undefined;
  const streetReceivers = new Map<THREE.Mesh, [boolean, boolean]>();
  function districtLighting(group?: THREE.Object3D) {
    if (group === shadowDistrict) return;
    for (const [mesh, [cast, receive]] of streetReceivers) {
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
    }
    streetReceivers.clear();
    shadowDistrict = group;
    group?.traverse((obj) => {
      if (
        !(obj instanceof THREE.Mesh) ||
        !/^urban-(road|sidewalk|garden|walls|roof|detail|foliage)$/.test(obj.name)
      )
        return;
      streetReceivers.set(obj, [obj.castShadow, obj.receiveShadow]);
      obj.receiveShadow = true;
      obj.castShadow = /^urban-(walls|roof|detail|foliage)$/.test(obj.name);
    });
  }
  function releaseArrival() {
    districtLighting();
    generation++;
    requested = false;
    delete diag.arrival;
    if (arrival) softwareMaterials.release(arrival.root);
    arrival?.dispose();
    arrival = undefined;
  }
  function loadArrival() {
    if (requested || !extendArrival()) return;
    requested = true;
    const token = ++generation;
    const session = currentArrival;
    import("./arrival/controller")
      .then(({ createArrival }) => {
        if (disposed || failed || generation !== token) return;
        arrival = createArrival({
          scene,
          camera,
          target: controls.target,
          uniforms: landscapeUniforms,
          session,
          invalidate,
          reduce: () => reduceMotion.matches,
          park: () => overview,
        });
        if (diag.enabled && session)
          diag.arrival = { inspect: arrival.inspect, stats: arrival.stats };
        invalidate();
      })
      .catch((err) => {
        if (disposed || failed || token !== generation) return;
        console.warn("Falha ao preparar a chegada", err);
        session?.publish({ phase: "failure" });
        diag.optionalFailures.push("arrival");
        invalidate();
      });
  }
  function syncArrival(next?: Arrival) {
    if (next === currentArrival) return;
    cancelPointers();
    const leaving = currentArrival?.state.phase === "leaving";
    releaseArrival();
    currentArrival = next;
    camera.fov = NAVIGATION.fovDegrees;
    if (next) {
      arrivalViewport ??= { width, height };
      returnPose ??= pose();
      setHoveredEntity(null);
      controls.enabled = false;
      loadArrival();
    } else {
      controls.enabled = active;
      // Restore in the commercial viewport. Otherwise ResizeObserver applies
      // the full-screen drive's fit ratio a second time on every return.
      const box = arrivalViewport ?? host.getBoundingClientRect();
      arrivalViewport = undefined;
      if (box.width > 0 && box.height > 0) {
        width = Math.round(box.width);
        height = Math.round(box.height);
        refreshEnvelope();
        resizeBuffer();
      }
      if (returnPose) {
        const destination = leaving
          ? { position: overview.position.clone(), target: overview.target.clone() }
          : returnPose;
        // OrbitControls constrains its first update with the previous polar
        // angle's minimum distance. Recompute it on the saved lot view first.
        camera.position.copy(destination.position);
        controls.target.copy(destination.target);
        navigationLimits();
        applyPose(destination);
      }
      returnPose = undefined;
    }
    invalidate();
  }
  rollback.push(releaseArrival);
  function timed<T>(key: string, work: () => T): T {
    if (!diag.enabled) return work();
    const start = performance.now();
    try {
      return work();
    } finally {
      diag.phases[key] = (diag.phases[key] ?? 0) + performance.now() - start;
    }
  }
  const pavilionGround =
    parkSnapshot?.details.pavilionGround ?? derivePavilionGround(PARK_RENDER_ENTITIES);
  let parkDetailsTopology = parkSnapshot?.details;
  const getParkDetailsTopology = () =>
    (parkDetailsTopology ??= deriveParkDetails(PARK_RENDER_ENTITIES, pavilionGround));
  const terrain = createTerrain(ENTITIES, {
    landscape: landscapeUniforms,
    foundationExclusions: pavilionGround.foundationExclusions,
    extent: envelope.terrainBounds,
    quality: tier,
    deferMaps: true,
    foundationMaterial: track(
      createInitialGrassMaterial("indumoveis-preserved-circulation-initial"),
    ),
    maps: !(diag.enabled && presentationParams.get("mapTerrainMaps") === "off"),
  });
  scene.add(terrain.group);
  const foundationMesh = terrain.group.getObjectByName("preserved-circulation-floor") as
    THREE.Mesh<THREE.BufferGeometry, THREE.Material> | undefined;
  terrain.setAtmosphere(envelope.horizonFade, lighting.horizon);
  rollback.push(() => terrain.dispose());
  diag.textureBytes += terrain.textureBytes;
  diag.terrain = {
    bounds: envelope.terrainBounds,
    textureBytes: terrain.textureBytes,
    pickable: false,
    mapsReady: false,
  };
  diag.navigation = envelope;

  // Each static ground category is one draw call, independent of lot count.
  const lotRanges = new Map<string, [number, number]>();
  const statusRanges = new Map<string, [number, number]>();
  const statusPositions: number[] = [],
    statusColors: number[] = [],
    statusOpacity: number[] = [];
  let lotGeometry: THREE.BufferGeometry | null = null;
  let lotBaseMesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material> | null = null;
  const pavement = timed("pavement", () =>
    createPavement(PARK_RENDER_ENTITIES, surfaces, {
      topology: parkSnapshot?.base,
      openSouthEdgesOf: new Set(["indumoveis:road:benvenuto", "indumoveis:road:imigrantes"]),
      onMaterialReady: () => {
        if (!disposed && !failed) invalidate();
      },
    }),
  );
  commercialGroup.add(pavement.group);
  pavement.resources.forEach(track);
  // With a software GL driver, importing GPU-backed 2D canvases can block
  // several shader links on readback. Keep the sign and label sources on the
  // CPU in this case only. The hardware path retains browser defaults.
  const inkContext: CanvasRenderingContext2DSettings | undefined = softwareRasterizer
    ? { willReadFrequently: true }
    : undefined;
  const arvoredo = timed("arvoredo", () => createArvoredo(inkContext));
  commercialGroup.add(arvoredo.group);
  diag.textureBytes += arvoredo.textureBytes;
  solarShadows.includeCasters(arvoredo.group);
  rollback.push(() => arvoredo.dispose());
  let walkingLayer: ReturnType<typeof createWalkingLayer> | null = null;
  const heightRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 16);
  const groundMeshes = [...pavement.group.children, ...terrain.group.children];
  let groundUrban: ReturnType<typeof createUrbanContext> | null | undefined;
  let streetDecks: THREE.Object3D[] = [];
  function walkingGround(point: Point) {
    if (groundUrban !== urban) {
      groundUrban = urban;
      streetDecks = [];
      urban?.group.traverse((mesh) => {
        if (mesh.name === "urban-road" || mesh.name === "urban-sidewalk") streetDecks.push(mesh);
      });
    }
    heightRay.ray.origin.set(point[0], 8, point[1]);
    const hits = heightRay.intersectObjects([...groundMeshes, ...streetDecks], false);
    return hits[0]?.point.y ?? TERRAIN.elevation;
  }
  rollback.push(() => walkingLayer?.dispose());

  diag.textureBytes += pavement.textureBytes;
  // Picking remains attached to the original surfaces despite network batching.
  for (const entity of ENTITIES.filter((entry) => entry.kind === "road")) {
    const pickMesh = new THREE.Mesh(
      track(polygonGeometry(entity.polygon, -0.02)),
      basic("#ffffff"),
    );
    pickMesh.userData.entityId = entity.id;
    pickMesh.updateMatrixWorld();
    pickables.push(pickMesh);
  }
  for (const kind of ["landscape", "lot", "support"] as const) {
    const positions: number[] = [],
      colors: number[] = [],
      borderPositions: number[] = [];
    for (const entity of ENTITIES.filter(
      (entry) =>
        entry.kind === kind &&
        kind !== "landscape" &&
        !["indumoveis:support:gate-03", "indumoveis:support:mao-na-massa"].includes(entry.id) &&
        !(kind === "support" && getArchitectureDefinition(entry)),
    )) {
      const elevation = kind === "landscape" ? -0.08 : 0.05;
      const geometry = polygonGeometry(entity.polygon, elevation);
      const data = geometry.getAttribute("position").array;
      const start = positions.length / 3;
      positions.push(...data);
      const color = new THREE.Color(
        kind === "lot" ? "#ffffff" : kind === "landscape" ? SURFACE_PALETTE.grass : PALETTE.support,
      );
      for (let i = 0; i < data.length; i += 3) {
        // Broad deterministic shading gives the planted ground a little depth
        // in overview, without a repeating microtexture, extra mesh or moving
        // the commercial polygons. Lots retain their exact status tint path.
        const variation =
          kind === "landscape" ? 0.94 + 0.06 * Math.sin(data[i] * 0.079 + data[i + 2] * 0.047) : 1;
        colors.push(color.r * variation, color.g * variation, color.b * variation);
      }
      if (kind === "lot") lotRanges.set(entity.id, [start, data.length / 3]);
      if (kind === "lot") {
        const bandStart = statusPositions.length / 3;
        const bandColor = new THREE.Color(
          props().statuses[entity.id] ? statusColor(props().statuses[entity.id]) : PALETTE.lotEdge,
        );
        for (const band of lotStatusBands(entity.polygon, 0.18)) {
          const shape = polygonGeometry(band, 0.062);
          const vertices = shape.getAttribute("position").array;
          statusPositions.push(...vertices);
          for (let i = 0; i < vertices.length / 3; i++) {
            statusColors.push(bandColor.r, bandColor.g, bandColor.b);
            statusOpacity.push(props().statuses[entity.id] ? 0.9 : 0);
          }
          shape.dispose();
        }
        statusRanges.set(entity.id, [bandStart, statusPositions.length / 3 - bandStart]);
      }
      if (kind === "support") borderPositions.push(...edges(entity.polygon, elevation + 0.035));
      if (kind === "lot" || kind === "support") {
        const pick = new THREE.Mesh(track(geometry), basic("#ffffff"));
        pick.userData.entityId = entity.id;
        pick.updateMatrixWorld();
        pickables.push(pick);
      } else geometry.dispose();
    }
    if (!positions.length) continue;
    const geometry = track(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    if (kind === "lot")
      geometry.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(
          positions.flatMap((_, i) =>
            i % 3 === 0 ? [positions[i] / 2.8, positions[i + 2] / 2.8] : [],
          ),
          2,
        ),
      );
    geometry.computeVertexNormals();
    const material =
      kind === "lot"
        ? track(createInitialGrassMaterial("indumoveis-lot-grass-initial"))
        : track(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const groundMesh = new THREE.Mesh(geometry, material);
    groundMesh.receiveShadow = true;
    commercialGroup.add(groundMesh);
    if (kind === "lot") {
      lotGeometry = geometry;
      lotBaseMesh = groundMesh;
    }
    if (borderPositions.length) {
      const border = track(new THREE.BufferGeometry());
      border.setAttribute("position", new THREE.Float32BufferAttribute(borderPositions, 3));
      commercialGroup.add(
        new THREE.LineSegments(
          border,
          track(
            new THREE.LineBasicMaterial({ color: kind === "lot" ? PALETTE.lotEdge : "#a59c92" }),
          ),
        ),
      );
    }
  }
  const statusGeometry = track(new THREE.BufferGeometry());
  statusGeometry.setAttribute("position", new THREE.Float32BufferAttribute(statusPositions, 3));
  statusGeometry.setAttribute("color", new THREE.Float32BufferAttribute(statusColors, 3));
  statusGeometry.setAttribute(
    "commercialOpacity",
    new THREE.Float32BufferAttribute(statusOpacity, 1),
  );
  const statusMaterial = track(
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  statusMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `attribute float commercialOpacity; varying float vCommercialOpacity;\n${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvCommercialOpacity = commercialOpacity;",
      );
    shader.fragmentShader = `varying float vCommercialOpacity;\n${shader.fragmentShader}`.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\ndiffuseColor.a *= vCommercialOpacity;",
    );
  };
  statusMaterial.customProgramCacheKey = () => "commercial-status-band-opacity-v1";
  const statusMesh = new THREE.Mesh(statusGeometry, statusMaterial);
  statusMesh.raycast = () => {};
  commercialGroup.add(statusMesh);
  const commercialInk = createCommercialBoundaries(ENTITIES);
  commercialGroup.add(commercialInk.group);
  commercialInk.resources.forEach(track);
  function setHoveredEntity(id: string | null) {
    const entity = id ? ENTITY_BY_ID.get(id) : undefined;
    const elevation =
      entity && getArchitectureDefinition(entity) ? architectureVisualHeight(entity) + 0.35 : 0.155;
    if (commercialInk.hover(entity, elevation)) invalidate();
  }

  // The registered Casa/Sede replaces the schematic support box. One model,
  // one commercial selection owner, with its current visual proxy and bounds.
  const architecture = timed("architecture", () =>
    buildArchitecture(
      ENTITIES.filter((e) => e.id !== "indumoveis:support:mao-na-massa"),
      surfaces,
      inkContext,
    ),
  );
  commercialGroup.add(architecture.group);
  diag.textureBytes += architecture.textureBytes;
  pickables.push(...architecture.pickables);
  const progressRoofAnchors = ENTITIES.filter((entity) => entity.kind === "pavilion").map(
    (entity) => ({
      id: entity.id,
      number: Number(entity.id.split(":").at(-1)),
      position: new THREE.Vector3(
        entity.anchor[0],
        architectureVisualHeight(entity) + 0.45,
        entity.anchor[1],
      ),
    }),
  );
  const progressRay = new THREE.Raycaster();
  const progressPoint = new THREE.Vector3();
  const progressShadowPoint = new THREE.Vector3();
  const progressDirection = new THREE.Vector3();
  const progressHits: THREE.Intersection[] = [];
  const progressCameraMatrix = new THREE.Matrix4();
  const progressProjectionMatrix = new THREE.Matrix4();
  let progressCallback: MapRendererProps["onPavilionProjection"];
  let progressInspectedId: string | null = null;
  let progressWidth = 0,
    progressHeight = 0;

  function projectPavilionProgress() {
    const { onPavilionProjection, inspectedId } = props();
    if (!onPavilionProjection) {
      progressCallback = undefined;
      return;
    }
    if (
      progressCallback === onPavilionProjection &&
      progressWidth === width &&
      progressHeight === height &&
      progressInspectedId === inspectedId &&
      progressCameraMatrix.equals(camera.matrixWorld) &&
      progressProjectionMatrix.equals(camera.projectionMatrix)
    )
      return;
    progressCallback = onPavilionProjection;
    progressWidth = width;
    progressHeight = height;
    progressInspectedId = inspectedId;
    progressCameraMatrix.copy(camera.matrixWorld);
    progressProjectionMatrix.copy(camera.projectionMatrix);
    const projections: PavilionProjection[] = [];
    const maxDistance = width <= 580 ? 180 : 245;
    for (const roof of progressRoofAnchors) {
      if (roof.id === inspectedId) continue;
      const distance = camera.position.distanceTo(roof.position);
      if (distance > maxDistance) continue;
      const ndc = progressPoint.copy(roof.position).project(camera);
      if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || Math.abs(ndc.z) > 1) continue;

      // The map's wall/roof proxies provide depth without a GPU readback. A
      // closer building, including the near edge of the same roof, can hide it.
      progressRay.set(
        camera.position,
        progressDirection.subVectors(roof.position, camera.position).normalize(),
      );
      progressRay.far = distance - 0.15;
      progressHits.length = 0;
      progressRay.intersectObjects(architecture.pickables, false, progressHits);
      if (progressHits.some((hit) => hit.object.userData.entityId !== inspectedId)) continue;
      const shadow = progressShadowPoint
        .copy(roof.position)
        .addScaledVector(sunlight.position, -0.015)
        .setY(roof.position.y)
        .project(camera);
      const lightAngle = Math.atan2((ndc.y - shadow.y) * height, (shadow.x - ndc.x) * width);
      projections.push({
        pavilionNumber: roof.number,
        x: ((ndc.x + 1) * width) / 2,
        y: ((1 - ndc.y) * height) / 2,
        distance,
        scale: pavilionMarkerScale(distance, width),
        lightAngle: THREE.MathUtils.radToDeg(lightAngle),
      });
    }
    onPavilionProjection(projections, { width, height });
  }

  const sedeEntity = ENTITY_BY_ID.get("indumoveis:support:mao-na-massa")!;
  const sedePick = new THREE.Mesh(
    track(polygonGeometry(sedeEntity.polygon, 3.2)),
    basic("#ffffff"),
  );
  sedePick.userData.entityId = sedeEntity.id;
  sedePick.updateMatrixWorld();
  pickables.push(sedePick);
  const gateEntity = ENTITY_BY_ID.get("indumoveis:support:gate-03")!;
  const gatePick = new THREE.Mesh(
    track(polygonGeometry(gateEntity.polygon, 0.04)),
    basic("#ffffff"),
  );
  gatePick.userData.entityId = gateEntity.id;
  gatePick.updateMatrixWorld();
  pickables.push(gatePick);
  rollback.push(() => architecture.dispose());
  const sunShadows = createSunShadows(ENTITIES);
  commercialGroup.add(sunShadows.mesh);
  sunShadows.mesh.visible = !solarShadows.enabled;
  rollback.push(() => sunShadows.dispose());
  diag.textureBytes += sky.textureBytes;

  const selectionFillGeometry = track(new THREE.BufferGeometry());
  const selectionFillPositions = new Float32Array(
    Math.max(...ENTITIES.map((entity) => entity.polygon.length - 2)) * 9,
  );
  selectionFillGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(selectionFillPositions, 3),
  );
  selectionFillGeometry.setDrawRange(0, 0);
  const selectionFill = new THREE.Mesh(
    selectionFillGeometry,
    track(
      new THREE.MeshBasicMaterial({
        color: LOT_GRAPHICS.selected,
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
        toneMapped: false,
      }),
    ),
  );
  selectionFill.renderOrder = 4;
  selectionFill.frustumCulled = false;
  commercialGroup.add(selectionFill);

  // The transient selection is a single non-pickable overlay over the original lots.
  const lotPositions = lotGeometry?.getAttribute("position") as THREE.BufferAttribute | undefined;
  const soldSurface = lotPositions && createSoldSurface(lotPositions, lotRanges);
  if (soldSurface) {
    track(soldSurface.geometry);
    track(soldSurface.material);
    commercialGroup.add(soldSurface.mesh);
  }
  let surfaceStatuses: MapRendererProps["statuses"] | undefined;
  const saleSelectionGeometry = track(new THREE.BufferGeometry());
  const saleSelectionPositions = new Float32Array((lotPositions?.count ?? 0) * 3);
  const saleSelectionAttribute = new THREE.BufferAttribute(saleSelectionPositions, 3);
  saleSelectionAttribute.setUsage(THREE.DynamicDrawUsage);
  saleSelectionGeometry.setAttribute("position", saleSelectionAttribute);
  saleSelectionGeometry.setDrawRange(0, 0);
  const saleSelectionFill = new THREE.Mesh(
    saleSelectionGeometry,
    track(
      new THREE.MeshBasicMaterial({
        color: SALES_MAP_COLORS.selected,
        opacity: 0.7,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    ),
  );
  saleSelectionFill.raycast = () => {};
  saleSelectionFill.frustumCulled = false;
  saleSelectionFill.renderOrder = 2;
  saleSelectionFill.visible = false;
  commercialGroup.add(saleSelectionFill);

  // One small canvas atlas and one mesh, with CPU collision/priority only when a
  // draw is already needed. No per-label DOM nodes or individual text textures.
  const atlasCanvas = document.createElement("canvas");
  atlasCanvas.width = atlasCanvas.height = 1024;
  const atlas = atlasCanvas.getContext("2d", inkContext);
  if (!atlas) throw new Error("label-atlas-unavailable");
  const labelPositions: number[] = [],
    labelUVs: number[] = [];
  const labelEntities = [...ENTITIES].filter(
    (entity) => entity.kind !== "landscape" && entity.id !== "indumoveis:support:mao-na-massa",
  );
  labelEntities.sort(
    (a, b) =>
      (a.kind === "lot" ? 0 : a.kind === "pavilion" ? 1 : a.kind === "support" ? 2 : 3) -
      (b.kind === "lot" ? 0 : b.kind === "pavilion" ? 1 : b.kind === "support" ? 2 : 3),
  );
  const cellWidth = 256,
    cellHeight = 40;
  labelEntities.forEach((entity, index) => {
    const text =
      entity.kind === "lot"
        ? (entity.numbers ?? []).map((n) => String(n).padStart(2, "0")).join(" / ") || entity.label
        : (PAVILION_LABELS[entity.id] ?? entity.label);
    const row = Math.floor(index / 4),
      col = index % 4;
    if ((row + 1) * cellHeight > 1000) return;
    const lot = entity.kind === "lot";
    const multiline = lot && (entity.numbers?.length ?? 0) > 2;
    const textLines = multiline
      ? [entity.numbers!.slice(0, 2), entity.numbers!.slice(2)].map((line) =>
          line.map((n) => String(n).padStart(2, "0")).join(" / "),
        )
      : [text];
    atlas.font = `700 ${multiline ? 17 : lot ? 22 : 19}px system-ui, sans-serif`;
    const metrics = atlas.measureText(textLines[0]);
    const street = entity.kind === "road";
    const groundReference = isGroundReference(entity);
    const glyphHeight = Math.ceil(
      metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent,
    );
    const measured = Math.min(
      240,
      Math.max(...textLines.map((line) => atlas.measureText(line).width)) + 4,
    );
    const glyphBand = multiline ? 34 : glyphHeight + 4;
    // Ground numbers are ink over the living grass. The atlas contains only
    // glyphs and a narrow tonal halo, with no plate/background for any entity.
    atlas.fillStyle = lot
      ? "#382530"
      : street && !isWalkway(entity)
        ? PALETTE.roadText
        : PALETTE.text;
    atlas.textAlign = "center";
    atlas.textBaseline = "middle";
    atlas.strokeStyle = lot
      ? "rgba(250,245,223,0.94)"
      : street && !isWalkway(entity)
        ? PALETTE.roadHalo
        : "rgba(245,243,236,0.88)";
    atlas.lineWidth = lot ? 1.5 : 1.3;
    atlas.lineJoin = "round";
    textLines.forEach((line, lineIndex) => {
      const lineY = row * cellHeight + (multiline ? 11 + lineIndex * 17 : 21);
      atlas.strokeText(line, col * cellWidth + cellWidth / 2, lineY, 230);
      atlas.fillText(line, col * cellWidth + cellWidth / 2, lineY, 230);
    });
    const size = groundReference
      ? (STREET_LABEL.baseTextHeight * cellHeight) / glyphBand
      : entity.kind === "lot"
        ? 1.8
        : entity.kind === "pavilion"
          ? 7
          : 4.8;
    const entityBounds = boundsOf(entity).box;
    const vertical = entity.kind === "road" && entityBounds.depth > entityBounds.width * 2.5;
    const labelWidth = (size * cellWidth) / cellHeight;
    const y = getArchitectureDefinition(entity) ? architectureVisualHeight(entity) + 0.6 : 0.23;
    const anchor = lot
      ? interiorLotAnchor(entity.polygon, entity.anchor)
      : (STREET_CORRIDORS.get(entity.id)?.anchor ?? entity.anchor);
    const axis: Point = lot ? lotLabelAxis(entity.polygon) : [1, 0];
    const extent = lot ? lotLabelExtent(entity.polygon, anchor, axis) : { along: 0, across: 0 };
    const [x, z] = anchor;
    const vertex = labelPositions.length / 3;
    labelPositions.push(
      x - labelWidth / 2,
      y,
      z - size / 2,
      x + labelWidth / 2,
      y,
      z - size / 2,
      x + labelWidth / 2,
      y,
      z + size / 2,
      x - labelWidth / 2,
      y,
      z + size / 2,
    );
    const u0 = col / 4,
      u1 = (col + 1) / 4,
      v0 = 1 - ((row + 1) * cellHeight) / 1024,
      v1 = 1 - (row * cellHeight) / 1024;
    labelUVs.push(u0, v1, u1, v1, u1, v0, u0, v0);
    labels.push({
      entity,
      anchor,
      multiline,
      glyphHeight,
      text,
      size,
      width: labelWidth,
      height: size,
      vertex,
      vertical,
      textWidth: measured / cellWidth,
      textHeight: glyphBand / cellHeight,
      visible: false,
      scale: 1,
      textHeightPx: 0,
      drawn: false,
      rect: { x: 0, y: 0, w: 0, h: 0 },
      axis,
      extent,
      facing: 1,
      legible: true,
      priority:
        entity.kind === "lot"
          ? 1
          : entity.kind === "pavilion"
            ? 2
            : entity.kind === "support"
              ? 3
              : 4,
    });
  });
  // Reuse the label atlas for all sold seals. The last strip is reserved above.
  const sealStart = 1002;
  atlas.fillStyle = SALES_MAP_COLORS.sold;
  atlas.strokeStyle = SALES_MAP_COLORS.check;
  atlas.lineWidth = 1.2;
  atlas.beginPath();
  atlas.arc(10, sealStart + 10, 8.2, 0, Math.PI * 2);
  atlas.fill();
  atlas.stroke();
  atlas.lineWidth = 2;
  atlas.lineCap = "round";
  atlas.beginPath();
  atlas.moveTo(6, sealStart + 10);
  atlas.lineTo(9, sealStart + 13);
  atlas.lineTo(14, sealStart + 7);
  atlas.stroke();
  const labelTexture = track(new THREE.CanvasTexture(atlasCanvas));
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  // Atlas padding separates cells by several glyph pixels. Trilinear mipmaps
  // suppress distant sparkle; billboards avoid ground-label foreshortening.
  labelTexture.minFilter = THREE.LinearMipmapLinearFilter;
  labelTexture.magFilter = THREE.LinearFilter;
  labelTexture.generateMipmaps = true;
  labelTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const labelsGeometry = track(new THREE.BufferGeometry());
  labelsGeometry.setAttribute("position", new THREE.Float32BufferAttribute(labelPositions, 3));
  labelsGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(labelUVs, 2));
  const labelIndices = new Uint16Array(labels.length * 6);
  labelsGeometry.setIndex(new THREE.BufferAttribute(labelIndices, 1));
  const labelsMesh = new THREE.Mesh(
    labelsGeometry,
    track(
      new THREE.MeshBasicMaterial({
        map: labelTexture,
        transparent: true,
        alphaTest: 0.05,
        depthWrite: false,
        toneMapped: false,
      }),
    ),
  );
  labelsMesh.renderOrder = 3;
  labelsMesh.frustumCulled = false;
  commercialGroup.add(labelsMesh);
  const soldGeometry = track(new THREE.BufferGeometry());
  const soldPositions = new THREE.BufferAttribute(new Float32Array(lotRanges.size * 18), 3);
  soldPositions.setUsage(THREE.DynamicDrawUsage);
  soldGeometry.setAttribute("position", soldPositions);
  const sealBottom = 1 - (sealStart + 20) / 1024;
  const sealTop = 1 - sealStart / 1024;
  const sealRight = 20 / 1024;
  const soldUVs = new Float32Array(lotRanges.size * 12);
  for (let i = 0; i < lotRanges.size; i++) {
    soldUVs.set(
      [
        0,
        sealBottom,
        sealRight,
        sealBottom,
        sealRight,
        sealTop,
        0,
        sealBottom,
        sealRight,
        sealTop,
        0,
        sealTop,
      ],
      i * 12,
    );
  }
  soldGeometry.setAttribute("uv", new THREE.BufferAttribute(soldUVs, 2));
  soldGeometry.setDrawRange(0, 0);
  const soldSeals = new THREE.Mesh(soldGeometry, labelsMesh.material);
  soldSeals.raycast = () => {};
  soldSeals.frustumCulled = false;
  soldSeals.renderOrder = 4;
  soldSeals.visible = false;
  commercialGroup.add(soldSeals);
  const collisionRects: { x: number; y: number; w: number; h: number }[] = [];
  const bandX = [0, 0, 0, 0],
    bandY = [0, 0, 0, 0];
  const sortedLabels = [...labels];
  let labelSelection: string | null | undefined;
  const labelWorld = new THREE.Matrix4(),
    labelProjection = new THREE.Matrix4();
  let labelsDirty = true;
  const dimensionPoint = new THREE.Vector3();
  const dimensionScreen = (point: Point): Point => {
    dimensionPoint.set(point[0], 0.2, point[1]).project(camera);
    return dimensionPoint.z > 1 || dimensionPoint.z < -1
      ? [Number.NaN, Number.NaN]
      : [((dimensionPoint.x + 1) * width) / 2, ((1 - dimensionPoint.y) * height) / 2];
  };
  function updateLabels() {
    const state = props();
    const centers = annotations.current?.draw({
      project: dimensionScreen,
      viewport: annotationViewport(width, height, state.insets),
      selectedId: state.selectedId,
    });
    collisionRects.length = 0;
    if (labelSelection !== state.selectedId) {
      labelSelection = state.selectedId;
      sortedLabels.sort(
        (a, b) =>
          (a.entity.id === labelSelection ? 0 : a.priority) -
          (b.entity.id === labelSelection ? 0 : b.priority),
      );
    }
    let count = 0;
    let soldCount = 0;
    for (const label of sortedLabels) {
      label.drawn = false;
      const { entity, vertex } = label;
      const building = !!getArchitectureDefinition(entity);
      const lot = entity.kind === "lot";
      if (lot && (state.showNumbers === false || centers?.has(entity.id))) continue;
      if (!lot && entity.kind !== "road" && entity.id !== state.selectedId) continue;
      const billboard = building;
      let y = building ? architectureVisualHeight(entity) + 0.6 : 0.23;
      const positions = labelsGeometry.getAttribute("position") as THREE.BufferAttribute;
      projection.set(label.anchor[0], y, label.anchor[1]).project(camera);
      if (
        projection.z > 1 ||
        projection.z < -1 ||
        Math.abs(projection.x) > 1.15 ||
        Math.abs(projection.y) > 1.15
      )
        continue;
      const px = ((projection.x + 1) * width) / 2,
        py = ((1 - projection.y) * height) / 2;
      const distance = camera.position.distanceTo(scratch.set(label.anchor[0], y, label.anchor[1]));
      const selected = entity.id === state.selectedId;
      const worldUnitsPerPixel =
        (2 * Math.max(distance, 1) * Math.tan((camera.fov * Math.PI) / 360)) / height;
      const m = camera.matrixWorld.elements;
      // A ground number keeps the baseline of its own lot, like a printed
      // plan: it never turns with camera azimuth. Only its reading side
      // reverses, with hysteresis, once the viewer is on the far side.
      if (lot) label.facing = lotLabelFacing(label.axis, [m[0], m[2]], label.facing);
      const lotRx = label.axis[0] * label.facing,
        lotRz = label.axis[1] * label.facing,
        lotUx = lotRz,
        lotUz = -lotRx;
      // Glyph height as read on screen: perpendicular to the drawn baseline.
      const lotProjection = lot
        ? lotLabelProjection([lotRx, lotRz], [m[0], m[2]], [m[4], m[6]])
        : null;
      const projectedAxis = lotProjection
        ? Math.max(0.08, lotProjection.height)
        : billboard
          ? 1
          : label.vertical
            ? Math.hypot(m[0], m[4])
            : Math.hypot(m[2], m[6]);
      const minText =
        entity.kind === "lot" ? (selected ? 12 : 9) : entity.kind === "pavilion" ? 12 : 10;
      let labelHeight = isGroundReference(entity)
        ? label.size
        : readableLabelSize(
            label.size,
            worldUnitsPerPixel,
            projectedAxis,
            (entity.kind === "lot" ? 22 : 19) / cellHeight,
            minText,
          );
      if (lot) {
        const badgeAspect = ((cellWidth / cellHeight) * label.textWidth) / label.textHeight;
        labelHeight =
          lotNumberFit(
            label.extent,
            (worldUnitsPerPixel * (label.multiline ? 1.9 : 1)) / projectedAxis,
            badgeAspect,
            selected,
          ) / label.textHeight;
      }
      let labelWidth = (labelHeight * cellWidth) / cellHeight;
      const projectedHeight = (labelHeight / worldUnitsPerPixel) * projectedAxis;
      if (lot) {
        label.textHeightPx = (projectedHeight * label.glyphHeight) / cellHeight;
        // Legible height and a baseline that is not seen end-on. Both
        // thresholds are hysteretic, so a number never flickers at a limit.
        label.visible =
          label.textHeightPx >= (label.visible ? 6.8 : 7.5) &&
          lotProjection!.baseline >= LOT_GRAPHICS.numberMinBaseline * (label.visible ? 0.9 : 1);
        if (!label.visible) continue;
        y = 0.16;
      }
      const [anchorX, anchorY] = label.anchor;
      // Numbers remain grounded; only selected architectural names use the
      // shared camera-facing text above the ridge, with no rectangular plate.
      const rx = lot ? lotRx : billboard ? m[0] : label.vertical ? 0 : 1;
      const ry = billboard ? m[1] : 0;
      const rz = lot ? lotRz : billboard ? m[2] : label.vertical ? 1 : 0;
      const ux = lot ? lotUx : billboard ? m[4] : label.vertical ? 1 : 0;
      const uy = billboard ? m[5] : 0;
      const uz = lot ? lotUz : billboard ? m[6] : label.vertical ? 0 : -1;
      const sign = lot || billboard || rx * m[0] + rz * m[2] >= 0 ? 1 : -1;
      const projectText = (w: number, h: number) => {
        const corners: { x: number; y: number }[] = [];
        for (let corner = 0; corner < 4; corner++) {
          const ox = ((corner === 0 || corner === 3 ? -1 : 1) * w * label.textWidth) / 2;
          const oz = ((corner < 2 ? 1 : -1) * h * label.textHeight) / 2;
          projection
            .set(
              anchorX + (rx * ox + ux * oz) * sign,
              y + (ry * ox + uy * oz) * sign,
              anchorY + (rz * ox + uz * oz) * sign,
            )
            .project(camera);
          corners.push({
            x: ((projection.x + 1) * width) / 2,
            y: ((1 - projection.y) * height) / 2,
          });
        }
        return corners;
      };
      if (isGroundReference(entity)) {
        const wasVisible = label.visible;
        const natural = projectedTextMetrics(projectText(labelWidth, labelHeight));
        const corridor =
          STREET_CORRIDORS.get(entity.id) ?? GROUND_REFERENCE_CORRIDORS.get(entity.id)!;
        const presentation = streetLabelPresentation({
          naturalTextHeightPx: natural.height,
          naturalTextWidthPx: natural.width,
          worldTextWidth: labelWidth * label.textWidth,
          worldTextHeight: labelHeight * label.textHeight,
          corridorLength: corridor.length,
          corridorWidth: corridor.width,
          wasVisible,
          selected,
        });
        label.scale = presentation.scale;
        labelHeight *= presentation.scale;
        labelWidth *= presentation.scale;
        // Perspective division is not uniform across a ground rectangle. Reproject
        // the actual shrunken glyph band, then conservatively enforce the cap.
        for (let pass = 0; pass < 3; pass++) {
          const actual = projectedTextMetrics(projectText(labelWidth, labelHeight));
          label.textHeightPx = actual.height;
          if (actual.height <= STREET_LABEL.maxTextPixels) break;
          const correction = (STREET_LABEL.maxTextPixels / actual.height) * 0.998;
          labelHeight *= correction;
          labelWidth *= correction;
          label.scale *= correction;
        }
        // Depth changes across a long, ground-anchored word. The final glyph
        // can be much smaller than the initial linear estimate after capping.
        // Hysteresis must use that final projected size, never the old estimate.
        label.textHeightPx = projectedTextMetrics(projectText(labelWidth, labelHeight)).height;
        label.visible = streetLabelVisible(label.textHeightPx, wasVisible);
        if (!label.visible) continue;
      }
      for (let corner = 0; corner < 4; corner++) {
        const ox = (((corner === 0 || corner === 3 ? -1 : 1) * labelWidth) / 2) * sign;
        const oz = (((corner < 2 ? 1 : -1) * labelHeight) / 2) * sign;
        positions.setXYZ(
          vertex + corner,
          anchorX + rx * ox + ux * oz,
          y + ry * ox + uy * oz,
          anchorY + rz * ox + uz * oz,
        );
      }
      const rect = label.rect;
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      // Project the actual glyph/halo band, not the mostly transparent cell.
      for (let corner = 0; corner < 4; corner++) {
        const ox = ((corner === 0 || corner === 3 ? -1 : 1) * labelWidth * label.textWidth) / 2;
        const oz = ((corner < 2 ? 1 : -1) * labelHeight * label.textHeight) / 2;
        projection
          .set(
            anchorX + (rx * ox + ux * oz) * sign,
            y + (ry * ox + uy * oz) * sign,
            anchorY + (rz * ox + uz * oz) * sign,
          )
          .project(camera);
        const sx = ((projection.x + 1) * width) / 2,
          sy = ((1 - projection.y) * height) / 2;
        bandX[corner] = sx;
        bandY[corner] = sy;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      rect.x = (minX + maxX) / 2;
      rect.y = (minY + maxY) / 2;
      rect.w = maxX - minX;
      rect.h = maxY - minY;
      if (lot) {
        // True perspective measure of the drawn band, perpendicular to its
        // baseline: quad area over baseline length. A fixed-baseline number
        // is not screen-aligned, so its bounding box would overstate it.
        let area = 0;
        for (let corner = 0; corner < 4; corner++) {
          const next = (corner + 1) % 4;
          area += bandX[corner] * bandY[next] - bandX[next] * bandY[corner];
        }
        const baseline =
          (Math.hypot(bandX[1] - bandX[0], bandY[1] - bandY[0]) +
            Math.hypot(bandX[2] - bandX[3], bandY[2] - bandY[3])) /
          2;
        label.textHeightPx =
          baseline > 1e-6
            ? (Math.abs(area) / 2 / baseline) *
              (label.glyphHeight / (label.textHeight * cellHeight))
            : 0;
        // Perspective can squash a number far more than the estimate at its
        // anchor predicts (grazing views). An illegible sliver is not drawn.
        label.legible = label.textHeightPx >= (label.legible ? 6.2 : 7);
        if (!label.legible) {
          label.visible = false;
          continue;
        }
      }
      let collides = false;
      if (!selected)
        for (const other of collisionRects) {
          if (
            Math.abs(other.x - rect.x) < (other.w + rect.w) / 2 + 3 &&
            Math.abs(other.y - rect.y) < (other.h + rect.h) / 2 + 3
          ) {
            collides = true;
            break;
          }
        }
      if (collides) continue;
      collisionRects.push(rect);
      label.drawn = true;
      labelIndices[count++] = vertex;
      labelIndices[count++] = vertex + 2;
      labelIndices[count++] = vertex + 1;
      labelIndices[count++] = vertex;
      labelIndices[count++] = vertex + 3;
      labelIndices[count++] = vertex + 2;
      if (lot && state.statuses[entity.id] === "vendido") {
        const sealSize = 11;
        const sealX = rect.x + rect.w / 2 + sealSize / 2 + 2;
        const sealRect = { x: sealX, y: rect.y, w: sealSize, h: sealSize };
        const sealCollides = collisionRects.some(
          (other) =>
            other !== rect &&
            Math.abs(other.x - sealX) < (other.w + sealSize) / 2 + 1 &&
            Math.abs(other.y - rect.y) < (other.h + sealSize) / 2 + 1,
        );
        if (
          !sealCollides &&
          sealX + sealSize / 2 < width - state.insets.right &&
          rect.y + sealSize / 2 < height - state.insets.bottom
        ) {
          const dx = (sealX - px) * worldUnitsPerPixel;
          const dy = (py - rect.y) * worldUnitsPerPixel;
          const half = (sealSize * worldUnitsPerPixel) / 2;
          const centerX = anchorX + m[0] * dx + m[4] * dy;
          const centerY = y + m[1] * dx + m[5] * dy + 0.12;
          const centerZ = anchorY + m[2] * dx + m[6] * dy;
          for (const corner of [0, 1, 2, 0, 2, 3]) {
            const sx = (corner === 0 || corner === 3 ? -1 : 1) * half;
            const sy = (corner < 2 ? -1 : 1) * half;
            soldPositions.setXYZ(
              soldCount++,
              centerX + m[0] * sx + m[4] * sy,
              centerY + m[1] * sx + m[5] * sy,
              centerZ + m[2] * sx + m[6] * sy,
            );
          }
          collisionRects.push(sealRect);
        }
      }
    }
    soldSeals.visible = soldCount > 0;
    soldGeometry.setDrawRange(0, soldCount);
    if (soldCount) soldPositions.needsUpdate = true;
    labelsGeometry.setDrawRange(0, count);
    labelsGeometry.index!.needsUpdate = true;
    labelsGeometry.getAttribute("position").needsUpdate = true;
    if (diag.enabled)
      diag.labels = labels
        .filter((label) => isGroundReference(label.entity))
        .map((label) => ({
          id: label.entity.id,
          scale: label.scale,
          visible: label.drawn,
          textHeightPx: label.textHeightPx,
        }));
    if (diag.enabled)
      diag.lotLabels = labels
        .filter((label) => label.entity.kind === "lot")
        .map((label) => ({
          id: label.entity.id,
          visible: label.drawn,
          textHeightPx: label.textHeightPx,
          rect: { ...label.rect },
          anchor: label.anchor,
          axis: label.axis,
          facing: label.facing,
        }));
  }

  // Yield between batches. A long orbit does not starve the city. Suspension
  // waits for a visibility change and disposal releases any paused generator.
  const resumeWork = new Set<() => void>();
  function wakeWork() {
    for (const resume of resumeWork) resume();
    resumeWork.clear();
  }
  async function pauseWork() {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    while (suspended() && !disposed && !failed)
      await new Promise<void>((resolve) => resumeWork.add(resolve));
    if (disposed || failed) throw new Error("map-cancelled");
  }
  async function addTrees() {
    optionalTask = 0;
    if (disposed || failed) return;
    if (suspended()) return;

    try {
      vegetation = timed("trees", () =>
        createVegetation({
          quality: tier,
          additionalPlanting: true,
          replaceArvoredo: true,
          photoPavilionTree: true,
          parkLotTrees:
            parkSnapshot?.lotTrees ??
            selectParkLotTrees(
              pavement.topology,
              pavilionGround,
              getParkDetailsTopology().concrete,
            ),
        }),
      );
      rollback.push(() => vegetation?.dispose());
      try {
        photoPavilionSetting = createPhotoPavilionSetting(surfaces);
        vegetation.group.add(photoPavilionSetting.group);
        rollback.push(() => photoPavilionSetting?.dispose());
      } catch {
        diag.optionalFailures.push("p1-planter-preparation");
      }
      vegetation.group.visible = false;
      commercialGroup.add(vegetation.group);
      diag.realism.planting = vegetation.metadata;
      diag.textureBytes += vegetation.textureBytes;
      softwareMaterials.sync(vegetation.group);
      await renderer.compileAsync(vegetation.group, camera, scene);
      if (disposed || failed) return;
      vegetation.group.visible = true;
      solarShadows.includeCasters(vegetation.group);
    } catch {
      ambientDisabled = true;
      diag.optionalFailures.push("vegetation-preparation");
    }
    invalidate();
  }

  async function prepareContext() {
    contextTask = 0;
    if (disposed || failed || contextAttempted || suspended()) return;
    if (diag.environmentReadyAt === undefined) return;
    contextAttempted = true;
    const begin = performance.now();
    const complete = () => {
      contextPrepared = true;
      diag.realism.preparationMs = performance.now() - begin;
      diag.realism.ready = diag.realism.pbr !== null && diag.environmentReadyAt !== undefined;
      invalidate();
    };
    try {
      // Cosmetic road/pavement details stay off the first-draw path, but do
      // not depend on the separately downloaded residential factory.
      try {
        if (!parkDetails && !parkDetailsFailed) {
          parkDetails = createParkDetails(
            PARK_RENDER_ENTITIES,
            surfaces,
            pavilionGround,
            getParkDetailsTopology(),
          );
          parkDetails.group.visible = false;
          commercialGroup.add(parkDetails.group);
          rollback.push(() => parkDetails?.dispose());
        }
        if (parkDetails && !parkDetailsPrepared) {
          softwareMaterials.sync(parkDetails.group);
          await renderer.compileAsync(parkDetails.group, camera, scene);
          if (disposed || failed) return;
          parkDetailsPrepared = true;
        }
        if (suspended()) await pauseWork();
        if (parkDetails) parkDetails.group.visible = true;
        invalidate();
      } catch {
        if (disposed || failed) return;
        if (parkDetails) {
          softwareMaterials.release(parkDetails.group);
          commercialGroup.remove(parkDetails.group);
          parkDetails.dispose();
        }
        parkDetails = null;
        parkDetailsFailed = true;
        diag.optionalFailures.push("park-details-preparation");
      }
      // The permanent park is independent from the urban chunk: a failure in
      // either optional layer must leave the commercial core usable.
      try {
        if (!permanentPark) {
          const { createPermanentPark } = await import("./permanentPark");
          if (disposed || failed) return;
          permanentPark = createPermanentPark(surfaces, pavement.topology, (bytes) => {
            diag.textureBytes += bytes;
            if (!disposed && !failed) invalidate();
          });
          permanentPark.setEdition(props().editionYear);
          permanentPark.group.visible = false;
          scene.add(permanentPark.group);
          rollback.push(() => permanentPark?.dispose());
        }
        if (!permanentParkPrepared) {
          softwareMaterials.sync(permanentPark.group);
          await renderer.compileAsync(permanentPark.group, camera, scene);
          if (disposed || failed) return;
          permanentParkPrepared = true;
        }
        if (suspended()) await pauseWork();
        if (!permanentPark.group.visible) pickables.push(permanentPark.gatePick);
        permanentPark.group.visible = true;
        solarShadows.includeCasters(permanentPark.group);
        try {
          if (!contextShadows) {
            const { createParkContextShadows } = await import("./parkContextShadows");
            if (disposed || failed) return;
            contextShadows = createParkContextShadows();
            diag.realism.contextShadows = contextShadows.metadata;
            contextShadows.group.visible = false;
            scene.add(contextShadows.group);
            rollback.push(() => contextShadows?.dispose());
            await renderer.compileAsync(contextShadows.group, camera, scene);
            if (disposed || failed) return;
            contextShadows.setQuality(tier);
            contextShadows.group.visible = true;
          }
        } catch {
          diag.optionalFailures.push("park-shadow-preparation");
        }
        invalidate();
      } catch {
        if (disposed || failed) return;
        if (permanentPark) {
          const index = pickables.indexOf(permanentPark.gatePick);
          if (index >= 0) pickables.splice(index, 1);
          softwareMaterials.release(permanentPark.group);
        }
        permanentPark?.dispose();
        if (permanentPark) scene.remove(permanentPark.group);
        permanentPark = null;
        diag.optionalFailures.push("permanent-park-preparation");
      }
      // Layout required for navigation is lightweight and already available.
      // Parse the optional architecture/landscape/contact factory only after
      // the core 3D and the shared material/environment preparation are ready.
      const { prepareUrbanContext } = await import("./urbanContext");
      if (disposed || failed) return;

      if (suspended()) await pauseWork();
      lotGrass = createLotGrass(ENTITIES, { quality: tier });
      lotGrass.group.visible = false;
      commercialGroup.add(lotGrass.group);
      diag.realism.grass = lotGrass.metadata;
      rollback.push(() => lotGrass?.dispose());
      const urbanStart = performance.now();
      const district = await prepareUrbanContext(
        {
          pavement: parkSnapshot?.urban,
          quality: tier,
          sharedSurfaces: surfaces,
          parkPavement: pavement.topology,
        },
        pauseWork,
      );
      if (disposed || failed) {
        district.dispose();
        return;
      }
      urban = district;
      rollback.push(() => district.dispose());
      diag.phases.urbanWall = performance.now() - urbanStart;
      await pauseWork();
      contextVegetation = timed("woodland", () =>
        createVegetation({
          quality: tier,
          contextPlanting: [
            ...CONTEXT_WOODLAND,
            ...(parkSnapshot?.woodland ?? getRegisteredParkWoodland()),
          ],
          contextGroundHeight: terrain.elevationAt,
        }),
      );
      contextVegetation.group.visible = false;
      scene.add(contextVegetation.group);
      diag.realism.woodland = contextVegetation.metadata;
      diag.textureBytes += contextVegetation.textureBytes;
      rollback.push(() => contextVegetation?.dispose());
      urban.group.visible = false;
      scene.add(urban.group);
      urban.group.updateMatrixWorld(true);
      walkingLayer?.refreshGround();
      diag.realism.urban = urban.metadata;

      softwareMaterials.sync(lotGrass.group);
      softwareMaterials.sync(urban.group);
      softwareMaterials.sync(contextVegetation.group);
      await Promise.all(
        [lotGrass.group, urban.group, contextVegetation.group].map((group) =>
          renderer.compileAsync(group, camera, scene),
        ),
      );
      if (disposed || failed) return;
      const progressiveFloors = [
        {
          mesh: lotBaseMesh,
          material: surfaces.materials.grass,
          failure: "lot-surface-preparation",
          prepared: false,
          attempted: false,
        },
        {
          mesh: foundationMesh,
          material: surfaces.materials.grass,
          failure: "circulation-surface-preparation",
          prepared: false,
          attempted: false,
        },
      ];
      const publish = async () => {
        contextTask = 0;
        if (disposed || failed) return;
        if (suspended()) await pauseWork();
        for (const floor of progressiveFloors) {
          if (!floor.mesh || floor.attempted) continue;
          floor.attempted = true;
          try {
            // A shallow scratch mesh borrows the exact geometry/flags. Prepare
            // its final atlas/environment variant only after an idle check,
            // without changing the live floor or adding a duplicate surface.
            const scratchFloor = floor.mesh.clone(false);
            scratchFloor.material = floor.material;
            softwareMaterials.sync(scratchFloor);
            await renderer.compileAsync(scratchFloor, camera, scene);
            if (disposed || failed) return;
            floor.prepared = true;
          } catch {
            if (disposed || failed) return;
            diag.optionalFailures.push(floor.failure);
          }
          if (suspended()) await pauseWork();
        }
        for (const floor of progressiveFloors) {
          if (!floor.mesh || !floor.prepared) continue;
          const initialMaterial = floor.mesh.material;
          floor.mesh.material = floor.material;
          // Only the temporary Lambert belongs to the renderer's own set;
          // the final material and its atlas remain owned by surfaces.
          if (resources.delete(initialMaterial)) initialMaterial.dispose();
        }
        softwareMaterials.sync(scene);
        lotGrass!.group.visible = true;
        urban!.group.visible = true;
        contextVegetation!.group.visible = true;
        complete();
      };
      await publish();
      return;
    } catch {
      if (disposed || failed) return;
      diag.optionalFailures.push("context-preparation");
    }
    if (disposed || failed) return;
    complete();
  }

  let promotionRequested = false;
  function promoteAtlas() {
    if (
      tier !== "detailed" ||
      promotionRequested ||
      !diag.environmentReadyAt ||
      diag.realism.pbr?.requestedWidth !== 512 ||
      !diag.realism.pbr.loaded
    )
      return;
    promotionRequested = true;
    const before = surfaces.textureBytes;
    void surfaces
      .prepareCompressed(renderer, { resolution: 1024, canCommit: () => !failed && !suspended() })
      .then((result) => {
        if (disposed || failed) return;
        diag.realism.pbr = result;
        if (!result.loaded) diag.optionalFailures.push("atlas-promotion");
        diag.textureBytes += surfaces.textureBytes - before;
        urban?.updateLod(camera.position.distanceTo(controls.target), [
          controls.target.x,
          controls.target.z,
        ]);
        softwareMaterials.update();
        invalidate();
      });
  }
  // Deferred optional reflection: first navigation already works with local
  // albedo + direct daylight. No remote asset or probe per building/frame.
  async function prepareEnvironment() {
    environmentTask = 0;
    if (disposed || failed || environmentAttempted) return;
    if (suspended()) return;

    environmentAttempted = true;
    const skyBegin = performance.now();
    // Decode during the atlas load. Each request can fail independently, and
    // neither needs to finish before the park accepts its first gesture.
    const pendingSky = prepareDaylightSky({
      fail: diag.enabled && presentationParams.get("mapSky") === "fail",
      signal: daylightAbort.signal,
    })
      .catch(() => null)
      .then((result) => {
        diag.skyPreparationMs = performance.now() - skyBegin;
        return result;
      });
    const waitToPresent = async () => {
      while (!disposed && !failed && suspended())
        await new Promise<void>((resolve) => resumeWork.add(resolve));
      return !disposed && !failed;
    };
    const surfaceBytesBefore = surfaces.textureBytes;
    diag.realism.pbr = await surfaces.prepareCompressed(renderer, {
      fail: diag.enabled && presentationParams.get("mapPbr") === "fail",
      resolution: tier === "detailed" ? 1024 : 512,
      canCommit: () => !failed && !suspended(),
    });
    const richerSky = await pendingSky;
    if (!(await waitToPresent())) {
      richerSky?.dispose();
      return;
    }
    softwareMaterials.update();
    diag.textureBytes += surfaces.textureBytes - surfaceBytesBefore;
    diag.realism.ready = false;
    const terrainBegin = performance.now();
    const terrainBytesBefore = terrain.textureBytes;
    try {
      terrain.prepareMaps();
    } catch {
      diag.optionalFailures.push("terrain-preparation");
    }
    diag.terrainPreparationMs = performance.now() - terrainBegin;
    diag.textureBytes += terrain.textureBytes - terrainBytesBefore;
    if (diag.terrain) {
      diag.terrain.textureBytes = terrain.textureBytes;
      diag.terrain.mapsReady = terrain.textures.length > 0;
    }
    if (richerSky && !richerSky.fallback) {
      if (daylightBackground.mesh.visible && !reduceMotion.matches) {
        fadingSky = sky;
        diag.textureBytes += sky.textureBytes;
        daylightBackground.setTexture(richerSky.texture, {
          from: sky.texture,
          start: performance.now(),
        });
      } else {
        daylightBackground.setTexture(richerSky.texture);
        sky.dispose();
      }
      diag.textureBytes += richerSky.textureBytes - sky.textureBytes;
      sky = richerSky;
      invalidate();
    } else {
      richerSky?.dispose();
      diag.optionalFailures.push("sky-preparation");
    }
    diag.skyReadyAt = performance.now();
    diag.daylight.skyDetail = sky.detail;
    diag.daylight.skyBytes = sky.textureBytes;
    const environmentBegin = performance.now();
    diag.daylight.environmentPreparations++;
    try {
      const environment = createReflectionEnvironment(renderer, {
        sky,
        fail: diag.enabled && presentationParams.get("mapEnvironment") === "fail",
      });
      environmentResource = environment;
      environmentTarget = environment.target;
      // Packed CubeUV LODs use the actual RGBA half-float target dimensions.
      // Source and scratch targets are already disposed; no depth target.
      diag.environmentBytes = environment.textureBytes;
      diag.environmentPeakBytes = environment.peakTextureBytes;
      diag.textureBytes += diag.environmentBytes;
      // r186 also applies scene.environment to Lambert and overrides each
      // family's intensity. Explicit PBR maps keep semantic lots/trees diffuse
      // and preserve the intended per-surface reflection strength.
      surfaces.setEnvironment(environmentTarget.texture);
      softwareMaterials.update();
      rollback.push(() => environment.dispose());
      // Public API prepares this one environment/material variant before its
      // first interaction. No shader compilation or filtering during gestures.
      await renderer.compileAsync(scene, camera);
      if (disposed) return;
    } catch {
      if (disposed) return;
      // Direct sun + sky fill and all semantic materials remain valid.
      environmentResource?.dispose();
      environmentResource = null;
      environmentTarget = null;
      surfaces.setEnvironment(null);
      softwareMaterials.update();
      diag.textureBytes -= diag.environmentBytes;
      diag.environmentBytes = 0;
      diag.optionalFailures.push("environment-preparation");
    }
    diag.environmentPrepareMs = performance.now() - environmentBegin;
    if (disposed || failed) return;
    diag.environmentReadyAt = performance.now();
    promoteAtlas();
    if (!suspended() && !contextAttempted && !contextTask)
      contextTask = window.setTimeout(prepareContext, 0);
    diag.realism.ready = contextPrepared;
    if (disposed) return;
    invalidate();
  }

  function scheduleAmbient() {
    window.clearTimeout(ambientTimer);
    if (
      disposed ||
      failed ||
      suspended() ||
      reduceMotion.matches ||
      tier !== "detailed" ||
      ambientDisabled ||
      !vegetation
    )
      return;
    ambientTimer = window.setTimeout(() => {
      ambientTimer = 0;
      // Decorative cadence never enters the active-navigation sample window.
      invalidate();
    }, 1000 / 24);
  }

  function pose(): Pose {
    return { position: camera.position.clone(), target: controls.target.clone() };
  }
  function boundedPose(next: Pose): Pose {
    const bounded = constrainNavigationPose(
      { position: next.position.toArray(), target: next.target.toArray() },
      envelope,
    );
    next.position.fromArray(bounded.position);
    next.target.fromArray(bounded.target);
    if (arrival && arrival.orbit()) {
      const y = arrival.elevation(next.target.x, next.target.z);
      next.target.y = y;
      next.position.y = Math.max(
        next.position.y + y,
        arrival.elevation(next.position.x, next.position.z) + 1.25,
      );
    }
    return next;
  }
  function constrainCamera() {
    const bounded = boundedPose({ position: camera.position, target: controls.target });
    camera.lookAt(bounded.target);
    controls.minDistance = minimumNavigationDistance(
      envelope,
      Math.acos(
        Math.min(
          1,
          Math.max(
            -1,
            (camera.position.y - controls.target.y) /
              Math.max(0.001, camera.position.distanceTo(controls.target)),
          ),
        ),
      ),
    );
  }
  function applyPose(next: Pose) {
    boundedPose(next);
    camera.position.copy(next.position);
    controls.target.copy(next.target);
    camera.lookAt(controls.target);
    controls.update();
  }
  function animate(to: Pose, duration: number, kind: CameraAction = "focus") {
    // A header command can arrive from a second finger while the first is
    // dragging. End that pointer session before the automatic owner takes over.
    if (activePointers.size) cancelPointers();
    boundedPose(to);
    if (
      transition &&
      transition.to.position.distanceToSquared(to.position) < 0.001 &&
      transition.to.target.distanceToSquared(to.target) < 0.001
    )
      return;
    if (
      !transition &&
      camera.position.distanceToSquared(to.position) < 0.001 &&
      controls.target.distanceToSquared(to.target) < 0.001
    )
      return;
    transition = {
      from: pose(),
      to,
      start: performance.now(),
      duration: reduceMotion.matches ? 0 : duration,
      kind,
    };
    navigationLimits();
    diag.cameraState = "transition";
    invalidate();
  }
  function freeRegionPose(
    center: Point,
    radius: number,
    view: MapView,
    box?: { width: number; depth: number; height: number },
    currentDirection?: THREE.Vector3,
    fitContext = false,
    topInset = 0,
  ) {
    const distance = Math.min(
      envelope.maxDistance,
      Math.max(
        envelope.minDistance,
        fitContext
          ? framingPointsDistance(
              (extendArrival()
                ? [{ polygon: PARK_NAVIGATION_FOOTPRINT }]
                : envelope.navigationRegions
              ).flatMap((region) =>
                region.polygon.flatMap(
                  ([x, z]) =>
                    [
                      [x, 0, z],
                      [x, COMMERCIAL_HEIGHT, z],
                    ] as [number, number, number][],
                ),
              ),
              center,
              width,
              height,
              props().insets,
              view,
              camera.fov,
              currentDirection?.toArray(),
            )
          : box
            ? framingBoxDistance(
                box,
                width,
                height,
                props().insets,
                view,
                camera.fov,
                currentDirection?.toArray(),
              )
            : framingDistance(radius, width, height, props().insets),
      ),
    );
    const direction = currentDirection ?? new THREE.Vector3(...viewDirection(view)).normalize();
    const target = new THREE.Vector3(center[0], 0, center[1]);
    const position = target.clone().addScaledVector(direction, distance);
    // Shift the visual center to the center of the free region. The same delta
    // moves camera and target, preserving the orbit direction and useful scale.
    const screenRight = new THREE.Vector3().crossVectors(up, direction).normalize();
    const screenUp = new THREE.Vector3().crossVectors(direction, screenRight).normalize();
    // Pan on the ground while preserving the required screen displacement.
    // A vertical world shift would put the orbit target below the terrain and
    // be undone by its safety clamp at the end of a mobile-panel transition.
    const groundProjection = Math.max(0.01, screenUp.x ** 2 + screenUp.z ** 2);
    screenUp.set(screenUp.x / groundProjection, 0, screenUp.z / groundProjection);
    const worldPerPixel =
      (distance * 2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height);
    const shift = screenRight
      .multiplyScalar((props().insets.right * worldPerPixel) / 2)
      .addScaledVector(screenUp, ((topInset - props().insets.bottom) * worldPerPixel) / 2);
    target.add(shift);
    position.add(shift);
    return boundedPose({ position, target });
  }
  function focus(id?: string, presetDirection?: THREE.Vector3) {
    const entity = id ? ENTITY_BY_ID.get(id) : undefined;
    const compactLot = entity?.kind === "lot" && props().insets.bottom > 0;
    const direction =
      presetDirection ??
      (ready
        ? new THREE.Vector3().subVectors(camera.position, controls.target).normalize()
        : undefined);
    // On phones a diagonal view already includes both axes in the vertical
    // fit. Extra padding here can squeeze the left label into the area.
    const tightFit = compactLot && (direction?.y ?? viewDirection(props().view)[1]) < 0.96;
    const bounds = entity
      ? boundsOf(entity)
      : {
          center: envelope.viewCenter,
          radius:
            Math.hypot(
              envelope.viewBounds.maxX - envelope.viewBounds.minX,
              envelope.viewBounds.maxY - envelope.viewBounds.minY,
            ) / 2,
          box: {
            width: envelope.viewBounds.maxX - envelope.viewBounds.minX,
            depth: envelope.viewBounds.maxY - envelope.viewBounds.minY,
            height: COMMERCIAL_HEIGHT,
          },
        };
    animate(
      freeRegionPose(
        bounds.center,
        Math.max(bounds.radius, 3),
        props().view,
        entity?.kind === "pavilion"
          ? { ...bounds.box, width: bounds.box.width * 1.3, depth: bounds.box.depth * 1.3 }
          : entity?.kind === "lot"
            ? {
                ...bounds.box,
                width: bounds.box.width * (tightFit ? 1.04 : 1.25),
                depth: bounds.box.depth * (tightFit ? 1.04 : compactLot ? 1.27 : 1.5),
              }
            : entity
              ? bounds.box
              : { ...bounds.box, height: COMMERCIAL_HEIGHT },
        direction,
        !entity,
        tightFit ? 48 : compactLot ? 64 : 0,
      ),
      entity ? Math.min(240, MOVEMENT.focusNearMs) : MOVEMENT.focusFarMs,
    );
  }
  function focusCommercial() {
    animate(
      freeRegionPose(
        CENTER,
        DIAGONAL / 2,
        props().view,
        { width: WIDTH, depth: DEPTH, height: COMMERCIAL_HEIGHT },
        ready
          ? new THREE.Vector3().subVectors(camera.position, controls.target).normalize()
          : undefined,
      ),
      MOVEMENT.focusFarMs,
    );
  }
  function focusLandmark(id: PermanentParkLandmark["id"]) {
    const landmark = PERMANENT_PARK_LANDMARKS.find((item) => item.id === id);
    if (!landmark || !permanentPark?.group.visible) return false;
    const [x0, z0, x1, z1] = landmark.bounds;
    const center: Point = [(x0 + x1) / 2, (z0 + z1) / 2];
    const box = { width: x1 - x0, depth: z1 - z0, height: 8 };
    animate(
      freeRegionPose(
        center,
        Math.hypot(box.width, box.depth, box.height) / 2,
        props().view,
        box,
        ready
          ? new THREE.Vector3().subVectors(camera.position, controls.target).normalize()
          : undefined,
      ),
      MOVEMENT.focusNearMs,
    );
    return true;
  }
  function clampTarget() {
    constrainCamera();
  }
  function invalidate() {
    if (!disposed && !failed && !suspended() && !scheduled) {
      scheduled = requestAnimationFrame(draw);
      diag.activeLoops = 1;
    }
  }
  function isNavigating(now = performance.now()) {
    return (
      !!arrival?.continuous() || activePointers.size > 0 || !!transition || now - lastActivity < 240
    );
  }
  function draw(now: number) {
    scheduled = 0;
    diag.activeLoops = 0;
    if (disposed || failed || suspended() || !essentialProgramsReady) return;
    const begin = performance.now();
    if (lighting.update(now, reduceMotion.matches)) {
      renderer.toneMappingExposure = lighting.exposure;
      terrain.setAtmosphere(envelope.horizonFade, lighting.horizon);
      diag.daylight.mix = lighting.mix;
      if (lighting.transitioning) invalidate();
    }
    if (!ready) {
      const live = props().readInitialTarget?.();
      if (live && Number.isFinite(live[0]) && Number.isFinite(live[1])) {
        const dx = live[0] - controls.target.x,
          dz = live[1] - controls.target.z;
        camera.position.x += dx;
        camera.position.z += dz;
        controls.target.x = live[0];
        controls.target.z = live[1];
        // Retain an initial selection's distance/view transition, but never let
        // its older pan target overwrite subsequent navigation in the SVG.
        if (transition) {
          rebasePoseTarget(transition.from, live);
          rebasePoseTarget(transition.to, live);
        }
        camera.lookAt(controls.target);
        controls.update();
      }
    }
    if (!currentArrival && extendArrival()) {
      if (controls.target.x < -71) loadArrival();
      else if (requested && controls.target.x > -35) releaseArrival();
    }
    if (arrival) {
      arrival.frame(now);
      controls.enabled = !streetCamera();
      if (streetCamera()) transition = null;
    }
    if (transition) {
      const progress = transition.duration
        ? Math.min(1, (now - transition.start) / transition.duration)
        : 1;
      const t = transition.kind === "wheel" ? wheelZoomProgress(progress) : smoothStep(progress);
      controls.target.lerpVectors(transition.from.target, transition.to.target, t);
      // Interpolate orbit coordinates, not a chord through the building/ground
      // when presets cross opposite sides of the target.
      const from = new THREE.Spherical().setFromVector3(
        scratch.subVectors(transition.from.position, transition.from.target),
      );
      const to = new THREE.Spherical().setFromVector3(
        scratch.subVectors(transition.to.position, transition.to.target),
      );
      const angle = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
      scratch.setFromSpherical(
        new THREE.Spherical(
          THREE.MathUtils.lerp(from.radius, to.radius, t),
          THREE.MathUtils.lerp(from.phi, to.phi, t),
          from.theta + angle * t,
        ),
      );
      camera.position.copy(controls.target).add(scratch);
      camera.lookAt(controls.target);
      controls.update();
      if (progress === 1) {
        transition = null;
        navigationLimits();
        diag.cameraState = "idle";
        if (pendingVisibilityCheck) keepSelectionVisible();
      }
    }
    // Constraints apply to every trajectory sample, including a flight rebased
    // by the still-visible fallback and interrupted wheel/pinch transitions.
    if (!streetCamera()) constrainCamera();
    // Skip only when even the upper corner ground intersections lie before
    // the far clip. A merely downward ray can still hit beyond that clip.
    const polar = streetCamera() ? Math.PI / 2 : controls.getPolarAngle();
    const topGroundDepth =
      Math.cos(polar) - Math.sin(polar) * Math.tan((camera.fov * Math.PI) / 360);
    daylightBackground.mesh.visible =
      landscapeUniforms.landscapeActive.value ||
      topGroundDepth <= 0 ||
      (camera.position.y - TERRAIN.baseElevation) / topGroundDepth >= camera.far * 0.98;
    const navigationActive = isNavigating(now);
    if (fadingSky) {
      if (daylightBackground.update(now)) invalidate();
      else {
        diag.textureBytes -= fadingSky.textureBytes;
        fadingSky.dispose();
        fadingSky = null;
      }
    }
    vegetation?.animate(
      now / 1000,
      tier === "detailed" && !reduceMotion.matches && !ambientDisabled,
    );
    const lodDistance = camera.position.distanceTo(controls.target);
    const lodStart = diag.enabled ? performance.now() : 0;
    architecture.updateLod(lodDistance);
    const lodTarget: Point = [controls.target.x, controls.target.z];
    arvoredo.updateLod(lodDistance, lodTarget, tier);
    vegetation?.updateLod(lodDistance, lodTarget);
    contextVegetation?.updateLod(lodDistance, lodTarget);
    contextVegetation?.animate(
      now / 1000,
      tier === "detailed" && !reduceMotion.matches && !ambientDisabled,
    );
    lotGrass?.updateLod(lodDistance, lodTarget);

    lotGrass?.animate(now / 1000, tier === "detailed" && !reduceMotion.matches && !ambientDisabled);
    surfaces.updateDetail(lodDistance);
    terrain.updateDetail(lodDistance);
    urban?.updateLod(lodDistance, lodTarget);
    if (diag.enabled) diag.phases.lod = (diag.phases.lod ?? 0) + performance.now() - lodStart;
    // Precision above the avenue matters even for a following camera. The close
    // clipping plane required inside the cabin lets the horizon underlay win
    // the depth test from above. Tighten it as the camera pulls away.
    camera.near = streetCamera()
      ? THREE.MathUtils.clamp((lodDistance - 8) * 0.074, 0.028, 4)
      : Math.max(
          0.05,
          Math.min(camera.position.distanceTo(controls.target) / 280, camera.position.y * 0.2),
        );
    camera.updateProjectionMatrix();
    if (
      labelsDirty ||
      !labelWorld.equals(camera.matrixWorld) ||
      !labelProjection.equals(camera.projectionMatrix)
    ) {
      timed("labels", updateLabels);
      labelsDirty = false;
      labelWorld.copy(camera.matrixWorld);
      labelProjection.copy(camera.projectionMatrix);
    }
    labelsMesh.visible = !currentArrival;
    if (currentArrival) soldSeals.visible = false;
    if (walkingLayer) {
      const marker = walkingLayer.frame(camera, height, polar, now, reduceMotion.matches);
      host.dataset.walkingMarker = marker.representation;
      host.dataset.walkingMotion = marker.animating ? "walking" : "still";
      if (marker.animating) invalidate();
    }
    try {
      const localSun =
        streetCamera() && tier !== "light" && !softwareRasterizer && camera.position.y < 28;
      districtLighting(localSun ? urban?.group : undefined);
      solarShadows.follow(localSun ? controls.target : null);
      if (sunlight.castShadow && sunlight.shadow.needsUpdate) diag.realism.shadows.updates++;
      renderer.render(scene, camera);
    } catch (error) {
      fail(error instanceof Error ? error.message : "screen-draw-failed");
      return;
    }
    landscape.presented(performance.now());
    if (
      diag.enabled &&
      !diag.phases.fullDraw &&
      diag.realism.ready &&
      diag.realism.pbr?.loaded &&
      diag.terrain?.mapsReady &&
      diag.realism.woodland &&
      vegetation?.group.visible &&
      !fadingSky &&
      !lighting.transitioning &&
      landscape.stats.finalAt &&
      landscape.stats.level === landscape.stats.requested &&
      !diag.optionalFailures.length
    ) {
      diag.phases.fullDraw = performance.now();
      performance.mark("indumoveis-map:scene-drawn");
    }
    diag.textureBytes += landscape.stats.textureBytes - reportedLandscapeBytes;
    reportedLandscapeBytes = landscape.stats.textureBytes;
    frame++;
    diag.frames = frame;
    if (frame === 1 && renderer.info.render.calls > 0)
      performance.mark("indumoveis-map:first-valid-draw");
    diag.drawCalls = renderer.info.render.calls;
    diag.triangles = renderer.info.render.triangles;
    diag.geometries = renderer.info.memory.geometries;
    diag.textures = renderer.info.memory.textures;
    diag.programs = renderer.info.programs?.length ?? 0;
    diag.realism.shadows.enabled = solarShadows.enabled;
    const shadowBytes = solarShadows.textureBytes;
    diag.textureBytes += shadowBytes - diag.realism.shadows.textureBytes;
    diag.realism.shadows.textureBytes = shadowBytes;
    if (props().walkingCameraPrivate) {
      diag.target.fill(0);
      diag.position.fill(0);
    } else {
      diag.target[0] = controls.target.x;
      diag.target[1] = controls.target.z;
      camera.position.toArray(diag.position);
    }
    diag.distance = camera.position.distanceTo(controls.target);
    diag.polar = controls.getPolarAngle();
    diag.azimuth = controls.getAzimuthalAngle();
    diag.inspectedId = props().inspectedId;
    if (diag.lastSelectedId !== props().selectedId) {
      diag.lastSelectedId = props().selectedId;
      diag.selectionDrawAt = performance.now();
    }
    const active = navigationActive;
    if (!active && tier === "detailed" && !reduceMotion.matches && !ambientDisabled)
      diag.ambientFrames++;
    if (active && lastFrame) {
      const delta = now - lastFrame;
      ambientSlowFrames = delta > 50 ? ambientSlowFrames + 1 : 0;
      if (ambientSlowFrames >= 8) ambientDisabled = true;
      if (props().quality === "auto" && pendingSoftwareMode === null) adaptiveSamples.push(delta);
      else adaptiveSamples.length = 0;
      if (diag.enabled) {
        diag.frameIntervals.push(delta);
        if (diag.frameIntervals.length > 2000) diag.frameIntervals.shift();
      }
      if (
        adaptiveSamples.length >= 60 &&
        props().quality === "auto" &&
        pendingSoftwareMode === null
      ) {
        const mean =
          adaptiveSamples.reduce((sum, value) => sum + value, 0) / adaptiveSamples.length;
        const sorted = [...adaptiveSamples].sort((a, b) => a - b);
        const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
        const resolutionChanged = !pendingResolution && resolutionBudget.observe(p95, now);
        if (resolutionChanged || pendingResolution) {
          // Keep a tracked feature steady through ordinary pressure. Software and
          // severely stalled hardware still get immediate fill-rate relief.
          if (softwareRasterizer || mean > 65) resizeBuffer(false);
          else pendingResolution = true;
        }
        if (p95 > 35) ambientDisabled = true;
        // A window measured at the previous resolution cannot condemn the new
        // buffer. Give it fresh samples before reducing quality or falling back.
        slowWindows =
          resolutionChanged || pendingResolution
            ? 0
            : mean > (softwareRasterizer ? 35 : 33) || p95 > 50
              ? slowWindows + 1
              : 0;
        fastWindows = resolutionChanged ? 0 : mean < 18 && p95 < 22 ? fastWindows + 1 : 0;
        diag.slowFrameWindows = slowWindows;
        diag.sampledFrameWindows++;
        if (resolutionBudget.atMinimum && shouldUseLightFallback(true, tier, slowWindows)) {
          fail("sustained-low-frame-rate");
          return;
        }
        if (now - lastQualityChange > MOVEMENT.qualityDwellMs) {
          const next = nextAdaptiveQuality(tier, slowWindows, fastWindows);
          if (next !== tier) {
            pendingTier = next;
            slowWindows = fastWindows = 0;
          }
        }
        adaptiveSamples.length = 0;
      }
    }
    lastFrame = active ? now : 0;
    if (diag.enabled) {
      diag.renderDurations.push(performance.now() - begin);
      if (diag.renderDurations.length > 2000) diag.renderDurations.shift();
    }
    if (
      !ready &&
      frame >= 3 &&
      renderer.info.render.calls > 0 &&
      props().canPresent?.() !== false
    ) {
      ready = true;
      diag.readyAt = performance.now();
      canvas.dataset.mapReady = "true";

      // A ficha de um link direto pode ganhar largura enquanto o SVG ainda
      // controla a câmera. Confira a área útil na entrega do primeiro quadro
      // 3D, sem desfazer um gesto no SVG ou uma câmera restaurada.
      if (props().selectedId && !props().readInitialTarget?.()) keepSelectionVisible();
      performance.mark("indumoveis-map:controls-ready");
      props().onReady();
      requestLandscape();
      optionalTask = window.setTimeout(addTrees, 128);
      environmentTask = window.setTimeout(prepareEnvironment, 110);
    }
    if (ready && !currentArrival) timed("progress", projectPavilionProgress);
    if (
      (pendingTier || pendingSoftwareMode !== null) &&
      !activePointers.size &&
      !transition &&
      now - lastActivity >= MOVEMENT.qualitySettleMs
    ) {
      applyQuality(pendingTier ?? tier);
      pendingTier = null;
    }
    if (pendingResolution && !navigationActive) resizeBuffer(false);
    if (transition || !ready || active || pendingTier || pendingSoftwareMode !== null) invalidate();
    else {
      diag.cameraState = "idle";
      scheduleAmbient();
    }
  }
  function requestLandscape() {
    if (ready && !failed && !disposed)
      landscape.request(
        landscapeQuality(tier, canvas.width, renderer.capabilities.maxTextureSize, memory),
      );
  }
  function applyQuality(next: QualityTier) {
    const softwareMode = pendingSoftwareMode;
    tier = next;
    diag.tier = tier;
    lastQualityChange = performance.now();
    slowWindows = fastWindows = 0;
    adaptiveSamples.length = 0;
    diag.slowFrameWindows = 0;
    if (pendingSoftwareMode !== null) {
      surfaces.setSoftwareMode(pendingSoftwareMode);
      resolutionBudget.reset({ software: pendingSoftwareMode });
      diag.realism.adaptiveResolution = resolutionBudget.scale;
      pendingSoftwareMode = null;
    }
    surfaces.setQuality(tier);
    promoteAtlas();
    terrain.setQuality(tier);
    vegetation?.setQuality(tier);
    contextVegetation?.setQuality(tier);
    lotGrass?.setQuality(tier);
    urban?.setQuality(tier);
    permanentPark?.setQuality(tier);
    contextShadows?.setQuality(tier);
    if (softwareMode !== null) softwareMaterials.setEnabled(softwareMode);
    softwareMaterials.sync(scene);
    softwareMaterials.update();
    solarShadows.setQuality(tier);
    sunShadows.mesh.visible = !solarShadows.enabled;
    if (ready && !environmentAttempted && !environmentTask)
      environmentTask = window.setTimeout(prepareEnvironment, 110);
    window.clearTimeout(ambientTimer);
    resizeBuffer();
  }
  function resizeBuffer(reconsiderLandscape = true) {
    pendingResolution = false;
    diag.realism.adaptiveResolution = resolutionBudget.scale;
    const dpr =
      resolvePixelRatio(width, height, window.devicePixelRatio, tier) * resolutionBudget.scale;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    diag.dpr = dpr;
    diag.buffer = [canvas.width, canvas.height];
    // A change in raster budget alone does not evict an already registered world.
    if (reconsiderLandscape) requestLandscape();
    invalidate();
  }
  function pick(clientX: number, clientY: number) {
    if (suspended()) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    return (
      (raycaster.intersectObjects(pickables, false)[0]?.object.userData.entityId as
        string | undefined) ?? null
    );
  }
  /** Permanent structures carry no commercial pick. A click identifies them
   * through their registered volume, nearest first; call after `pick`. */
  const landmarkBox = new THREE.Box3();
  function pickLandmark() {
    if (!permanentPark?.group.visible) return null;
    let nearest: string | null = null,
      distance = Infinity;
    for (const landmark of PERMANENT_PARK_LANDMARKS) {
      if (landmark.existingOwner) continue;
      const [x0, z0, x1, z1] = landmark.bounds;
      landmarkBox.min.set(x0, 0, z0);
      landmarkBox.max.set(x1, LANDMARK_PICK_HEIGHT, z1);
      const hit = raycaster.ray.intersectBox(landmarkBox, scratch2);
      if (!hit) continue;
      // Bounds are axis-aligned; the footprint decides slanted structures.
      const inside =
        pointInPolygon([hit.x, hit.z], landmark.polygon) ||
        (raycaster.ray.intersectPlane(groundPlane, scratch) !== null &&
          pointInPolygon([scratch.x, scratch.z], landmark.polygon));
      if (!inside) continue;
      const d = hit.distanceToSquared(raycaster.ray.origin);
      if (d < distance) {
        distance = d;
        nearest = landmark.id;
      }
    }
    return nearest;
  }
  function cancelTransition() {
    transition = null;
    wheelDirection = 0;
    buttonZoomDirection = 0;
    pendingVisibilityCheck = false;
    navigationLimits();
    lastActivity = performance.now();
    diag.cameraState = "manual";
  }
  function pointerDown(event: PointerEvent) {
    if (suspended() || streetCamera()) return;
    setHoveredEntity(null);
    cancelTransition();
    prepareSecondaryPan(controls, event);
    if (
      event.button !== 0 ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      activePointers.size
    )
      selectionManuallyNavigated = true;
    if (!activePointers.size) {
      manualPolar = controls.getPolarAngle();
      manualAzimuth = controls.getAzimuthalAngle();
      manualOrientationReported = false;
    }
    activePointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      currentX: event.clientX,
      currentY: event.clientY,
      touch: event.pointerType === "touch",
      candidate:
        event.button === 0 && !event.shiftKey && !event.ctrlKey && !event.metaKey
          ? pick(event.clientX, event.clientY)
          : null,
      primary: event.button === 0 && !event.shiftKey && !event.ctrlKey && !event.metaKey,
    });
    clickCancelled = activePointers.size > 1;
    if (clickCancelled) props().onManualNavigation?.();
  }
  function pointerMove(event: PointerEvent) {
    if (suspended() || streetCamera()) return;
    const initial = activePointers.get(event.pointerId);
    if (initial && !isClick(initial, event.clientX, event.clientY)) {
      props().onManualNavigation?.();
      clickCancelled = true;
      selectionManuallyNavigated = true;
    }
    if (initial) {
      if (initial.touch && activePointers.size === 2) {
        const other = [...activePointers.values()].find((entry) => entry !== initial);
        if (other) {
          const twist = touchTwistDelta(
            [initial.currentX, initial.currentY],
            [event.clientX, event.clientY],
            [other.currentX, other.currentY],
          );
          scratch.subVectors(camera.position, controls.target).applyAxisAngle(up, twist);
          camera.position.copy(controls.target).add(scratch);
          camera.lookAt(controls.target);
          controls.update();
          selectionManuallyNavigated = true;
        }
      }
      initial.currentX = event.clientX;
      initial.currentY = event.clientY;
      lastActivity = performance.now();
      invalidate();
    } else if (!currentArrival && event.pointerType === "mouse") {
      const hovered = pick(event.clientX, event.clientY);
      canvas.style.cursor = hovered ? "pointer" : "grab";
      setHoveredEntity(hovered);
    }
  }
  function pointerLeave() {
    setHoveredEntity(null);
    canvas.style.cursor = "grab";
  }
  function pointerUp(event: PointerEvent) {
    if (!active) return;
    const initial = activePointers.get(event.pointerId);
    activePointers.delete(event.pointerId);
    if (
      !currentArrival &&
      initial &&
      !clickCancelled &&
      isClick(initial, event.clientX, event.clientY) &&
      initial.primary &&
      initial.candidate === pick(event.clientX, event.clientY)
    ) {
      if (initial.candidate) {
        props().onLandmark?.(null);
        props().onSelect(initial.candidate);
      } else {
        const landmark = pickLandmark();
        props().onLandmark?.(landmark);
        if (!landmark && props().selectedId) props().onDeselect?.();
      }
    }
    if (!activePointers.size) {
      clickCancelled = false;
      controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
      lastActivity = performance.now();
      invalidate();
    }
  }
  let cancelling = false;
  function cancelPointers() {
    if (cancelling) return;
    cancelling = true;
    const entries = [...activePointers];
    activePointers.clear();
    clickCancelled = true;
    for (const [pointerId, state] of entries)
      canvas.dispatchEvent(
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId,
          pointerType: state.touch ? "touch" : "mouse",
        }),
      );
    cancelTransition();
    lastFrame = 0;
    adaptiveSamples.length = 0;
    cancelling = false;
  }
  function pointerCancelled(event: PointerEvent) {
    if (activePointers.has(event.pointerId)) cancelPointers();
  }
  function lostCapture(event: PointerEvent) {
    if (activePointers.has(event.pointerId)) cancelPointers();
  }
  function wheel(event: WheelEvent) {
    // One wheel consumer. OrbitControls owns pointer/pinch gestures only.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (streetCamera()) return;
    // Accumulate only a wheel destination continuing in the same direction.
    // A reversal, preset or focus is interrupted at the visible pose, so a
    // small reverse input never keeps moving toward an older destination.
    if (activePointers.size) return;
    selectionManuallyNavigated = true;
    pendingVisibilityCheck = false;
    const delta = normalizedWheelDelta(event.deltaY, event.deltaMode, height);
    if (!delta) return;
    props().onManualNavigation?.();
    const direction = Math.sign(delta);
    const base =
      transition?.kind === "wheel" && direction === wheelDirection ? transition.to : pose();
    wheelDirection = direction;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    const groundHit = raycaster.ray.intersectPlane(
      arrival?.orbit() ? new THREE.Plane(groundPlane.normal, -controls.target.y) : groundPlane,
      wheelAnchor,
    );
    const distance = base.position.distanceTo(base.target);
    const limits = distanceLimits();
    const nextDistance = wheelZoomDistance(distance, delta, limits.min, limits.max);
    const ratio = nextDistance / distance;
    const anchor =
      groundHit &&
      validWheelAnchor(
        camera.position.distanceTo(groundHit),
        camera.position.distanceTo(controls.target),
      )
        ? wheelAnchor
        : base.target;
    const next = {
      position: base.position.clone().sub(anchor).multiplyScalar(ratio).add(anchor),
      target: base.target.clone().sub(anchor).multiplyScalar(ratio).add(anchor),
    };
    boundedPose(next);
    // Make the first input visible synchronously. A short ease-out completes
    // the remaining displacement; replacing its sole destination never queues
    // a flight or restarts a zero-slope acceleration phase on a trackpad.
    const visible = pose();
    applyPose({
      position: visible.position.lerp(next.position, WHEEL_ZOOM.immediateFraction),
      target: visible.target.lerp(next.target, WHEEL_ZOOM.immediateFraction),
    });
    lastActivity = performance.now();
    animate(next, MOVEMENT.wheelMs, "wheel");
  }
  function controlsChanged() {
    if (streetCamera()) return;
    // OrbitControls owns gestures; repair its target/position together before
    // the frame, without another controller or a recentering animation.
    constrainCamera();
    if (
      activePointers.size &&
      !transition &&
      !manualOrientationReported &&
      (Math.abs(controls.getPolarAngle() - manualPolar) > 0.0001 ||
        Math.abs(controls.getAzimuthalAngle() - manualAzimuth) > 0.0001)
    ) {
      manualOrientationReported = true;
      props().onManualOrientation?.();
    }
    lastActivity = performance.now();
    invalidate();
  }
  function onVisibility() {
    if (!suspended()) wakeWork();
    cancelPointers();
    if (suspended()) {
      currentArrival?.send("pause");
      window.clearTimeout(ambientTimer);
      window.clearTimeout(optionalTask);
      window.clearTimeout(environmentTask);
      window.clearTimeout(contextTask);
      optionalTask = environmentTask = contextTask = 0;
      diag.activeLoops = 0;
      if (scheduled) cancelAnimationFrame(scheduled);
      scheduled = 0;
    } else {
      lastFrame = 0;
      if (ready && !vegetation && !ambientDisabled) optionalTask = window.setTimeout(addTrees, 0);
      if (ready && !environmentAttempted)
        environmentTask = window.setTimeout(prepareEnvironment, 110);
      if (ready && !contextAttempted && !contextTask)
        contextTask = window.setTimeout(prepareContext, 0);
      invalidate();
    }
  }
  function fail(reason: string) {
    if (failed || disposed) return;
    failed = true;
    wakeWork();
    diag.failureReason = reason;
    if (scheduled) cancelAnimationFrame(scheduled);
    scheduled = 0;
    cancelPointers();
    props().onFailure(reason);
  }
  function contextLost(event: Event) {
    event.preventDefault();
    diag.contextLosses++;
    fail("webgl-context-lost");
  }
  function reducedMotionChanged() {
    if (reduceMotion.matches && transition) transition.duration = 0;
    invalidate();
  }

  canvas.addEventListener("pointerdown", pointerDown, true);
  canvas.addEventListener("pointermove", pointerMove, true);
  canvas.addEventListener("pointerleave", pointerLeave);
  window.addEventListener("pointerup", pointerUp, true);
  canvas.addEventListener("pointercancel", pointerCancelled, true);
  canvas.addEventListener("lostpointercapture", lostCapture, true);
  canvas.addEventListener("wheel", wheel, { capture: true, passive: false });
  canvas.addEventListener("webglcontextlost", contextLost);
  window.addEventListener("blur", cancelPointers);
  document.addEventListener("visibilitychange", onVisibility);
  reduceMotion.addEventListener("change", reducedMotionChanged);
  controls.addEventListener("change", controlsChanged);
  function removeListeners() {
    controls.removeEventListener("change", controlsChanged);
    canvas.removeEventListener("pointerdown", pointerDown, true);
    canvas.removeEventListener("pointermove", pointerMove, true);
    canvas.removeEventListener("pointerleave", pointerLeave);
    window.removeEventListener("pointerup", pointerUp, true);
    canvas.removeEventListener("pointercancel", pointerCancelled, true);
    canvas.removeEventListener("lostpointercapture", lostCapture, true);
    canvas.removeEventListener("wheel", wheel, true);
    canvas.removeEventListener("webglcontextlost", contextLost);
    window.removeEventListener("blur", cancelPointers);
    document.removeEventListener("visibilitychange", onVisibility);
    reduceMotion.removeEventListener("change", reducedMotionChanged);
    if (scheduled) cancelAnimationFrame(scheduled);
    window.clearTimeout(optionalTask);
    window.clearTimeout(environmentTask);
    window.clearTimeout(contextTask);
    window.clearTimeout(ambientTimer);
  }
  rollback.push(removeListeners);
  function measure(box?: DOMRectReadOnly) {
    if (!active) return;
    if (!box || box.width < 1 || box.height < 1) return;
    const oldWidth = width,
      oldHeight = height;
    labelsDirty = true;
    width = Math.round(box.width);
    height = Math.round(box.height);
    if (width === oldWidth && height === oldHeight) return;
    if (currentArrival) {
      refreshEnvelope();
      resizeBuffer();
      invalidate();
      return;
    }
    const fitRatio = camera.position.distanceTo(controls.target) / envelope.fitDistance;
    // On compact headers the back button temporarily enlarges the legend.
    // Its removal returns the original viewport. Fitting the already restored
    // camera a second time would change zoom or interrupt the return flight.
    const restoring =
      !props().selectedId && originViewport?.width === width && originViewport.height === height;
    if (!props().selectedId) originViewport = undefined;
    if (!restoring) cancelTransition();
    refreshEnvelope();
    if (!props().selectedId && !restoring) {
      scratch
        .subVectors(camera.position, controls.target)
        .setLength(envelope.fitDistance * fitRatio);
      camera.position.copy(controls.target).add(scratch);
    }
    constrainCamera();
    resizeBuffer();
    // Preserve the target on sidebar/orientation changes; only move a selected
    // item if the new free region actually hides it.
    keepSelectionVisible();
  }
  const observer = new ResizeObserver(([entry]) => measure(entry?.contentRect));
  observer.observe(host);
  rollback.push(() => observer.disconnect());

  function keepSelectionVisible() {
    if (currentArrival) return;
    const selected = props().selectedId ? ENTITY_BY_ID.get(props().selectedId!) : undefined;
    if (!selected || selectionManuallyNavigated || (!ready && props().readInitialTarget)) {
      pendingVisibilityCheck = false;
      return;
    }
    if (activePointers.size) return;
    if (transition) {
      pendingVisibilityCheck = true;
      return;
    }
    pendingVisibilityCheck = false;
    const points = selected.polygon.flatMap(([x, z]) => [
      new THREE.Vector3(x, 0, z),
      new THREE.Vector3(x, architectureVisualHeight(selected) + 0.6, z),
    ]);
    const hidden = points.some((point) => {
      point.project(camera);
      const px = ((point.x + 1) * width) / 2,
        py = ((1 - point.y) * height) / 2;
      return (
        point.z > 1 ||
        point.z < -1 ||
        px < 28 ||
        px > width - props().insets.right - 28 ||
        py < 16 ||
        py > height - props().insets.bottom - 28
      );
    });
    if (hidden) focus(selected.id);
  }
  function distanceLimits() {
    const distance = camera.position.distanceTo(controls.target);
    const polar = distance
      ? Math.acos(THREE.MathUtils.clamp((camera.position.y - controls.target.y) / distance, -1, 1))
      : envelope.minPolarAngle;
    return { min: minimumNavigationDistance(envelope, polar), max: envelope.maxDistance };
  }
  function navigationLimits() {
    const limits = distanceLimits();
    controls.minDistance = limits.min;
    controls.maxDistance = limits.max;
    controls.minPolarAngle = envelope.minPolarAngle;
    controls.maxPolarAngle = envelope.maxPolarAngle;
    camera.far = envelope.farPlane;
  }
  function refreshEnvelope() {
    envelope = makeEnvelope();
    navigationLimits();
    terrain.setExtent(envelope.terrainBounds);
    terrain.setAtmosphere(envelope.horizonFade, lighting.horizon);
    diag.navigation = envelope;
    if (diag.terrain) diag.terrain.bounds = envelope.terrainBounds;
  }
  let selectionAppearanceId: string | null | undefined;
  let selectionAppearanceInspection: string | null | undefined;
  const selectionSurfaces = new Map<string, Float32Array>();
  const previousStatusColors = new Map<string, string>();
  let previousSaleSelection: ReadonlySet<string> | undefined;
  let previousSoldGroup: MapRendererProps["soldGroup"];
  let previousWalkingContext = props().walkingContext;
  function update() {
    labelsDirty = true;
    const state = props();
    syncArrival(state.arrival);
    if (!extendArrival() && requested) releaseArrival();
    permanentPark?.setEdition(state.editionYear);
    if (state.walkingContext !== previousWalkingContext) {
      previousWalkingContext = state.walkingContext;
      refreshEnvelope();
    }
    lighting.select(state.lighting ?? "natural", performance.now());
    diag.daylight.mode = lighting.mode;
    diag.daylight.profileKey = lighting.profileKey;
    configureMapInput(controls);
    if (!transition) navigationLimits();
    for (const [id, roof] of architecture.roofs) roof.visible = state.inspectedId !== id;
    const inspectionChanged = state.inspectedId !== previousInspected;
    if (inspectionChanged) {
      solarShadows.invalidate();
      previousInspected = state.inspectedId;
    }
    const selectionChange = selectionSession.change(state.selectedId, () => {
      originViewport = { width, height };
      return pose();
    });
    if (selectionChange.kind !== "none") {
      cancelTransition();
      selectionManuallyNavigated = false;
      if (selectionChange.kind === "focus") focus(selectionChange.id);
      else animate(selectionChange.destination, Math.min(260, MOVEMENT.viewMs), "view");
    }
    if (
      selectionChange.kind === "none" &&
      (state.view !== previousView || state.viewRevision !== previousViewRevision)
    ) {
      const distance = camera.position.distanceTo(controls.target);
      const direction = new THREE.Vector3(...viewDirection(state.view)).normalize();
      // The old orbit target includes a screen-space panel offset from the
      // previous view. Refit selected lots so a new preset cannot clip a face.
      if (state.selectedId && ENTITY_BY_ID.get(state.selectedId)?.kind === "lot")
        focus(state.selectedId, direction);
      else
        animate(
          {
            position: controls.target.clone().addScaledVector(direction, distance),
            target: controls.target.clone(),
          },
          MOVEMENT.viewMs,
          "view",
        );
    }
    previousView = state.view;
    previousViewRevision = state.viewRevision;
    if (state.quality !== previousQuality) {
      pendingSoftwareMode = softwareRasterizer && state.quality === "auto";
      pendingTier = state.quality === "auto" ? automaticTier() : state.quality;
      previousQuality = state.quality;
      slowWindows = fastWindows = 0;
      adaptiveSamples.length = 0;
      diag.slowFrameWindows = 0;
    }
    const selected = state.selectedId ? ENTITY_BY_ID.get(state.selectedId) : undefined;
    if (
      selectionAppearanceId !== state.selectedId ||
      selectionAppearanceInspection !== state.inspectedId ||
      previousSoldGroup !== state.soldGroup
    ) {
      selectionAppearanceId = state.selectedId;
      selectionAppearanceInspection = state.inspectedId;
      commercialInk.select(
        selected,
        selected && getArchitectureDefinition(selected) && state.inspectedId !== selected.id
          ? architectureVisualHeight(selected) + 0.3
          : 0.2,
      );
      if (previousSoldGroup !== state.soldGroup) {
        previousSoldGroup = state.soldGroup;
        commercialInk.selectGroup(state.soldGroup?.ids);
      }
      if (selected && !getArchitectureDefinition(selected)) {
        let positions = selectionSurfaces.get(selected.id);
        if (!positions) {
          const surface = polygonGeometry(selected.polygon, 0.13);
          positions = new Float32Array(surface.getAttribute("position").array);
          selectionSurfaces.set(selected.id, positions);
          surface.dispose();
        }
        selectionFillPositions.set(positions);
        selectionFillGeometry.getAttribute("position").needsUpdate = true;
        selectionFillGeometry.setDrawRange(0, positions.length / 3);
      } else selectionFillGeometry.setDrawRange(0, 0);
    }
    if (surfaceStatuses !== state.statuses) {
      surfaceStatuses = state.statuses;
      soldSurface?.update(state.statuses);
    }
    if (lotGeometry) {
      const colors = statusGeometry.getAttribute("color") as THREE.BufferAttribute;
      const opacities = statusGeometry.getAttribute("commercialOpacity") as THREE.BufferAttribute;
      let changed = false;
      for (const [id, [start, count]] of statusRanges) {
        const persisted = state.statuses[id];
        const key = persisted
          ? statusColor(persisted)
          : state.highlightedIds.includes(id)
            ? "highlight"
            : "none";
        if (previousStatusColors.get(id) === key) continue;
        previousStatusColors.set(id, key);
        const color = new THREE.Color(persisted ? statusColor(persisted) : "#c3b58b");
        for (let i = start; i < start + count; i++) {
          colors.setXYZ(i, color.r, color.g, color.b);
          opacities.setX(i, persisted ? 0.9 : key === "highlight" ? 0.65 : 0);
        }
        changed = true;
      }
      if (changed) colors.needsUpdate = opacities.needsUpdate = true;
    }
    if (lotPositions && previousSaleSelection !== state.saleSelectedGeometryIds) {
      previousSaleSelection = state.saleSelectedGeometryIds;
      let count = 0;
      for (const id of state.saleSelectedGeometryIds ?? []) {
        const range = lotRanges.get(id);
        if (!range) continue;
        const [start, vertices] = range;
        for (let i = start; i < start + vertices; i++) {
          saleSelectionAttribute.setXYZ(count++, lotPositions.getX(i), 0.12, lotPositions.getZ(i));
        }
      }
      saleSelectionFill.visible = count > 0;
      saleSelectionGeometry.setDrawRange(0, count);
      if (count) saleSelectionAttribute.needsUpdate = true;
    }
    if (previousSelection !== state.selectedId) pendingVisibilityCheck = false;
    if (state.insets.right !== previousInsetRight || state.insets.bottom !== previousInsetBottom) {
      refreshEnvelope();
      if (transition) {
        boundedPose(transition.from);
        boundedPose(transition.to);
      }
      if (!currentArrival) constrainCamera();
      keepSelectionVisible();
    }
    previousInsetRight = state.insets.right;
    previousInsetBottom = state.insets.bottom;
    previousSelection = state.selectedId;
    invalidate();
  }

  resizeBuffer();
  const overview = freeRegionPose(
    CENTER,
    DIAGONAL / 2,
    props().view,
    {
      width: WIDTH,
      depth: DEPTH,
      height: COMMERCIAL_HEIGHT,
    },
    undefined,
    false,
  );
  if (props().initialFocus) {
    const focusTarget = props().initialFocus!;
    const shift = new THREE.Vector3(focusTarget[0] - CENTER[0], 0, focusTarget[1] - CENTER[1]);
    overview.position.add(shift);
    overview.target.add(shift);
  }
  applyPose(overview);
  update();
  const savedCamera = props().initialCamera;
  if (savedCamera?.kind === "3d") {
    cancelTransition();
    applyPose({
      position: new THREE.Vector3(...savedCamera.position),
      target: new THREE.Vector3(...savedCamera.target),
    });
    selectionManuallyNavigated = true;
  }
  softwareMaterials.sync(scene);
  performance.mark("indumoveis-map:essential-prepared");
  // Keep the already usable SVG/input thread available while the driver links
  // essential programs. Compile against the scene's existing lights, excluding
  // the optional sky/environment; presentation still requires three real draws.
  void (async () => {
    const started = performance.now();
    try {
      await Promise.all([
        renderer.compileAsync(commercialGroup, camera, scene),
        renderer.compileAsync(terrain.group, camera, scene),
      ]);
    } catch {
      if (disposed || failed) return;
      // A driver without asynchronous compilation can use the normal draw path.
      diag.optionalFailures.push("essential-program-preparation");
    }
    if (disposed || failed) return;
    diag.essentialProgramsPreparationMs = performance.now() - started;
    essentialProgramsReady = true;
    invalidate();
  })();

  return {
    setActive(next) {
      if (active === next) return;
      active = next;
      controls.enabled = active;
      if (active) measure(host.getBoundingClientRect());
      onVisibility();
    },
    focus,
    zoom(factor) {
      props().onManualNavigation?.();
      selectionManuallyNavigated = true;
      pendingVisibilityCheck = false;
      const direction = Math.sign(factor - 1);
      const base =
        transition?.kind === "zoom" && direction === buttonZoomDirection
          ? transition.to
          : undefined;
      buttonZoomDirection = direction;
      const next = base ? { position: base.position.clone(), target: base.target.clone() } : pose();
      scratch.subVectors(next.position, next.target);
      scratch.setLength(
        Math.max(
          distanceLimits().min,
          Math.min(distanceLimits().max, scratch.length() / Math.max(0.1, factor)),
        ),
      );
      next.position.copy(next.target).add(scratch);
      animate(next, MOVEMENT.zoomMs, "zoom");
    },
    pan(dx, dy) {
      props().onManualNavigation?.();
      selectionManuallyNavigated = true;
      cancelTransition();
      const range = camera.position.distanceTo(controls.target) * 0.08;
      // Ground projections of screen right/down stay intuitive after any orbit.
      const m = camera.matrixWorld.elements;
      scratch
        .set(m[0], 0, m[2])
        .normalize()
        .multiplyScalar(dx * range);
      scratch2
        .set(camera.position.x - controls.target.x, 0, camera.position.z - controls.target.z)
        .normalize()
        .multiplyScalar(dy * range);
      scratch.add(scratch2);
      camera.position.add(scratch);
      controls.target.add(scratch);
      controls.update();
      clampTarget();
      invalidate();
    },
    rotate(direction) {
      props().onManualNavigation?.();
      selectionManuallyNavigated = true;
      pendingVisibilityCheck = false;
      if (!controls.enableRotate) return;
      props().onManualOrientation?.();
      const base = transition?.kind === "rotate" ? transition.to : undefined;
      const next = base ? { position: base.position.clone(), target: base.target.clone() } : pose();
      scratch.subVectors(next.position, next.target).applyAxisAngle(up, (direction * Math.PI) / 8);
      next.position.copy(next.target).add(scratch);
      animate(next, MOVEMENT.zoomMs, "rotate");
    },
    frameWalkingPath(path) {
      if (path.length < 2) return;
      const bounds = polygonBounds(path);
      const center: Point = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
      const direction = camera.position.clone().sub(controls.target).normalize();
      animate(
        freeRegionPose(
          center,
          0,
          props().view,
          {
            width: Math.max(15, bounds.maxX - bounds.minX) * 1.42,
            depth: Math.max(15, bounds.maxY - bounds.minY) * 1.42,
            height: 2,
          },
          direction,
        ),
        360,
      );
    },
    followWalkingPoint(point) {
      if (
        activePointers.size ||
        Math.hypot(point[0] - controls.target.x, point[1] - controls.target.z) < 0.38
      )
        return;
      selectionManuallyNavigated = true;
      pendingVisibilityCheck = false;
      const next = pose();
      rebasePoseTarget(next, point);
      animate(next, 300);
    },
    setWalkingOverlay(overlay) {
      if (!overlay) {
        walkingLayer?.dispose();
        walkingLayer = null;
        delete host.dataset.walkingMarker;
        delete host.dataset.walkingMotion;
      } else {
        walkingLayer ??= createWalkingLayer(scene, walkingGround);
        walkingLayer.set(overlay);
      }
      invalidate();
    },
    getTarget: () => {
      const t = returnPose?.target ?? controls.target;
      return [t.x, t.z];
    },
    captureCamera: () => ({
      kind: "3d",
      position: (returnPose?.position ?? camera.position).toArray() as [number, number, number],
      target: (returnPose?.target ?? controls.target).toArray() as [number, number, number],
    }),
    focusLandmark,
    restoreOverview: () => focus(),
    restoreCommercial: focusCommercial,
    update,
    dispose() {
      disposed = true;
      wakeWork();
      diag.active = false;
      diag.contextCount = 0;
      observer.disconnect();
      if (scheduled) cancelAnimationFrame(scheduled);
      diag.activeLoops = 0;
      diag.activeContexts = 0;
      window.clearTimeout(optionalTask);
      window.clearTimeout(contextTask);
      removeListeners();
      releaseArrival();
      controls.dispose();
      softwareMaterials.dispose();
      vegetation?.dispose();
      photoPavilionSetting?.dispose();
      contextVegetation?.dispose();
      lotGrass?.dispose();
      urban?.dispose();
      permanentPark?.dispose();
      contextShadows?.dispose();
      parkDetails?.dispose();
      solarShadows.dispose();
      walkingLayer?.dispose();
      terrain.dispose();
      sunShadows.dispose();
      daylightBackground.dispose();
      landscape.dispose();
      disposeSky();
      environmentResource?.dispose();
      surfaces.dispose();
      for (const resource of resources) resource.dispose();
      architecture.dispose();
      arvoredo.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      // Retain only a resource-free terminal count for cleanup assertions.
      diag.project = () => null;
      diag.loseContext = () => {};
      diag.setReferencePose = () => {};
      diag.resetSamples = () => {};
      diag.transforms = () => [];
      diag.pickAt = () => null;
      performance.mark("indumoveis-map:renderer-disposed");
    },
  };
}
