import * as THREE from "three";
import { ARVOREDO } from "./arvoredoLayout";

export function arvoredoTileMaterial() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const tile = (x >> 6) + (y >> 6) * 2;
      const u = x % 64,
        v = y % 64;
      const joint = Math.min(u, v, 63 - u, 63 - v);
      // Pressed square slabs alternate the direction of their shallow score.
      const score = (tile % 3 ? u + v : u - v + 64) % 13 < 2 && joint > 5 ? 7 : 0;
      const grain = (((x * 73) ^ (y * 59) ^ (x * y * 13)) & 15) - 8;
      const shade = 143 + [1, 8, 4, -3][tile] + grain - score - (joint === 0 ? 28 : 0);
      pixels.set([shade + 22, shade + 2, shade - 15, 255], (x + y * size) * 4);
    }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.name = "arvoredo-terracotta-sidewalk";
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    bumpMap: texture,
    bumpScale: 0.003,
    roughness: 0.94,
    vertexColors: true,
  });
  return { texture, material, textureBytes: Math.ceil((size * size * 4 * 4) / 3) };
}

const [rampStart, rampEnd] = ARVOREDO.ramp;
export const floorTransitions = {
  x: [ARVOREDO.front - 0.76, ARVOREDO.front - 0.15],
  z: [
    ARVOREDO.brasil + 0.24,
    rampStart - 0.26,
    rampStart,
    rampEnd,
    rampEnd + 0.26,
    ARVOREDO.end - 0.34,
  ],
};

export function arvoredoFloor(x: number, z: number) {
  const [rampBack] = floorTransitions.x;
  const ramp = Math.min(
    THREE.MathUtils.clamp((z - rampStart + 0.26) / 0.26, 0, 1),
    THREE.MathUtils.clamp((rampEnd + 0.26 - z) / 0.26, 0, 1),
  );
  const atStreet = Math.max(
    ramp * THREE.MathUtils.clamp((x - rampBack) / (ARVOREDO.front - rampBack), 0, 1),
    THREE.MathUtils.clamp((ARVOREDO.brasil + 0.24 - z) / 0.24, 0, 1),
    THREE.MathUtils.clamp((z - ARVOREDO.end + 0.34) / 0.34, 0, 1),
  );
  return THREE.MathUtils.lerp(ARVOREDO.floor, -0.025, atStreet);
}
