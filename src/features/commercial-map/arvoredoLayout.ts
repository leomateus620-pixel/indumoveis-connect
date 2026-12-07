import { ENTITIES, type Point } from "./data/territory";
import { polygonBounds } from "./geometry";

export const ARVOREDO_ID = "indumoveis:road:arvoredo";
const registeredWalk = ENTITIES.find(({ id }) => id === ARVOREDO_ID)!;
const { minX, maxX, minY, maxY } = polygonBounds(registeredWalk.polygon);

// The source frame already uses the world axes from the park registration.
// Stations increase away from Rua Brasil. Depth increases inward from Mercosul.
export const ARVOREDO = {
  front: maxX,
  back: minX,
  brasil: minY,
  end: maxY,
  floor: 0.055,
  curb: 0.115,
  ramp: [34.25, 35.88],
  portal: [41.3, 45.27],
  leaningRoot: [62.14, 36.45],
  // A free longitudinal aisle stays between the furniture and inner beds.
  aisle: [63.15, 64.45],
  benches: [
    [26.97, 29.68],
    [29.98, 33.75],
    [37.15, 40.98],
    [45.62, 48.12],
    [48.6, 50.85],
  ],
} as const;

export function isWithinArvoredo([x, z]: Point) {
  return x >= ARVOREDO.back && x <= ARVOREDO.front && z >= ARVOREDO.brasil && z <= ARVOREDO.end;
}

export const ARVOREDO_FOOD_IDS = new Set([
  "indumoveis:support:cafe",
  "indumoveis:support:bar",
  "indumoveis:support:restaurant",
]);
