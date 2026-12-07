import type { PhotoBuilder } from "./photoArchitectureKit";

const white = "#dedbd0";
const charcoal = "#2b2b28";
const gray = "#77756d";
const eave = "#cbc9c1";

/** Photo stations are assigned by their positions along the continuous front.
 * The source boundaries divide picking, not the identity of these modules. */
export function buildArvoredoFacade(b: PhotoBuilder, north: number, south: number) {
  const { wall, quad, box, beam, h } = b;
  const sill = 0.33;
  const doorHead = 1.49;
  // Each elevation is split at the existing cadastral seams. A bay can be
  // clipped by a seam without moving an opening or drawing over its neighbour.
  const bays = [
    [26.25, 27.35, "pier"],
    [27.35, 28.53, "door"],
    [28.53, 30.3, "light"],
    [30.3, 30.65, "pier"],
    [30.65, 32.1, "light"],
    [32.1, 33.46, "door"],
    [33.46, 35.08, "light"],
    [35.08, 35.38, "pier"],
    [35.38, 37.0, "dark"],
    [37.0, 38.43, "door-dark"],
    [38.43, 39.82, "dark"],
    [39.82, 41.12, "screen"],
    [41.12, 42.18, "door-dark"],
    [42.18, 43.27, "screen"],
    [43.27, 44.62, "cladding"],
    [44.62, 45.95, "dark"],
  ] as const;
  for (const [start, end, type] of bays) {
    const left = south - Math.min(end, south);
    const right = south - Math.max(start, north);
    if (right - left < 0.008) continue;
    const width = right - left;
    const mid = (left + right) / 2;
    const light = ["light", "pier", "door"].includes(type);
    const door = type.startsWith("door");
    const face = light ? white : charcoal;
    const depth = type === "pier" ? 0.022 : light ? 0.19 : 0.255;
    wall(left, right, 1.82, h, depth, face);
    if (type === "pier" || type === "cladding") {
      wall(left, right, 0.09, 1.82, depth, face);
      if (type === "cladding") {
        b.detail(() => {
          const z = depth - 0.004;
          for (let y = 0.27; y < 1.82; y += 0.135)
            quad(
              "paintedWall",
              [left, y, z],
              [left, y + 0.012, z],
              [right, y + 0.012, z],
              [right, y, z],
              "#21211f",
            );
        });
      }
      continue;
    }
    if (type === "screen") {
      // The photograph shows a breeze-block front with a shaded wall behind.
      wall(left, right, 0.09, 1.82, depth + 0.23, "#1e2020");
      const cols = Math.max(2, Math.round(width / 0.19));
      const dx = width / cols;
      for (let i = 0; i <= cols; i++)
        box("concrete", left + i * dx, 0.96, depth, 0.045, 1.73, 0.14, gray);
      for (let i = 0; i <= 9; i++)
        box("concrete", mid, 0.11 + (i * 1.71) / 9, depth, width, 0.046, 0.14, gray);
      continue;
    }
    const jamb = Math.min(0.087, width * 0.2);
    wall(left, left + jamb, 0.09, 1.82, depth, face);
    wall(right - jamb, right, 0.09, 1.82, depth, face);
    if (!door)
      wall(
        left + jamb,
        right - jamb,
        0.09,
        sill,
        depth,
        face,
        light ? "paintedMasonry" : "paintedWall",
      );
    const bottom = door ? 0.085 : sill;
    const x0 = left + jamb,
      x1 = right - jamb;
    const glazing = depth + 0.126;
    const frame = depth + 0.063;
    const cols = width > 1.45 ? 3 : 2;
    const stride = (x1 - x0) / cols;
    // Recessed tinted panes and two planes of rails. The perimeter jambs
    // establish the opening depth without duplicating a solid frame per pane.
    for (let col = 0; col < cols; col++) {
      const a = x0 + stride * col,
        c = a + stride;
      const tint = ["#424646", "#4a504c", "#494a45"][col];
      quad(
        "glass",
        [a, bottom, glazing],
        [a, 1.82, glazing],
        [c, 1.82, glazing],
        [c, bottom, glazing],
        tint,
      );
    }
    const metal = "#bdbfb6";
    for (let i = 0; i <= cols; i++) {
      const u = x0 + i * stride;
      quad(
        "architecturalFrame",
        [u - 0.012, bottom, frame],
        [u - 0.012, 1.82, frame],
        [u + 0.012, 1.82, frame],
        [u + 0.012, bottom, frame],
        metal,
      );
    }
    box("architecturalFrame", mid, bottom, frame + 0.006, x1 - x0, 0.023, 0.037, metal);
    for (const y of [doorHead, 1.816]) {
      const z = frame - 0.006;
      quad(
        "architecturalFrame",
        [x0, y - 0.011, z],
        [x0, y + 0.011, z],
        [x1, y + 0.011, z],
        [x1, y - 0.011, z],
        metal,
      );
    }
    if (door) {
      box("concrete", mid, 0.065, depth + 0.08, width, 0.039, 0.43, eave);
      beam(
        "architecturalFrame",
        [mid - 0.14, 0.86, depth + 0.067],
        [mid - 0.04, 0.86, depth + 0.067],
        0.024,
        white,
      );
      if (!light) {
        // Narrow metal drip hood sits inside the roof edge.
        beam("paintedSheet", [left, 1.94, 0.045], [right, 1.94, 0.045], 0.09, gray);
      }
    }
  }
  box("paintedWall", b.w / 2, h - 0.025, 0.07, b.w, 0.056, 0.14, eave);
}
