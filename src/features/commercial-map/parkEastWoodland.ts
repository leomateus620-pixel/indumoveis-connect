import type { Point } from "./data/territory";

export const PARK_EAST_WOODLAND_REFERENCE = "Esri World Imagery / Vantor Vivid, 16/11/2024";

type Grove = {
  id: string;
  seed: number;
  targetCount: number;
  radius: readonly [number, number];
  height: readonly [number, number];
  polygon: readonly Point[];
};
type Crown = { id: string; world: Point; radius: number; height: number };
type EastWoodland = {
  id: string;
  interior: Point;
  note: string;
  groves: readonly Grove[];
  crowns: readonly Crown[];
};

/** A2 road holes define the outer envelopes. The smaller outlines are
 * digitized canopy patches in scene units from the registered Esri image.
 * Heights and the extent of the overlapping crowns are visual estimates. */
export const PARK_EAST_WOODLAND: readonly EastWoodland[] = [
  {
    id: "east-a",
    interior: [160, 78],
    note: "Bosquetes separados no alinhamento cultural, com gramado entre as copas e o passeio.",
    groves: [
      {
        id: "cultural-edge",
        seed: 50271,
        targetCount: 4,
        radius: [1.55, 2.35],
        height: [3.7, 5.6],
        polygon: [
          [155.7, 68.0],
          [160.1, 67.6],
          [163.1, 70.0],
          [161.6, 74.0],
          [159.3, 77.5],
          [156.7, 75.9],
          [155.6, 72.0],
        ],
      },
      {
        id: "south-cluster",
        seed: 52793,
        targetCount: 3,
        radius: [1.7, 2.5],
        height: [4.0, 5.8],
        polygon: [
          [156.2, 79.7],
          [158.5, 79.0],
          [161.8, 82.2],
          [160.5, 86.3],
          [156.3, 87.2],
          [154.4, 83.8],
        ],
      },
    ],
    crowns: [{ id: "lawn-edge", world: [161.8, 80.7], radius: 1.65, height: 4.45 }],
  },
  {
    id: "east-b",
    interior: [177, 78],
    note: "Dois grupos alongados na quadra entre o Passeio Setor Leste e a Rua La Paz.",
    groves: [
      {
        id: "north-cluster",
        seed: 83751,
        targetCount: 4,
        radius: [1.65, 2.4],
        height: [4.0, 5.9],
        polygon: [
          [173.0, 68.1],
          [177.4, 67.7],
          [181.5, 69.3],
          [181.4, 73.5],
          [179.0, 75.8],
          [174.0, 75.0],
          [172.0, 71.5],
        ],
      },
      {
        id: "south-cluster",
        seed: 87511,
        targetCount: 4,
        radius: [1.8, 2.55],
        height: [4.3, 6.1],
        polygon: [
          [173.1, 81.0],
          [178.1, 80.3],
          [181.5, 81.9],
          [180.2, 86.3],
          [174.4, 86.8],
          [172.1, 85.0],
        ],
      },
    ],
    crowns: [{ id: "walk-edge", world: [173.7, 77.4], radius: 1.8, height: 4.8 }],
  },
  {
    id: "east-c",
    interior: [208, 61],
    note: "Maciço com faixas descontínuas, copas maduras no interior e clareira na concavidade da via.",
    groves: [
      {
        id: "curve-tip",
        seed: 72101,
        targetCount: 9,
        radius: [2.15, 3.4],
        height: [5.6, 8.25],
        polygon: [
          [186.3, 27.9],
          [190.8, 29.6],
          [194.7, 33.0],
          [193.4, 38.2],
          [191.9, 43.9],
          [193.4, 48.3],
          [187.2, 50.5],
          [186.1, 44.9],
        ],
      },
      {
        id: "west-shoulder",
        seed: 70947,
        targetCount: 8,
        radius: [2.25, 3.45],
        height: [5.2, 8.45],
        polygon: [
          [186.2, 49.9],
          [189.5, 46.8],
          [194.4, 49.5],
          [194.6, 54.1],
          [192.4, 58.5],
          [192.9, 63.1],
          [187.4, 66.6],
          [185.9, 61.9],
        ],
      },
      {
        id: "central-grove",
        seed: 75869,
        targetCount: 16,
        radius: [2.35, 3.9],
        height: [6.2, 8.55],
        polygon: [
          [195.8, 51.4],
          [198.5, 47.2],
          [205.5, 46.6],
          [209.8, 48.7],
          [217.0, 47.5],
          [221.1, 50.6],
          [221.6, 53.9],
          [217.9, 56.5],
          [213.0, 56.8],
          [211.9, 61.6],
          [207.1, 65.2],
          [202.6, 63.6],
          [199.5, 59.9],
          [196.0, 59.5],
        ],
      },
      {
        id: "outer-shoulder",
        seed: 76351,
        targetCount: 5,
        radius: [2.2, 3.45],
        height: [5.1, 7.7],
        polygon: [
          [223.5, 54.4],
          [227.9, 51.8],
          [232.8, 54.1],
          [235.0, 58.5],
          [232.5, 62.2],
          [228.9, 62.5],
          [224.7, 59.9],
        ],
      },
      {
        id: "west-band",
        seed: 79357,
        targetCount: 11,
        radius: [2.05, 3.35],
        height: [5.1, 7.65],
        polygon: [
          [187.9, 65.1],
          [193.1, 63.9],
          [195.2, 67.3],
          [193.2, 72.7],
          [194.5, 77.9],
          [192.9, 81.5],
          [194.2, 87.2],
          [190.7, 91.4],
          [186.3, 92.4],
          [185.8, 86.2],
          [187.8, 78.9],
          [187.2, 74.0],
        ],
      },
      {
        id: "central-band",
        seed: 79433,
        targetCount: 12,
        radius: [2.2, 3.55],
        height: [5.5, 8.1],
        polygon: [
          [196.9, 64.4],
          [201.0, 63.6],
          [206.8, 66.0],
          [206.5, 70.4],
          [205.1, 74.8],
          [206.7, 78.1],
          [205.6, 83.5],
          [207.0, 88.0],
          [202.8, 92.2],
          [198.2, 91.9],
          [196.6, 87.6],
          [198.9, 81.2],
          [196.9, 76.0],
          [197.7, 71.6],
        ],
      },
      {
        id: "east-band",
        seed: 84167,
        targetCount: 19,
        radius: [2.2, 3.7],
        height: [5.3, 8.2],
        polygon: [
          [209.1, 66.4],
          [214.0, 63.4],
          [218.5, 65.3],
          [221.5, 63.5],
          [229.4, 64.3],
          [233.7, 62.5],
          [236.4, 66.0],
          [234.0, 74.3],
          [231.0, 75.9],
          [231.0, 79.9],
          [228.1, 84.1],
          [225.2, 84.8],
          [223.4, 91.1],
          [220.4, 90.6],
          [220.3, 84.8],
          [223.2, 80.3],
          [221.3, 76.2],
          [217.0, 78.1],
          [217.9, 82.5],
          [214.5, 86.4],
          [210.5, 86.7],
          [209.3, 82.8],
          [210.9, 75.8],
          [209.3, 71.9],
        ],
      },
      {
        id: "south-edge",
        seed: 89363,
        targetCount: 10,
        radius: [1.75, 2.8],
        height: [4.0, 6.4],
        polygon: [
          [186.2, 89.5],
          [191.3, 87.1],
          [195.3, 91.4],
          [199.0, 89.5],
          [203.8, 91.9],
          [208.9, 91.3],
          [212.9, 88.2],
          [217.4, 90.2],
          [223.7, 86.9],
          [228.3, 86.4],
          [230.1, 90.5],
          [228.0, 94.0],
          [216.4, 93.4],
          [204.4, 94.4],
          [195.0, 93.7],
          [186.6, 93.4],
        ],
      },
    ],
    crowns: [
      { id: "curve-crown", world: [190.1, 34.4], radius: 3.3, height: 7.95 },
      { id: "clearing-edge", world: [201.2, 43.2], radius: 2.55, height: 5.9 },
      { id: "service-edge", world: [228.5, 56.8], radius: 3.65, height: 7.8 },
    ],
  },
  {
    id: "east-south-verge",
    interior: [166, 92],
    note: "Dois grupos de copas estreitas no canteiro da Avenida dos Imigrantes, com abertura no eixo do passeio.",
    groves: [
      {
        id: "west-group",
        seed: 22043,
        targetCount: 4,
        radius: [0.88, 1.18],
        height: [3.2, 4.25],
        polygon: [
          [156.8, 91.85],
          [158.6, 91.48],
          [161.95, 91.56],
          [164.5, 91.75],
          [164.45, 92.13],
          [162.0, 92.49],
          [158.5, 92.28],
        ],
      },
      {
        id: "east-group",
        seed: 22079,
        targetCount: 5,
        radius: [0.9, 1.21],
        height: [3.3, 4.5],
        polygon: [
          [171.9, 91.87],
          [174.0, 91.58],
          [177.0, 91.61],
          [179.75, 91.95],
          [179.05, 92.42],
          [176.65, 92.5],
          [173.0, 92.34],
        ],
      },
    ],
    crowns: [{ id: "avenue-crown", world: [164.2, 92], radius: 1.14, height: 4.1 }],
  },
];

