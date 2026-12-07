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

export const EAST_WALK_BENCH = { ground: -0.07, width: 0.37, length: 1.02 } as const;

// Seat spacing is estimated from the aerial view. The offsets face either
// gravel path and leave both path widths clear all along the garden.
export const EAST_WALK_BENCHES: readonly { center: Point; facing: 1 | -1 }[] = [
  { center: [168.76, 72.1], facing: 1 },
  { center: [168.66, 75.5], facing: -1 },
  { center: [168.57, 78.6], facing: 1 },
  { center: [168.46, 82.0], facing: -1 },
  { center: [168.36, 85.1], facing: 1 },
];

// Thin stone courses follow the inside of the gravel lanes, leaving the full
// walking width and the two transfers to the cross streets free.
export const EAST_WALK_STONE_EDGES = [168.25, 169.53].flatMap((left) =>
  Array.from({ length: 49 }, (_, i) => {
    const z = 67.25 + i * 0.415;
    const end = z + 0.395;
    return [at(left, z), at(left + 0.09, z), at(left + 0.09, end), at(left, end)];
  }),
);

const rect = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];

// A solid head line and crisp dividers leave the front of each bay open to
// the avenue. The break between the rows continues the pedestrian axis.
const parkingRows = [
  { start: 154.1, marks: 10 },
  { start: 172.8, marks: 6 },
];
const pitch = 1.25;
const lineWidth = 0.082;
const head = 94.54;
const mouth = 96.74;
const endOf = ({ start, marks }: (typeof parkingRows)[number]) =>
  start + (marks - 1) * pitch + lineWidth;
export const EAST_AVENUE_PARKING_MARKS: Point[][] = parkingRows.flatMap(({ start, marks }) =>
  Array.from({ length: marks }, (_, i) => {
    const x = start + i * pitch;
    return [
      [x, head],
      [x + lineWidth, head],
      [x + lineWidth + 0.14, mouth],
      [x + 0.14, mouth],
    ] satisfies Point[];
  }),
);
export const EAST_AVENUE_PARKING_PAINT = [
  ...EAST_AVENUE_PARKING_MARKS,
  ...parkingRows.map((row) => rect(row.start, head - 0.075, endOf(row), head)),
];
export const EAST_AVENUE_PARKING_APRONS = parkingRows.map((row) =>
  rect(row.start - 0.22, 94.34, endOf(row) + 0.34, 97.05),
);
export const EAST_AVENUE_LABEL_Z = 97.28;
export const EAST_AVENUE_CURB_STONES = parkingRows.flatMap((row) =>
  Array.from({ length: (row.marks - 1) * 2 + 1 }, (_, i) => {
    const x = row.start + i * (pitch / 2);
    const z = 94.01 + 0.0045 * (x - 154.1);
    return rect(x - 0.29, z - 0.115, x + 0.29, z + 0.02);
  }),
);
