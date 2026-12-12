import * as THREE from "three";

type Vertex = [number, number, number];
type Knot = [x: number, y: number, z: number, radius: number];

/** A continuous, tapered bark surface following each individually drawn fork. */
export function timberPath(knots: Knot[], sides: number, furrow: number) {
  const path = new THREE.CatmullRomCurve3(knots.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const segments = (knots.length - 1) * 4;
  const frames = path.computeFrenetFrames(segments, false);
  const positions = [],
    uvs = [],
    indices = [];
  const length = path.getLength();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const center = path.getPointAt(t);
    const k = path.getUtoTmapping(t, 0) * (knots.length - 1);
    const radius = THREE.MathUtils.lerp(knots[Math.floor(k)][3], knots[Math.ceil(k)][3], k % 1);
    for (let side = 0; side <= sides; side++) {
      const a = ((side % sides) * Math.PI * 2) / sides;
      const ridge =
        1 + furrow * (0.65 * Math.cos(a * 5 + t * 1.6) + 0.35 * Math.sin(a * 9 - t * 3));
      const point = center
        .clone()
        .addScaledVector(frames.normals[i], Math.cos(a) * radius * ridge)
        .addScaledVector(frames.binormals[i], Math.sin(a) * radius * ridge);
      positions.push(...point.toArray());
      uvs.push((side / sides) * Math.max(1, Math.round(knots[0][3] * 9)), (t * length) / 1.4);
      if (i && side) {
        const d = i * (sides + 1) + side;
        const c = d - 1,
          b = d - sides - 1,
          a = b - 1;
        indices.push(a, b, c, c, b, d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  // A UV seam need not be a crease in the physical bark.
  const normals = geometry.getAttribute("normal");
  const n = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const a = i * (sides + 1),
      b = a + sides;
    n.set(
      normals.getX(a) + normals.getX(b),
      normals.getY(a) + normals.getY(b),
      normals.getZ(a) + normals.getZ(b),
    ).normalize();
    normals.setXYZ(a, n.x, n.y, n.z);
    normals.setXYZ(b, n.x, n.y, n.z);
  }
  return geometry;
}

export function barkTexture() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let v = 0; v < size; v++)
    for (let u = 0; u < size; u++) {
      const t = (u * Math.PI * 2) / size,
        s = (v * Math.PI * 2) / size;
      const phase = t + 0.047 * Math.sin(s * 2 + t * 3) + 0.021 * Math.cos(7 * t - s * 4);
      const fold =
        0.36 * Math.sin(phase * 9 + Math.sin(s) * 1.1) +
        0.32 * Math.sin(phase * 17 - Math.cos(s * 2)) +
        0.28 * Math.sin(phase * 25 + s);
      const fissure = Math.max(0, Math.sin(phase * 18 + s + fold * 2.6)) ** 5;
      const patina = Math.max(0, Math.sin(t * 3 + s * 2 + fold) + Math.cos(s * 5 - t * 4) - 0.7);
      const grain = (((u * 83) ^ (v * 43) ^ (u * v * 17)) & 15) - 8;
      const shade = Math.round(183 + 42 * fold + grain * 1.6 - 39 * fissure + patina * 19);
      pixels.set(
        [Math.min(255, shade + 6), Math.min(255, shade + 1), Math.min(255, shade - 9), 255],
        (u + v * size) * 4,
      );
    }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.name = "arvoredo-longitudinal-bark";
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export type ArvoredoPlantingKit = {
  branch(knots: Knot[], sides?: number, furrow?: number, tint?: string): void;
  crown(center: Vertex, spread: Vertex, seed: number, tones: readonly string[]): void;
  frond(start: Vertex, angle: number, length: number, tone: string, palm: boolean): void;
};

export function plantArvoredo(
  { branch, crown, frond }: ArvoredoPlantingKit,
  ground: number,
  root: readonly [number, number],
) {
  const sunlit = ["#61833b", "#7e9d4c", "#9fb55a", "#53783c"];
  const forest = ["#3a5828", "#4f6a32", "#668039", "#50622b"];
  const [x, z] = root;
  // IMG_1770 and IMG_1773. The foot is on the right of the street view.
  // Its low, leftward sweep bifurcates before both leaders rise.
  branch(
    [
      [x, ground - 0.15, z, 0.51],
      [x - 0.02, 0.4, z + 0.48, 0.46],
      [x + 0.15, 0.61, z + 1.27, 0.33],
      [x + 0.06, 0.88, z + 2.14, 0.27],
      [x - 0.22, 1.83, z + 3.17, 0.21],
      [x - 0.48, 2.64, z + 3.96, 0.14],
      [x - 0.91, 3.12, z + 4.84, 0.074],
      [x - 1.12, 4.67, z + 5.43, 0.025],
    ],
    16,
    0.145,
  );
  branch(
    [
      [x + 0.05, 0.52, z + 1.04, 0.34],
      [x - 0.19, 1.19, z + 1.52, 0.28],
      [x - 0.66, 2.44, z + 1.93, 0.205],
      [x - 0.79, 3.75, z + 2.27, 0.16],
      [x - 1.1, 5.19, z + 2.78, 0.098],
      [x - 1.81, 6.7, z + 3.2, 0.026],
    ],
    14,
    0.125,
  );
  branch([
    [x - 0.33, 2.08, z + 3.38, 0.14],
    [x + 0.44, 2.85, z + 4.14, 0.1],
    [x + 1.0, 3.72, z + 4.89, 0.05],
    [x + 1.16, 4.45, z + 5.81, 0.016],
  ]);
  branch([
    [x - 0.76, 3.1, z + 2.04, 0.13],
    [x - 1.73, 4.07, z + 1.96, 0.083],
    [x - 2.26, 5.63, z + 1.22, 0.023],
  ]);
  branch([
    [x - 0.79, 3.75, z + 2.27, 0.113],
    [x + 0.08, 5.02, z + 2.19, 0.071],
    [x + 0.93, 6.18, z + 1.6, 0.023],
  ]);
  for (const [dx, dz] of [
    [-0.82, -0.84],
    [0.56, -0.61],
    [-0.51, 0.68],
    [0.6, 0.25],
  ])
    branch(
      [
        [x, ground + 0.12, z + 0.17, 0.28],
        [x + dx * 0.64, ground + 0.045, z + dz * 0.65, 0.115],
        [x + dx, ground - 0.05, z + dz, 0.027],
      ],
      9,
      0.13,
    );

  const leaningTips: Vertex[] = [
    [-1.1, 4.67, 5.43],
    [1.16, 4.45, 5.81],
    [-1.81, 6.7, 3.2],
    [-2.26, 5.63, 1.22],
    [0.93, 6.18, 1.6],
  ];
  for (const [i, [dx, y, dz]] of leaningTips.entries())
    crown([x + dx, y, z + dz], [1.38 + (i % 2) * 0.35, 0.63, 1.38], 20 + i, sunlit);

  // Individual trunks establish an irregular high canopy, leaving a clear
  // sightline to the sign and preserving vertical clearance over the roof.
  const trees = [
    [61.94, 27.71, 7.03, 0.24, 1.57],
    [59.97, 29.37, 6.25, 0.17, 1.22],
    [61.73, 32.05, 6.65, 0.19, 1.39],
    [58.25, 35.92, 7.65, 0.28, 1.81],
    [58.35, 39.18, 6.94, 0.17, 1.44],
    [60.86, 42.48, 7.56, 0.26, 1.61],
    [58.05, 44.79, 6.91, 0.24, 1.64],
    [61.14, 46.75, 7.08, 0.24, 1.74],
    [59.28, 49.53, 6.13, 0.21, 1.57],
    [62.11, 49.89, 6.98, 0.2, 1.48],
  ];
  for (const [i, [px, pz, h, r, s]] of trees.entries()) {
    const lean = i % 2 ? 0.41 : -0.44;
    const joints: Knot[] = [
      [px, ground - 0.07, pz, r * 1.4],
      [px + lean * 0.25, 0.65, pz, r],
      [px - lean * 0.13, h * 0.47, pz + lean * 0.6, r * 0.76],
      [px + lean, h * 0.73, pz + lean * 0.31, r * 0.51],
      [px + lean, h, pz + lean, r * 0.17],
    ];
    branch(joints, 9, 0.1, i % 2 ? "#d2ba98" : "#978474");
    for (let j = 0; j < 4; j++) {
      const angle = (j + 0.4 + i * 0.3) * 1.571;
      const ex = px + lean + Math.cos(angle) * s;
      const ez = pz + lean + Math.sin(angle) * s;
      const top = h + (j - 2) * 0.41;
      branch(
        [
          joints[j < 2 ? 2 : 3],
          [(px + ex) / 2, top - 1.05, (pz + ez) / 2, r * 0.36],
          [ex, top, ez, 0.024],
        ],
        6,
        0.085,
      );
      crown([ex, top, ez], [s * 0.82, 0.68, s * 0.74], i * 7 + j, i % 3 ? forest : sunlit);
    }
  }
  const palms = [
    [57.1, 28.51, 3.18],
    [58.3, 28.32, 4.5],
    [58.12, 28.91, 3.67],
    [59.8, 31.35, 5.1],
    [60.18, 31.53, 4.32],
    [60.4, 31.06, 3.8],
    [60.65, 31.54, 2.44],
    [58.13, 34.64, 3.38],
    [57.7, 34.92, 2.53],
    [57.05, 43.81, 3.34],
  ];
  for (const [i, [px, pz, h]] of palms.entries()) {
    const bend = 0.36 * Math.cos(i * 1.7);
    const top: Vertex = [px + bend, h, pz - bend * 0.5];
    branch(
      [
        [px, ground, pz, 0.078],
        [px + bend * 0.23, h * 0.5, pz, 0.061],
        [...top, 0.069],
      ],
      8,
      0.02,
      "#b7aa87",
    );
    for (let j = 0; j < 8; j++)
      frond(
        top,
        j * 0.785 + i * 0.55,
        (1.09 + (j % 3) * 0.19) * Math.min(1, h / 3),
        forest[j % 4],
        true,
      );
  }
  for (const [px, pz, r] of [
    [56.73, 29.73, 0.62],
    [57.44, 33.93, 0.62],
    [60.6, 38.69, 0.48],
    [56.55, 45.03, 0.44],
    [61.29, 47.14, 0.46],
  ]) {
    for (let i = 0; i < 11; i++)
      frond([px, ground + 0.15, pz], i * 2.4, r * (0.8 + (i % 4) * 0.25), sunlit[i % 4], false);
  }
}
