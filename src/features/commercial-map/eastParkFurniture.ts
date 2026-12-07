import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EAST_WALK_BENCH, EAST_WALK_BENCHES } from "./eastParkWalk";

type Part = {
  center: [number, number, number];
  size: [number, number, number];
  color: string;
  lean: number;
};

function woodGrain() {
  const width = 64;
  const height = 32;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = (2 * Math.PI * x) / width;
      const v = (2 * Math.PI * y) / height;
      const timber = Math.sin(v * 8 + Math.sin(u * 2) * 0.75) + 0.38 * Math.cos(v * 13 - u);
      const light = timber * 13 + ((x * 37 + y * 19) % 7);
      pixels.set([194 + light, 135 + light, 77 + light, 255], (x + y * width) * 4);
    }
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.name = "indumoveis-east-bench-timber";
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createEastParkFurniture() {
  const group = new THREE.Group();
  group.name = "indumoveis-east-walk-furniture";
  const wood: Part[] = [];
  const iron: Part[] = [];
  const { ground, width, length } = EAST_WALK_BENCH;
  const seat = ground + 0.246;
  const shades = ["#e9c5a4", "#fff1d7", "#e6bf98", "#f6dcbd", "#fff1da"];
  for (const {
    center: [x, z],
    facing,
  } of EAST_WALK_BENCHES) {
    const part = (
      parts: Part[],
      offset: number,
      y: number,
      away: number,
      size: Part["size"],
      color: string,
      lean = 0,
    ) =>
      parts.push({ center: [x + offset * facing, y, z + away], size, color, lean: lean * facing });
    shades.forEach((shade, i) =>
      part(wood, (i - 2) * 0.068, seat, 0, [0.059, 0.035, length], shade),
    );
    for (let i = 0; i < 3; i++)
      part(
        wood,
        -0.135 - i * 0.012,
        seat + 0.093 + i * 0.063,
        0,
        [0.04, 0.051, length],
        shades[i + 1],
        0.16,
      );

    for (const leg of [-length * 0.35, length * 0.35]) {
      const frame = "#394746";
      const edge = "#566260";
      for (const offset of [-0.115, 0.114]) {
        part(iron, offset, ground + 0.031, leg, [0.076, 0.026, 0.083], edge);
        part(iron, offset, ground + 0.126, leg, [0.042, 0.218, 0.051], frame, offset * -0.93);
      }
      part(iron, 0, seat - 0.026, leg, [width - 0.016, 0.044, 0.05], frame);
      part(iron, -0.157, seat + 0.099, leg, [0.035, 0.28, 0.049], frame, 0.16);
      part(iron, 0.104, seat + 0.065, leg, [0.029, 0.139, 0.037], frame, -0.17);
      part(iron, 0.006, seat + 0.137, leg, [0.248, 0.035, 0.051], edge, 0.025);
    }
  }

  const geometry = new RoundedBoxGeometry(1, 1, 1, 1, 0.09);
  const timber = woodGrain();
  const palettes = [
    { parts: wood, material: new THREE.MeshStandardMaterial({ map: timber, roughness: 0.72 }) },
    { parts: iron, material: new THREE.MeshStandardMaterial({ roughness: 0.58, metalness: 0.27 }) },
  ];
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  for (const { parts, material } of palettes) {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    parts.forEach(({ center, size, color: tint, lean }, index) => {
      transform.position.set(...center);
      transform.scale.set(...size);
      transform.rotation.z = lean;
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
      mesh.setColorAt(index, color.set(tint));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.commercialPickable = false;
    mesh.raycast = () => {};
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return {
    group,
    textureBytes: Math.ceil((64 * 32 * 4 * 4) / 3),
    dispose() {
      for (const mesh of group.children as THREE.InstancedMesh[]) mesh.dispose();
      for (const { material } of palettes) material.dispose();
      geometry.dispose();
      timber.dispose();
      group.clear();
    },
  };
}
