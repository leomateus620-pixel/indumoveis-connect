import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ARVOREDO } from "./arvoredoLayout";
import { arvoredoFloor } from "./arvoredoPaving";
import { barkTexture, plantArvoredo, timberPath } from "./arvoredoWood";
import type { SurfaceQuality } from "./surfaceMaterials";
import { createLeafAtlas } from "./vegetation";

type XYZ = [number, number, number];

function identification(inkContext?: CanvasRenderingContext2DSettings) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 288;
  const ctx = canvas.getContext("2d", inkContext);
  if (!ctx) return null;
  ctx.scale(0.75, 0.75);
  ctx.fillStyle = "#764b4c";
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "#f5efe2";
  ctx.textAlign = "center";
  ctx.font = "italic bold 40px Arial, sans-serif";
  ctx.fillText("CALÇADA DO", 256, 100);
  ctx.font = "italic bold 106px Arial, sans-serif";
  ctx.fillText("Arvoredo", 256, 201);
  ctx.fillStyle = "#dfe5d8";
  ctx.fillRect(0, 256, 512, 128);
  ctx.fillStyle = "#4d895e";
  ctx.fillRect(0, 256, 512, 77);
  ctx.font = "bold 19px Arial, sans-serif";
  ctx.fillStyle = "#f6f7eb";
  ctx.fillText("Identificação Arbórea", 256, 287);
  ctx.font = "bold 24px Arial, sans-serif";
  ctx.fillText("Parque de Exposições", 256, 319);
  ctx.font = "18px Arial, sans-serif";
  ctx.fillStyle = "#3d6951";
  ctx.fillText("Alfredo L. Carlson", 256, 353);
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = "arvoredo-permanent-identification";
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createArvoredo(inkContext?: CanvasRenderingContext2DSettings) {
  const { front, brasil, end, floor, curb, ramp, portal, benches, leaningRoot } = ARVOREDO;
  const group = new THREE.Group();
  group.name = "indumoveis-calcada-do-arvoredo";
  const sign = identification(inkContext);
  const bark = barkTexture();
  const leaves = createLeafAtlas();
  const solid = (roughness = 0.91) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  const boards = new THREE.MeshStandardMaterial({ map: sign, roughness: 0.89 });
  const timber = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: bark,
    bumpMap: bark,
    bumpScale: 0.012,
    roughness: 0.97,
  });
  const foliage = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: leaves,
    alphaTest: 0.33,
    side: THREE.DoubleSide,
  });
  const green = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const milk = new THREE.MeshStandardMaterial({
    color: "#f2eee3",
    roughness: 0.44,
    emissive: "#e6dfc9",
    emissiveIntensity: 0.12,
  });
  // Round the light response of the sprays. A two-sided quad facing away
  // from the sun still transmits a small part of the light through the blade.
  foliage.emissive.set("#34451d");
  foliage.emissiveIntensity = 0.33;
  const ground = solid();
  ground.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 curbPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ncurbPoint=position;",
      );
    shader.fragmentShader =
      "varying vec3 curbPoint;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      float station=curbPoint.x+curbPoint.z;
      float wear=sin(station*5.2)+sin(station*30.4+curbPoint.y*31.)*.53;
      float chips=smoothstep(.9,1.52,wear)*(1.-smoothstep(.02,.135,curbPoint.y));
      diffuseColor.rgb*=1.-chips*.38;`,
      );
  };
  ground.customProgramCacheKey = () => "arvoredo-lime-v1";
  const furniture = solid(0.82);
  const fine = new THREE.Group();
  fine.name = "arvoredo-close-relief";
  group.add(fine);
  const styles = {
    earth: { material: ground, casts: false },
    built: { material: furniture, casts: true },
    fine: { material: furniture, casts: false },
    trunk: { material: timber, casts: true },
    canopy: { material: foliage, casts: true },
    sprays: { material: foliage, casts: false },
    fronds: { material: green, casts: true },
    globe: { material: milk, casts: false },
    board: { material: boards, casts: false },
  };
  type Family = keyof typeof styles;
  const batches = new Map<Family, THREE.BufferGeometry[]>();
  const geometry = new Set<THREE.BufferGeometry>();
  function add(family: Family, object: THREE.BufferGeometry, shade = "#ffffff") {
    const color = new THREE.Color(shade);
    const colors = new Float32Array(object.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    object.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const list = batches.get(family) ?? [];
    list.push(object);
    batches.set(family, list);
  }
  const block = (family: Family, p: XYZ, size: XYZ, color: string) =>
    add(family, new THREE.BoxGeometry(...size).translate(...p), color);
  const vertical = new THREE.Vector3(0, 1, 0);
  function member(family: Family, a: XYZ, b: XYZ, depth: number, tint: string, round = false) {
    const start = new THREE.Vector3(...a),
      finish = new THREE.Vector3(...b);
    const axis = finish.clone().sub(start);
    const shape = round
      ? new THREE.CylinderGeometry(depth * 0.48, depth * 0.52, axis.length(), 10)
      : new THREE.BoxGeometry(depth, axis.length(), depth);
    const q = new THREE.Quaternion().setFromUnitVectors(vertical, axis.normalize());
    add(family, shape.applyQuaternion(q).translate(...start.lerp(finish, 0.5).toArray()), tint);
  }
  // Palm blades, paving and canopy folds are already in world coordinates.
  // Pack each family once instead of constructing and merging thousands of quads.
  type Faces = { points: number[]; indices: number[]; colors: number[]; uv: number[] };
  const faces = new Map<Family, Faces>();
  const pigment = new THREE.Color();
  function face(family: Family, a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: string) {
    let data = faces.get(family);
    if (!data) {
      data = { points: [], indices: [], colors: [], uv: [] };
      faces.set(family, data);
    }
    const i = data.points.length / 3;
    data.points.push(...a, ...b, ...c, ...d);
    data.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    data.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    pigment.set(color);
    for (let k = 0; k < 4; k++) data.colors.push(pigment.r, pigment.g, pigment.b);
  }
  const curbPath: [number, number][] = [
    [56.06, brasil + 0.14],
    [front - 0.72, brasil + 0.14],
    [front - 0.37, brasil + 0.21],
    [front - 0.16, brasil + 0.38],
    [front - 0.067, brasil + 0.65],
    [front - 0.067, ramp[0] - 0.27],
    [front - 0.067, ramp[0]],
    [front - 0.067, ramp[1]],
    [front - 0.067, ramp[1] + 0.27],
    [front - 0.067, end - 0.47],
    [front - 0.2, end - 0.19],
    [front - 0.53, end - 0.14],
  ];
  for (let i = 1; i < curbPath.length; i++) {
    if (i === 7) continue;
    const a = curbPath[i - 1],
      b = curbPath[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const curbHeight = (z: number) => (z === ramp[0] || z === ramp[1] ? 0.007 : curb);
    const inner = (j: number): [number, number] => {
      const p = curbPath[j];
      const prev = curbPath[Math.max(j - 1, 0)],
        next = curbPath[Math.min(j + 1, curbPath.length - 1)];
      const length = Math.hypot(next[0] - prev[0], next[1] - prev[1]);
      return [
        p[0] - ((next[1] - prev[1]) * 0.147) / length,
        p[1] + ((next[0] - prev[0]) * 0.147) / length,
      ];
    };
    const [ix, iz] = inner(i - 1),
      [jx, jz] = inner(i);
    // Tilted white concrete rises from the road and overlaps the deck edge
    // only as a solid nosing. The ramp retains its walkable textured surface.
    const yA = arvoredoFloor(...a),
      yB = arvoredoFloor(...b);
    const ha = yA + curbHeight(a[1]) * 0.48,
      hb = yB + curbHeight(b[1]) * 0.48;
    const lowerA: XYZ = [
      a[0] + ((b[1] - a[1]) * 0.064) / length,
      -0.03,
      a[1] - ((b[0] - a[0]) * 0.064) / length,
    ];
    const lowerB: XYZ = [
      b[0] + ((b[1] - a[1]) * 0.064) / length,
      -0.03,
      b[1] - ((b[0] - a[0]) * 0.064) / length,
    ];
    const topA: XYZ = [a[0], ha, a[1]],
      topB: XYZ = [b[0], hb, b[1]];
    face("earth", lowerA, topA, topB, lowerB, "#e8e5d7");
    face("earth", topA, [ix, ha, iz], [jx, hb, jz], topB, "#e1dfd0");
    face("earth", [ix, ha, iz], [ix, yA - 0.04, iz], [jx, yB - 0.04, jz], [jx, hb, jz], "#c9c6b9");
  }
  // Low beds remain behind the aisle. Depth/height vary between tree pits
  // and the broader planted islands visible beside the gastronomic facade.
  const beds = [
    [61.85, 27.8, 1.4, 1.48, 0.115],
    [59.45, 29.25, 2.4, 1.78, 0.14],
    [60.29, 31.75, 1.97, 2.15, 0.13],
    [57.67, 34.51, 1.32, 1.46, 0.14],
    [58.28, 36.08, 1.54, 1.06, 0.19],
    [61.72, 36.78, 2.28, 2.38, 0.116],
    [59.38, 39.48, 2.6, 2.51, 0.15],
    [61.04, 42.66, 1.61, 1.3, 0.22],
    [58.23, 44.35, 1.58, 2.2, 0.29],
    [61.07, 47.13, 1.87, 1.63, 0.16],
    [60.58, 49.53, 3.22, 1.64, 0.14],
  ];
  for (const [i, [x, z, sx, sz, h]] of beds.entries()) {
    const edge = i === 8 ? "#925b47" : "#958a78";
    const thickness = 0.105;
    const y = floor + h / 2;
    for (const offset of [-1, 1]) {
      block("earth", [x + ((sx - thickness) / 2) * offset, y, z], [thickness, h, sz], edge);
      block(
        "earth",
        [x, y, z + ((sz - thickness) / 2) * offset],
        [sx - thickness * 2, h, thickness],
        edge,
      );
    }
    block(
      "earth",
      [x, floor + (h - 0.034) / 2, z],
      [sx - thickness * 2, h - 0.034, sz - thickness * 2],
      i % 3 === 2 ? "#6b643e" : "#6b753d",
    );
  }

  // The longitudinal axis follows the Mercosul curb. A second short run
  // follows the photographed return at Rua Brasil.
  const wood = "#785c47",
    slat = "#93765b",
    framing = "#8d7353";
  function bench(a: number, b: number, origin: number, corner = false) {
    const at = (s: number, y: number, d: number): XYZ =>
      corner ? [s, y + floor, origin + d] : [origin - d, y + floor, s];
    const span = b - a,
      mid = (a + b) / 2;
    const box = (
      family: Family,
      s: number,
      y: number,
      d: number,
      w: number,
      h: number,
      depth: number,
      color: string,
    ) => block(family, at(s, y, d), corner ? [w, h, depth] : [depth, h, w], color);
    const rail = (
      a: XYZ,
      b: XYZ,
      t: number,
      color = wood,
      family: Family = "built",
      round = false,
    ) => member(family, at(...a), at(...b), t, color, round);
    const rim = 0.59,
      rise = 0.2,
      eaves = 1.94;
    for (const t of [a + 0.09, b - 0.09]) {
      box("built", t, 0.045, 0, 0.24, 0.09, 0.24, "#9c9380");
      rail([t, 0.03, 0], [t, 2.3, 0], 0.14, "#b19983", "trunk", true);
      rail([t, 1.96, 0], [t, eaves - 0.04, -rim], 0.038, framing);
      rail([t, 1.96, 0], [t, eaves - 0.04, rim], 0.038, framing);
      rail([t, 2.21, 0], [t, eaves, -rim], 0.012, framing, "fine");
      rail([t, 1.7, -0.02], [t, 1.53, -0.19], 0.024, wood);
      add("globe", new THREE.SphereGeometry(0.1, 12, 8).translate(...at(t, 1.48, -0.192)));
    }
    for (const side of [-1, 1]) {
      const p = at(a - 0.075, eaves, side * rim),
        q = at(b + 0.075, eaves, side * rim);
      const r = at(b + 0.075, eaves + rise, 0),
        s = at(a - 0.075, eaves + rise, 0);
      const pts: [XYZ, XYZ, XYZ, XYZ] = side === 1 ? [q, r, s, p] : [p, s, r, q];
      face("built", ...pts, side === 1 ? "#c98735" : "#df9d3d");
      const underside = pts.map(([x, y, z]): XYZ => [x, y - 0.03, z]).reverse() as typeof pts;
      face("built", ...underside, "#b9823d");
      rail(
        [a - 0.07, eaves - 0.02, side * rim],
        [b + 0.07, eaves - 0.02, side * rim],
        0.045,
        "#a17136",
      );
    }
    for (let i = 0; i < 5; i++)
      box("built", mid, 0.4, -0.29 + i * 0.077, span - 0.1, 0.047, 0.068, i % 2 ? slat : wood);
    const parts = Math.max(3, Math.round(span / 0.78));
    for (let i = 0; i <= parts; i++) {
      const s = a + 0.113 + (i * (span - 0.226)) / parts;
      box("built", s, 0.2, -0.254, 0.069, 0.38, 0.064, wood);
      box("built", s, 0.39, 0.063, 0.073, 0.76, 0.069, wood);
      if (i === parts) continue;
      const e = s + (span - 0.226) / parts;
      rail([s + 0.025, 0.45, 0.063], [e - 0.025, 0.72, 0.063], 0.037);
      rail([s + 0.025, 0.72, 0.065], [e - 0.025, 0.45, 0.065], 0.037, slat);
    }
    box("built", mid, 0.755, 0.063, span - 0.09, 0.054, 0.092, slat);
  }
  for (const [a, b] of benches) bench(a, b, front - 0.88);
  bench(56.24, 60.25, brasil + 0.82, true);
  bench(60.37, 64.26, brasil + 0.82, true);

  const gateX = front - 0.98;
  const log = "#bba087";
  for (const z of portal)
    for (const [dx, dz, height] of [
      [-0.23, -0.12, 2.97],
      [0, 0.13, 3.12],
      [0.13, -0.18, 3.04],
    ])
      member(
        "trunk",
        [gateX + dx, floor - 0.012, z + dz],
        [gateX + dx - 0.025, height, z + dz + 0.025],
        0.21,
        log,
        true,
      );
  for (const [i, h] of [2.23, 2.57, 2.89].entries())
    member(
      "trunk",
      [gateX - 0.07, h, portal[0] - 0.36 + i * 0.018],
      [gateX - 0.08, h + 0.045, portal[1] + 0.42 - i * 0.032],
      0.181,
      log,
      true,
    );
  const gateMid = (portal[0] + portal[1]) / 2;
  // The lateral campaign boards use independent mounts. The photos show the
  // 2026 inserts; the permanent assembly can hold future approved artwork.
  for (const z of [gateMid - 1.35, gateMid + 1.35])
    for (const height of [2.4, 2.88])
      block("fine", [gateX + 0.04, height, z], [0.038, 0.14, 0.048], "#544436");
  block("built", [gateX + 0.107, 2.63, gateMid], [0.065, 0.84, 1.76], "#754d4b");

  const oval: XYZ = [63.03, 1.71, 35.85];
  member(
    "built",
    [oval[0], floor, oval[2] + 0.49],
    [oval[0], 2.08, oval[2] + 0.49],
    0.06,
    "#544d3f",
  );
  member("built", [oval[0], 2.04, oval[2] + 0.5], [oval[0], 2.04, oval[2] - 0.48], 0.04, "#544d3f");
  for (const z of [oval[2] - 0.25, oval[2] + 0.25])
    member("fine", [oval[0], 1.89, z], [oval[0], 2.04, z], 0.016, wood);
  const ovalBody = new THREE.CylinderGeometry(0.44, 0.44, 0.045, 32)
    .rotateZ(-Math.PI / 2)
    .scale(1, 0.49, 1)
    .translate(...oval);
  add("built", ovalBody, "#6e9372");
  if (sign) {
    const plate = (shape: THREE.BufferGeometry, y0: number, y1: number) => {
      const uv = shape.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setY(i, THREE.MathUtils.lerp(y0, y1, uv.getY(i)));
      add("board", shape);
    };
    plate(
      new THREE.PlaneGeometry(1.75, 0.83)
        .rotateY(Math.PI / 2)
        .translate(gateX + 0.141, 2.63, gateMid),
      1 / 3 + 0.003,
      0.999,
    );
    plate(
      new THREE.CircleGeometry(0.435, 32)
        .scale(1, 0.49, 1)
        .rotateY(Math.PI / 2)
        .translate(oval[0] + 0.024, oval[1], oval[2]),
      0.002,
      1 / 3 - 0.003,
    );
  }
  for (const [x, z] of [
    [61.12, 30.17],
    [62.64, 36.5],
    [58.71, 38.28],
    [60.37, 44.89],
  ]) {
    member("built", [x, floor, z], [x - 0.04, 0.65, z], 0.027, "#455749");
    block("built", [x - 0.04, 0.67, z], [0.035, 0.2, 0.15], "#77a743");
    block("fine", [x - 0.02, 0.69, z], [0.007, 0.018, 0.086], "#dce4b0");
  }

  // One alpha-tested atlas, no transparent sorting. Stable coarse sprays
  // cast canopy shadows, while the fine sprays add texture at street level.
  function crown(center: XYZ, spread: XYZ, seed: number, tones: readonly string[]) {
    for (let i = 0; i < 38; i++) {
      const az = i * 2.39996 + seed * 0.891;
      const lift = i / 19 - 1;
      const radius =
        Math.sqrt(1 - lift * lift) * (0.47 + 0.47 * Math.abs(Math.sin(i * 4.19 + seed)));
      const size = (0.21 + Math.abs(Math.sin(i * 8.97 + seed)) * 0.24) * (i % 3 ? 1.0 : 1.47);
      const spray = new THREE.PlaneGeometry(size * 2.0, size * 1.59, 1, 1)
        .rotateX(-0.86 + 0.57 * Math.sin(i * 7.13))
        .rotateY(az)
        .translate(
          center[0] + Math.cos(az) * radius * spread[0],
          center[1] + lift * spread[1],
          center[2] + Math.sin(az) * radius * spread[2],
        );
      const normals = spray.getAttribute("normal");
      for (let k = 0; k < 4; k++) {
        const theta = az + (k % 2 ? 0.32 : -0.32);
        const normal = new THREE.Vector3(
          Math.cos(theta),
          0.7 + lift * 0.65 + (k < 2 ? 0.24 : -0.24),
          Math.sin(theta),
        ).normalize();
        normals.setXYZ(k, normal.x, normal.y, normal.z);
      }
      add(i % 3 ? "sprays" : "canopy", spray, tones[(i + seed) % tones.length]);
    }
  }
  function frond([x, y, z]: XYZ, angle: number, len: number, color: string, palm: boolean) {
    const point = (t: number, side: number, leaf = 0): XYZ => [
      x + Math.cos(angle) * (len * t + leaf) - Math.sin(angle) * side,
      y +
        Math.sin(Math.PI * t) * len * (palm ? 0.38 : 0.84) +
        t * len * (palm ? -0.15 : 0.62) -
        Math.abs(side) * 0.35,
      z + Math.sin(angle) * (len * t + leaf) + Math.cos(angle) * side,
    ];
    const steps = palm ? 13 : 8;
    for (let i = 0; i < steps; i++) {
      const t = i / steps,
        next = (i + 1) / steps;
      const width = (palm ? 0.24 : 0.155) * len * Math.sin(next * Math.PI);
      if (palm) {
        face(
          "fronds",
          point(t, -0.01),
          point(next, -0.01),
          point(next, 0.01),
          point(t, 0.01),
          color,
        );
        for (const dir of [-1, 1])
          face(
            "fronds",
            point(t, 0),
            point(t + 0.88 / steps, 0),
            point(t + 0.69 / steps, width * dir, len * 0.14),
            point(t + 0.24 / steps, width * dir * 0.95, len * 0.14),
            color,
          );
      } else {
        const lastWidth = 0.155 * len * Math.sin(t * Math.PI);
        face(
          "fronds",
          point(t, -lastWidth),
          point(next, -width),
          point(next, width),
          point(t, lastWidth),
          color,
        );
      }
    }
  }
  plantArvoredo(
    {
      branch(knots, sides = 10, furrow = 0.11, tint = "#d9bd9c") {
        add("trunk", timberPath(knots, sides, furrow), tint);
      },
      crown,
      frond,
    },
    floor,
    leaningRoot,
  );

  for (const [family, data] of faces) {
    const mesh = new THREE.BufferGeometry();
    mesh.setIndex(data.indices);
    mesh.setAttribute("position", new THREE.Float32BufferAttribute(data.points, 3));
    mesh.setAttribute("color", new THREE.Float32BufferAttribute(data.colors, 3));
    mesh.setAttribute("uv", new THREE.Float32BufferAttribute(data.uv, 2));
    mesh.computeVertexNormals();
    const list = batches.get(family) ?? [];
    list.push(mesh);
    batches.set(family, list);
  }
  for (const [family, items] of batches) {
    const merged = mergeGeometries(items);
    for (const item of items) item.dispose();
    geometry.add(merged);
    const { material, casts } = styles[family];
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = "arvoredo-" + family;
    mesh.receiveShadow = family !== "canopy" && family !== "sprays";
    mesh.castShadow = casts;
    mesh.raycast = () => {};
    (family === "fine" || family === "sprays" ? fine : group).add(mesh);
  }
  const bytes =
    ((bark.image.width * bark.image.height +
      leaves.image.width * leaves.image.height +
      (sign ? sign.image.width * sign.image.height : 0)) *
      4 *
      4) /
    3;
  return {
    group,
    textureBytes: Math.ceil(bytes),
    updateLod(distance: number, [x, z]: [number, number], quality: SurfaceQuality) {
      const near = quality === "light" ? 17 : quality === "balanced" ? 34 : 48;
      const fromArvoredo = Math.hypot(x - 61, Math.max(brasil - z, 0, z - end));
      const limit = near + (fine.visible ? 3 : 0);
      fine.visible = distance + fromArvoredo < limit;
    },
    dispose() {
      for (const g of geometry) g.dispose();
      for (const material of new Set(Object.values(styles).map(({ material }) => material)))
        material.dispose();
      for (const texture of [sign, bark, leaves]) texture?.dispose();
      group.clear();
    },
  };
}
