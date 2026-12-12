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
      const shade =
        151 +
        [1, 6, 4, -3][tile] +
        grain * 1.55 -
        score -
        (joint === 0 ? 46 : joint === 1 ? 12 : 0);
      pixels.set([shade + 16, shade + 4, shade - 12, 255], (x + y * size) * 4);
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
    bumpScale: 0.007,
    roughness: 0.94,
    vertexColors: true,
  });
  // Soft occlusion only beneath the seat. The solar pass still owns
  // cast shadows, including their direction and the open gaps in each X.
  const spans = [...ARVOREDO.benches, [56.24, 60.25], [60.37, 64.26]];
  const occlusion = spans
    .map(([a, b], i) => {
      const local =
        i < ARVOREDO.benches.length
          ? [ARVOREDO.front - 0.77, (a + b) / 2, 0.19, (b - a) / 2]
          : [(a + b) / 2, ARVOREDO.brasil + 0.71, (b - a) / 2, 0.19];
      return (
        "shade=max(shade,seatShade(deck,vec4(" +
        local.map((value) => value.toFixed(4)).join(",") +
        ")));"
      );
    })
    .join("\n");
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec2 deck;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ndeck=position.xz;",
      );
    shader.fragmentShader = `varying vec2 deck;
      float seatShade(vec2 p, vec4 box) {
        return 1.-smoothstep(.0,.36,length(max(abs(p-box.xy)-box.zw,vec2(0.))));
      }
      ${shader.fragmentShader}`.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      float shade=0.;
      ${occlusion}
      diffuseColor.rgb*=1.-.29*shade;`,
    );
  };
  material.customProgramCacheKey = () => "arvoredo-seat-occlusion-v1";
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
