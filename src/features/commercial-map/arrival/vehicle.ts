import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import dark from "./logo-dark.png?url";
import light from "./logo-light.png?url";
import { CAR, offset, ground, K, clamp } from "./route";
import type { Pose } from "./drive";

type XYZ = [number, number, number];
const up = new T.Vector3(0, 1, 0);

// Each moving assembly is independent. Batch static panels once, preserving UVs and normals.
function batch(parent: T.Group) {
  const groups = new Map<T.Material, T.BufferGeometry[]>();
  for (const child of [...parent.children]) {
    if (!(child instanceof T.Mesh)) continue;
    child.updateMatrix();
    const geom = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
    geom.applyMatrix4(child.matrix);
    if (!geom.attributes.uv)
      geom.setAttribute(
        "uv",
        new T.BufferAttribute(new Float32Array(geom.attributes.position.count * 2), 2),
      );
    const list = groups.get(child.material) ?? [];
    list.push(geom);
    groups.set(child.material, list);
    if (geom !== child.geometry) child.geometry.dispose();
    parent.remove(child);
  }
  for (const [mat, geoms] of groups) {
    const merged = mergeGeometries(geoms);
    geoms.forEach((g) => g.dispose());
    parent.add(new T.Mesh(merged, mat));
  }
}
export function axleContact({ p, yaw }: Pick<Pose, "p" | "yaw">) {
  const tyre = (i: number, j: number) =>
    ground(offset(p, yaw, (i * CAR.axle) / 2, (j * CAR.track) / 2));
  const levels = [tyre(-1, -1), tyre(-1, 1), tyre(1, -1), tyre(1, 1)];
  const [a, b, c, d] = levels;
  return {
    levels,
    h: (a + b + c + d) / 4,
    pitch: Math.atan2(c + d - a - b, 2 * CAR.axle),
    roll: Math.atan2(b + d - a - c, 2 * CAR.track),
  };
}
export function createVehicle(invalidate: () => void) {
  const root = new T.Group(),
    body = new T.Group(),
    cabin = new T.Group(),
    interior = new T.Group();
  root.name = "Indumóveis 2027";
  root.add(body);
  body.add(cabin, interior);
  const paint = (color: string, metalness = 0.1, roughness = 0.46) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide });
  const ivory = paint("#f0eee8", 0.28, 0.28),
    trim = paint("#22242a"),
    rubber = paint("#191a1d", 0, 0.86),
    silver = paint("#bbc0c1", 0.63, 0.23);
  const wine = paint("#5c1232", 0.22),
    ruby = paint("#c30d3d", 0.18);
  const pane = paint("#355066", 0.36, 0.12);
  pane.transparent = true;
  pane.opacity = 0.68;
  pane.depthWrite = false;
  const stop = paint("#9d071c"),
    led = paint("#f5ffff");
  led.emissive.set("#d6e7e8");
  led.emissiveIntensity = 0.62;
  stop.emissive.set("#ff0910");
  const loader = new T.TextureLoader();
  const logo = (url: string) => {
    const map = loader.load(url, invalidate);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return new T.MeshStandardMaterial({
      map,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.5,
      side: T.DoubleSide,
    });
  };
  const ink = logo(dark),
    white = logo(light);
  function add(g: T.BufferGeometry, m: T.Material, p: XYZ = [0, 0, 0], parent = body) {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(...p);
    parent.add(mesh);
    return mesh;
  }
  const box = (m: T.Material, p: XYZ, size: XYZ, r = 0.014, parent = body) =>
    add(new RoundedBoxGeometry(...size, 1, r), m, p, parent);
  function beam(m: T.Material, a: XYZ, b: XYZ, r: number, parent = body) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      axis = end.clone().sub(start);
    const mesh = add(
      new T.CylinderGeometry(r, r, axis.length(), 8),
      m,
      start.lerp(end, 0.5).toArray(),
      parent,
    );
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
    return mesh;
  }
  function skin(m: T.Material, rows: XYZ[][], parent = body) {
    const n = rows[0].length,
      idx: number[] = [],
      uv: number[] = [];
    rows.forEach((row, i) =>
      row.forEach((_, j) => {
        const k = i * n + j;
        uv.push(i / (rows.length - 1), j / (n - 1));
        if (i && j) idx.push(k - n - 1, k - 1, k, k - n - 1, k, k - n);
      }),
    );
    const g = new T.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute("position", new T.Float32BufferAttribute(rows.flat(2), 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    if (rows.length > 20 && n === 11) {
      // Centre the hood's vertex normals, independent of triangle diagonals.
      const normal = g.getAttribute("normal");
      for (let j = 1; j < rows.length - 1; j++)
        for (let k = 4; k <= 6; k++) {
          const longitudinal = new T.Vector3(...rows[j + 1][k]).sub(
            new T.Vector3(...rows[j - 1][k]),
          );
          const across = new T.Vector3(...rows[j][k + 1]).sub(new T.Vector3(...rows[j][k - 1]));
          const nrm = longitudinal.cross(across).normalize();
          normal.setXYZ(j * n + k, nrm.x, nrm.y, nrm.z);
        }
    }
    add(g, m, [0, 0, 0], parent);
  }
  // Wheel wells cut through the sill. Transverse crown, shoulder and lower crease have distinct sections.
  const stations = Array.from({ length: 85 }, (_, i) => (i / 84 - 0.5) * CAR.length);
  const width = (x: number) => 0.916 - 0.16 * Math.pow(Math.abs(x) / 2.18, 9);
  const sill = (x: number) =>
    0.995 - 0.12 * Math.pow(Math.max(0, x) / 2.18, 2) + 0.026 * Math.cos(x * 2);
  const arch = (x: number) =>
    Math.sqrt(Math.max(0, 0.405 ** 2 - (Math.abs(x) - CAR.axle / 2) ** 2));
  skin(
    ivory,
    stations.map((x): XYZ[] => {
      const w = width(x),
        top = sill(x),
        base = 0.31 + arch(x);
      return [
        [x, base, -w * 0.966],
        [x, Math.max(base, 0.56), -w],
        [x, top - 0.096, -w],
        [x, top, -w * 0.925],
        [x, top + 0.027, -w * 0.72],
        [x, top + 0.046, 0],
        [x, top + 0.027, w * 0.72],
        [x, top, w * 0.925],
        [x, top - 0.096, w],
        [x, Math.max(base, 0.56), w],
        [x, base, w * 0.966],
      ];
    }),
  );
  box(trim, [0, 0.32, 0], [4.24, 0.24, 1.33], 0.09);
  for (const side of [-1, 1]) {
    const x = side * 2.076;
    box(ivory, [x, 0.622, 0], [0.2, 0.564, 1.557], 0.095);
    box(trim, [x, 0.338, 0], [0.18, 0.219, 1.598], 0.085);
    box(silver, [x, 0.248, 0], [0.14, 0.05, 1.19], 0.018);
    box(trim, [0, 0.292, side * 0.867], [1.89, 0.125, 0.078], 0.032);
    for (const ax of [-1, 1]) {
      const cx = (ax * CAR.axle) / 2;
      const points = Array.from({ length: 27 }, (_, i) => {
        const a = (Math.PI * i) / 26;
        return new T.Vector3(
          cx + 0.413 * Math.cos(a),
          0.32 + 0.416 * Math.sin(a),
          side * (width(cx + 0.413 * Math.cos(a)) - 0.016),
        );
      });
      add(new T.TubeGeometry(new T.CatmullRomCurve3(points), 32, 0.034, 8), trim);
    }
    const windowPoints: XYZ[] = [
      [-1.72, 1.025, 0.783 * side],
      [-1.265, 1.516, 0.653 * side],
      [0.405, 1.51, 0.673 * side],
      [1.14, 0.987, 0.794 * side],
    ];
    const [a, b, c, d] = windowPoints;
    skin(
      pane,
      [
        [a, b],
        [d, c],
      ],
      cabin,
    );
    beam(ivory, a, b, 0.087, cabin);
    beam(ivory, c, d, 0.043, cabin);
    beam(trim, a, d, 0.023, cabin);
    beam(trim, [-0.362, 1.01, side * 0.794], [-0.407, 1.524, side * 0.673], 0.046, cabin);
    beam(trim, [-1.22, 1.04, side * 0.784], [-1.1, 1.514, side * 0.67], 0.035, cabin);
    beam(silver, [-1.25, 1.591, side * 0.56], [0.36, 1.591, side * 0.56], 0.017, cabin);
    for (const x of [-0.846, 0.02]) box(silver, [x, 0.859, side * width(x)], [0.176, 0.038, 0.028]);
    beam(trim, [0.78, 1.026, 0.79 * side], [0.755, 1.096, 0.947 * side], 0.022);
    box(ivory, [0.726, 1.116, 0.958 * side], [0.175, 0.116, 0.174], 0.05);
    box(pane, [0.645, 1.119, 0.962 * side], [0.013, 0.076, 0.13], 0.006);
    // Wrap the two-colour sweep into the rear quarter, clear of the wheel opening.
    for (const band of [0, 1]) {
      skin(
        band ? ruby : wine,
        stations
          .filter((x) => x < 1.09)
          .map((x): XYZ[] => {
            const t = clamp((-x + 0.91) / 2.69, 0, 1),
              base = 0.365 + 0.466 * t * t * (3 - 2 * t);
            const z = side * (width(x) + 0.005);
            return [
              [x, base + 0.055 * band, z],
              [x, base + 0.055 * band + 0.054, z],
            ];
          }),
      );
    }
    const brand = add(new T.PlaneGeometry(0.96, 0.246), ink, [0.269, 0.711, 0.924 * side]);
    if (side < 0) brand.rotation.y = Math.PI;
    box(trim, [2.157, 0.721, side * 0.598], [0.037, 0.177, 0.379], 0.026);
    box(silver, [2.179, 0.706, side * 0.608], [0.013, 0.046, 0.3], 0.008);
    box(trim, [2.174, 0.435, side * 0.593], [0.028, 0.122, 0.21], 0.024);
    box(led, [2.194, 0.458, side * 0.593], [0.009, 0.021, 0.165], 0.004);
    box(led, [2.193, 0.701, side * 0.764], [0.013, 0.148, 0.034], 0.005);
    beam(silver, [2.182, 0.805, side * 0.399], [2.184, 0.762, side * 0.013], 0.015);
    beam(trim, [2.178, 0.587, side * 0.473], [2.182, 0.375, side * 0.377], 0.019);
    beam(trim, [2.181, 0.337, side * 0.377], [2.18, 0.344, side * 0.727], 0.019);
    beam(silver, [1.128, 0.985, side * 0.69], [1.961, 0.9, side * 0.558], 0.007);
    box(led, [2.179, 0.763, side * 0.598], [0.014, 0.035, 0.337]);
    box(stop, [-2.18, 0.853, side * 0.573], [0.052, 0.103, 0.401], 0.026);
    box(stop, [-2.06, 0.83, side * 0.774], [0.226, 0.064, 0.052]);
    box(stop, [-2.168, 0.361, side * 0.641], [0.022, 0.043, 0.165]);
    box(trim, [-0.04, 0.893, 0.396 * side], [0.237, 0.754, 0.526], 0.095, interior).rotation.z =
      0.14;
    box(trim, [-0.147, 1.303, 0.396 * side], [0.152, 0.219, 0.31], 0.067, interior);
  }
  skin(
    pane,
    [
      [
        [-1.88, 1, -0.791],
        [-1.306, 1.53, -0.65],
      ],
      [
        [-1.88, 1, 0.791],
        [-1.306, 1.53, 0.65],
      ],
    ],
    cabin,
  );
  skin(
    pane,
    [
      [
        [1.13, 0.993, 0.79],
        [0.41, 1.52, 0.666],
      ],
      [
        [1.13, 0.993, -0.79],
        [0.41, 1.52, -0.666],
      ],
    ],
    cabin,
  );
  box(ivory, [-0.458, 1.528, 0], [1.891, 0.112, 1.394], 0.055, cabin);
  box(wine, [-0.467, 1.585, 0], [1.48, 0.012, 0.88], 0.006, cabin);
  add(new T.PlaneGeometry(1.29, 0.33), white, [-0.467, 1.595, 0], cabin).rotation.x = -Math.PI / 2;
  box(trim, [-1.444, 1.506, 0], [0.295, 0.073, 1.368], 0.03, cabin);
  box(stop, [-1.589, 1.493, 0], [0.014, 0.029, 0.683], 0.006, cabin);
  // Close the rear deck and bonnet between the curved skin and bumpers.
  box(ivory, [-2.098, 0.904, 0], [0.157, 0.218, 1.467], 0.07);
  box(trim, [-2.178, 0.866, 0], [0.033, 0.168, 1.442], 0.016);
  box(ivory, [2.083, 0.839, 0], [0.136, 0.089, 1.43], 0.036);
  box(trim, [-1.942, 1.031, 0], [0.088, 0.045, 1.547], 0.017);
  box(wine, [-2.195, 0.828, 0], [0.031, 0.062, 1.039]);
  box(trim, [-2.174, 0.597, 0], [0.025, 0.198, 0.693]);
  add(new T.PlaneGeometry(0.516, 0.132), white, [-2.191, 0.595, 0]).rotation.y = -Math.PI / 2;
  box(trim, [2.165, 0.58, 0], [0.041, 0.34, 0.917]);
  box(trim, [2.18, 0.391, 0], [0.042, 0.137, 0.775], 0.027);
  box(trim, [2.199, 0.568, 0], [0.02, 0.168, 0.521], 0.009);
  add(new T.PlaneGeometry(0.421, 0.108), white, [2.211, 0.57, 0]).rotation.y = Math.PI / 2;
  for (let i = 0; i < 5; i++) box(silver, [2.189, 0.46 + i * 0.059, 0], [0.01, 0.013, 0.831]);
  box(trim, [0.78, 0.98, 0], [0.72, 0.15, 1.612], 0.075, interior);
  const wheel = add(
    new T.TorusGeometry(0.18, 0.019, 8, 32),
    trim,
    [0.584, 0.967, -0.376],
    interior,
  );
  wheel.rotation.y = Math.PI / 2;
  beam(silver, [0.584, 0.923, -0.522], [0.584, 0.923, -0.222], 0.022, interior);
  box(trim, [0.797, 1.036, -0.376], [0.143, 0.056, 0.333], 0.038, interior);
  box(silver, [0.717, 1.029, -0.376], [0.017, 0.024, 0.249], 0.006, interior);
  box(trim, [0.784, 1.088, 0.02], [0.049, 0.163, 0.235], 0.01, interior);
  box(pane, [0.755, 1.092, 0.02], [0.012, 0.14, 0.21], 0.005, interior);
  for (let i = 0; i < 3; i++)
    box(
      i === 0 ? ruby : silver,
      [0.747, 1.065 + i * 0.036, 0.018],
      [0.004, 0.005, 0.132 - i * 0.019],
      0.001,
      interior,
    );
  box(trim, [0.537, 0.961, -0.379], [0.055, 0.119, 0.154], 0.028, interior);
  beam(silver, [0.529, 1.019, -0.433], [0.529, 1.019, -0.319], 0.008, interior);
  for (const i of [-1, 1]) {
    box(trim, [-2.181, 0.575, i * 0.735], [0.018, 0.236, 0.048], 0.009);
    beam(trim, [-2.184, 0.675, i * 0.672], [-2.184, 0.797, i * 0.672], 0.008);
    beam(trim, [-2.19, 0.48, i * 0.6], [-2.19, 0.69, i * 0.58], 0.008);
    box(ruby, [-2.184, 0.774, i * 0.553], [0.018, 0.041, 0.39], 0.007);
    box(wine, [-2.186, 0.718, i * 0.54], [0.018, 0.063, 0.39], 0.008);
    box(silver, [-2.188, 0.315, i * 0.44], [0.02, 0.023, 0.196], 0.007);
  }
  beam(trim, [-1.962, 1.082, 0.32], [-1.962, 1.089, -0.226], 0.013);
  batch(cabin);
  batch(interior);
  batch(body);
  const wheels: T.Group[] = [];
  for (const ax of [-1, 1])
    for (const side of [-1, 1]) {
      const pivot = new T.Group(),
        rim = new T.Group();
      pivot.add(rim);
      root.add(pivot);
      wheels.push(pivot);
      pivot.position.set((ax * CAR.axle) / 2, CAR.tyre, (side * CAR.track) / 2);
      add(new T.TorusGeometry(0.262, 0.08, 12, 36), rubber, [0, 0, 0], rim).scale.z = 1.42;
      beam(trim, [0, 0, -0.094], [0, 0, 0.094], 0.235, rim);
      add(new T.TorusGeometry(0.216, 0.014, 6, 32), silver, [0, 0, side * 0.104], rim);
      for (let i = 0; i < 10; i++) {
        const t = (i * Math.PI) / 5;
        beam(
          silver,
          [0, 0, side * 0.112],
          [0.21 * Math.cos(t), 0.21 * Math.sin(t), side * 0.105],
          0.017,
          rim,
        );
      }
      beam(silver, [0, 0, side * 0.105], [0, 0, side * 0.124], 0.056, rim);
      batch(rim);
    }
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let z = 0; z < 64; z++)
    for (let x = 0; x < 64; x++) {
      const r = Math.pow(Math.pow((x - 31.5) / 32, 4) + Math.pow((z - 31.5) / 32, 4), 0.25);
      pixels.set(
        [255, 255, 255, Math.round(255 * (1 - T.MathUtils.smoothstep(r, 0.46, 1)))],
        4 * (z * 64 + x),
      );
    }
  const contactMap = new T.DataTexture(pixels, 64, 64);
  contactMap.magFilter = T.LinearFilter;
  contactMap.needsUpdate = true;
  const shade = new T.MeshBasicMaterial({
    map: contactMap,
    color: "#18131a",
    transparent: true,
    opacity: 0.63,
    depthWrite: false,
  });
  const shadow = add(new T.PlaneGeometry(2, 2), shade, [0, 0.014, 0], root);
  shadow.scale.set(2.61, 1.27, 1);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(K);
  root.traverse((o) => {
    if (o instanceof T.Mesh && o !== shadow) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
    o.raycast = () => {};
    o.userData.commercialPickable = false;
  });
  return {
    root,
    update(car: Pose, braking: boolean, driver: boolean) {
      const { h, levels, pitch, roll } = axleContact(car);
      root.position.set(car.p[0] * K, h * K, car.p[1] * K);
      root.rotation.y = -car.yaw;
      body.rotation.set(
        -roll - 0.015 * car.steer,
        -0,
        pitch - (braking && car.speed > 0 ? 0.011 : 0),
        "ZXY",
      );
      shadow.rotation.set(-Math.PI / 2 - roll, 0, pitch, "ZXY");
      cabin.visible = !driver;
      stop.emissiveIntensity = braking ? 3 : 0.27;
      wheels.forEach((pivot, i) => {
        pivot.position.y = levels[i] - h + CAR.tyre;
        const side = i % 2 ? 1 : -1;
        const curvature = Math.tan(car.steer) / CAR.axle;
        pivot.rotation.y =
          i >= 2 ? -Math.atan2(Math.tan(car.steer), 1 - (side * CAR.track * curvature) / 2) : 0;
        pivot.children[0].rotation.z = -car.travel / CAR.tyre;
      });
    },
  };
}
