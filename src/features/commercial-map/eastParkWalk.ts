import type { Point } from "./data/territory";

export const EAST_WALK_ID = "east-garden-gravel";

const north = 66.8;
const south = 88.2;
const at = (x: number, z: number): Point => [x - (0.68 * (z - north)) / (south - north), z];

const lane = (side: string, left: number, right: number) => {
  const middle = (left + right) / 2;
  return {
    side,
    polygon: [at(left, north), at(right, north), at(right, south), at(left, south)],
    axis: [at(middle, north), at(middle, south)],
  };
};

export const EAST_WALK_GRAVEL = [lane("west", 167.12, 168.25), lane("east", 169.62, 170.75)];

// The two gravel lanes meet the transverse A2 pavement at each end. The
// center and the unused shoulders of the previous slab expose the lawn.
export const EAST_WALK_FORMER_ASPHALT: Point[] = [
  [166.7, 67],
  [171.5, 67],
  [170.8, 87.95],
  [165.95, 87.95],
];
export const EAST_WALK_LAWN: Point[] = [
  at(168.25, 67),
  at(169.62, 67),
  at(169.62, 87.95),
  at(168.25, 87.95),
];

export const EAST_WALK_BENCH = { ground: -0.07, width: 0.32, length: 0.91 } as const;

// Seat spacing is estimated from the aerial view. The offsets face either
// gravel path and leave both path widths clear all along the garden.
export const EAST_WALK_BENCHES: readonly { center: Point; facing: 1 | -1 }[] = [
  { center: [168.76, 72.1], facing: 1 },
  { center: [168.66, 75.5], facing: -1 },
  { center: [168.57, 78.6], facing: 1 },
  { center: [168.46, 82.0], facing: -1 },
  { center: [168.36, 85.1], facing: 1 },
];

// Paint on the north edge of the avenue. The break in front of the paths
// aligns with the clear opening in the planted verge.
export const EAST_AVENUE_PARKING_MARKS: Point[][] = [
  { start: 154.1, marks: 10 },
  { start: 172.8, marks: 6 },
].flatMap(({ start, marks }) =>
  Array.from({ length: marks }, (_, i) => {
    const x = start + i * 1.25;
    return [
      [x, 94.53],
      [x + 0.07, 94.53],
      [x + 0.21, 96.64],
      [x + 0.14, 96.64],
    ] satisfies Point[];
  }),
);