export const PARK_EAST_WOODLAND_CLEARINGS: readonly {
  id: string;
  polygon: readonly Point[];
  source: string;
}[] = [
  {
    id: "east-a-cultural-lawn",
    polygon: [
      [164.9, 76.6],
      [167.0, 76.8],
      [166.9, 82.6],
      [165.2, 83.6],
      [164.5, 80.7],
    ],
    source: PARK_EAST_WOODLAND_REFERENCE,
  },
  {
    id: "east-b-crossing-lawn",
    polygon: [
      [178.0, 76.8],
      [182.2, 75.7],
      [183.1, 77.1],
      [182.5, 79.8],
      [178.9, 80.4],
    ],
    source: PARK_EAST_WOODLAND_REFERENCE,
  },
  {
    id: "east-south-verge-walk-axis",
    polygon: [
      [166.65, 89.65],
      [170.15, 89.65],
      [170.0, 94.35],
      [166.5, 94.35],
    ],
    source: "Topologia viária A2 / alinhamento do Passeio Setor Leste",
  },
  {
    id: "east-c-arena-curve-lawn",
    polygon: [
      [204.3, 37.7],
      [208.6, 39.0],
      [214.8, 43.0],
      [219.9, 46.7],
      [218.2, 48.6],
      [211.6, 46.9],
      [206.6, 46.1],
      [205.1, 43.7],
    ],
    source: PARK_EAST_WOODLAND_REFERENCE,
  },
  {
    id: "east-c-west-opening",
    polygon: [
      [195.2, 69.3],
      [196.3, 69.0],
      [196.2, 74.8],
      [195.8, 79.1],
      [196.1, 84.3],
      [195.4, 87.0],
      [194.3, 85.6],
      [194.5, 78.3],
    ],
    source: PARK_EAST_WOODLAND_REFERENCE,
  },
  {
    id: "east-c-central-opening",
    polygon: [
      [207.3, 71.9],
      [208.5, 71.4],
      [208.9, 76.1],
      [208.2, 80.4],
      [208.9, 86.4],
      [207.8, 88.6],
      [206.8, 86.1],
      [206.9, 79.8],
    ],
    source: PARK_EAST_WOODLAND_REFERENCE,
  },
];
