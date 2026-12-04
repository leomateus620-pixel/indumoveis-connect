import * as THREE from "three";
import { SOLD_MARKER } from "./visualTheme";

/** One batch for the cadastral surfaces. A box-filtered stripe integrates to
 * its mean coverage when several repetitions project into one screen pixel. */
export function createSoldSurface(
  positions: THREE.BufferAttribute,
  ranges: Map<string, [number, number]>,
) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", positions);
  const indices = new THREE.Uint32BufferAttribute(new Uint32Array(positions.count), 1);
  indices.setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: { ink: { value: new THREE.Color(SOLD_MARKER.hatch) } },
    vertexShader: `varying float stripe;
      void main() {
        stripe = (position.x + position.z) / ${SOLD_MARKER.period};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform vec3 ink;
      varying float stripe;
      float coverage(float x) { return floor(x) * 0.25 + min(fract(x), 0.25); }
      void main() {
        float width = max(fwidth(stripe), 0.001);
        float alpha = (coverage(stripe + width * 0.5) - coverage(stripe - width * 0.5)) / width;
        gl_FragColor = vec4(ink, 0.88 * clamp(alpha, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.raycast = () => {};
  mesh.renderOrder = 1;
  return {
    mesh,
    geometry,
    material,
    update(statuses: Record<string, string>) {
      let count = 0;
      for (const [id, [start, size]] of ranges) {
        if (statuses[id] !== "vendido") continue;
        for (let i = start; i < start + size; i++) indices.setX(count++, i);
      }
      mesh.visible = count > 0;
      geometry.setDrawRange(0, count);
      indices.needsUpdate = true;
    },
  };
}
