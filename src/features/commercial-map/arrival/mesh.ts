import * as T from "three";
import { ground, offset } from "./route";
import type { Point } from "../data/territory";

export type V = [number, number, number];
export const xyz = ([x, z]: Point, h: number): V => [x, h, z];
export const at = (p: Point, h = 0) => xyz(p, ground(p) + h);
const colour = new T.Color();
export class Batch {
  private positions: number[] = [];
  private tints: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];
  private vertex(p: V, c: string, u: number, v: number) {
    this.positions.push(...p);
    this.tints.push(...colour.set(c).toArray());
    this.uv.push(u, v);
  }
  quad(a: V, b: V, c: V, d: V, tint: string, metric = false) {
    const j = this.positions.length / 3;
    [a, b, c, d].forEach((p, i) =>
      this.vertex(p, tint, metric ? p[0] / 5 : +(i === 1 || i === 2), metric ? p[2] / 5 : +(i > 1)),
    );
    this.indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  face(points: Point[], h: number | ((p: Point) => number), tint: string) {
    const i = this.positions.length / 3;
    const contour = points.map((p) => new T.Vector2(...p));
    for (const p of points)
      this.vertex(xyz(p, typeof h === "number" ? h : h(p)), tint, p[0] / 4, p[1] / 4);
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(contour, []))
      this.indices.push(i + a, i + b, i + c);
  }
  wall(a: Point, b: Point, base: number, h: number, tint: string) {
    this.quad(xyz(a, base), xyz(b, base), xyz(b, h), xyz(a, h), tint);
  }
  box(
    p: Point,
    yaw: number,
    bottom: number,
    length: number,
    height: number,
    width: number,
    tint: string,
  ) {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([f, s]) => offset(p, yaw, (f * length) / 2, (s * width) / 2));
    for (let i = 0; i < 4; i++)
      this.wall(corners[i], corners[(i + 1) % 4], bottom, bottom + height, tint);
    const [a, b, c, d] = corners.map((q) => xyz(q, bottom + height));
    this.quad(a, b, c, d, tint);
    const [e, f, g, h] = corners.map((q) => xyz(q, bottom));
    this.quad(e, f, g, h, tint);
  }
  rod(a: V, b: V, r: number, tint: string, top = r, count = 6) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
    const u = new T.Vector3(Math.abs(axis.x) < 0.8 ? 1 : 0, 0, Math.abs(axis.x) < 0.8 ? 0 : 1)
      .cross(axis)
      .normalize();
    const v = axis.clone().cross(u);
    const ring = (p: V, t: number, size: number) =>
      new T.Vector3(...p)
        .addScaledVector(u, size * Math.cos(t))
        .addScaledVector(v, size * Math.sin(t))
        .toArray() as V;
    for (let j = 0; j < count; j++) {
      const t = (j * 2 * Math.PI) / count,
        t1 = ((j + 1) * 2 * Math.PI) / count;
      this.quad(ring(a, t, r), ring(a, t1, r), ring(b, t1, top), ring(b, t, top), tint);
    }
  }
  emit(group: T.Group, material: T.Material, name: string) {
    if (!this.indices.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.tints, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow =
      !name.includes("asphalt") &&
      !name.includes("paint") &&
      !name.includes("soil") &&
      !name.includes("shade");
    mesh.raycast = () => {};
    mesh.userData.commercialPickable = false;
    group.add(mesh);
    return mesh;
  }
}

export function disposeTree(root: T.Object3D, materials = true) {
  const dispose = new Set<{ dispose: () => void }>();
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    dispose.add(obj.geometry);
    if (!materials) return;
    for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      dispose.add(m);
      for (const val of Object.values(m)) if (val instanceof T.Texture) dispose.add(val);
    }
  });
  for (const resource of dispose) resource.dispose();
  root.removeFromParent();
}
export function grain() {
  const n = 256,
    pixels = new Uint8Array(n * n * 4);
  let seed = 741;
  const next = () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296;
  for (let i = 0; i < n * n; i++) {
    const v = 133 + Math.floor(84 * next() + 38 * next());
    pixels.set([v, v, v, 255], 4 * i);
  }
  const t = new T.DataTexture(pixels, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
