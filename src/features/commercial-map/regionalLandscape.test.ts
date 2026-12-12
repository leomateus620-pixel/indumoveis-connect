import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLandscapeUniforms,
  createRegionalLandscape,
  landscapeQuality,
} from "./regionalLandscape";
import { projectReferenceCoordinate } from "./urbanReference";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fixture(navigating = () => false) {
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.split("?")[0].endsWith("/settlement.bin")) {
        const triangle = new ArrayBuffer(20 + 3 * 10 + 3 * 4);
        new Uint8Array(triangle).set([83, 82, 77, 49]); // SRM1
        const header = new DataView(triangle);
        header.setUint32(4, 1, true);
        header.setUint32(12, 3, true);
        header.setUint32(16, 3, true);
        return { ok: true, arrayBuffer: async () => triangle };
      }
      return { ok: true, blob: async () => new Blob(["payload"]) };
    }),
  );
  vi.stubGlobal("URL", { createObjectURL: () => "blob:fixture", revokeObjectURL: vi.fn() });
  vi.stubGlobal(
    "Image",
    class {
      width = 64;
      height = 32;
      async decode() {}
    },
  );
  const uniforms = createLandscapeUniforms(new THREE.Color(), new THREE.Color());
  const renderer = {
    capabilities: { getMaxAnisotropy: () => 4 },
    initTexture: vi.fn(),
  } as unknown as THREE.WebGLRenderer;
  return {
    scene: createRegionalLandscape(renderer, uniforms, async () => {}, vi.fn(), navigating),
    uniforms,
    renderer,
  };
}

describe("Santa Rosa landscape", () => {
  it("projects true north and east in the same directions as the park registration", () => {
    const uniforms = createLandscapeUniforms(new THREE.Color(), new THREE.Color());
    const anchor = [-54.478510885847626, -27.845042119845623];
    const [x, z] = projectReferenceCoordinate(anchor);
    expect(x).toBeCloseTo(95, 4);
    expect(z).toBeCloseTo(28, 4);
    const north = projectReferenceCoordinate([anchor[0], anchor[1] + 0.001]);
    const east = projectReferenceCoordinate([anchor[0] + 0.001, anchor[1]]);
    for (const [point, axis] of [
      [north, uniforms.landscapeNorth.value],
      [east, uniforms.landscapeEast.value],
    ] as const) {
      const direction = new THREE.Vector2(point[0] - x, point[1] - z).normalize();
      expect(direction.dot(axis)).toBeCloseTo(1, 8);
    }
  });

  it("uses the compact level on small drawing buffers, constrained GPUs and light profiles", () => {
    expect(landscapeQuality("detailed", 1468, 8192, 8)).toBe("detail");
    expect(landscapeQuality("detailed", 1468, 8192, 2)).toBe("compact");
    expect(landscapeQuality("balanced", 700, 8192)).toBe("compact");
    expect(landscapeQuality("balanced", 1366, 2048)).toBe("compact");
    expect(landscapeQuality("light", 2048, 8192)).toBe("compact");
  });

  it("publishes complete levels, shares the relief, measures presented frames and releases all textures on exit", async () => {
    const { scene, uniforms, renderer } = fixture();
    const dispose = vi.spyOn(THREE.Texture.prototype, "dispose");
    scene.request("detail");
    for (let texture = 0; texture < 10; texture++) await vi.advanceTimersToNextTimerAsync();
    expect(scene.stats.level).toBe("compact");
    expect(scene.stats.finalAt).toBeUndefined();
    scene.presented(200);
    expect(scene.stats.compactAt).toBe(200);
    const relief = scene.group.children[0];
    expect(relief.userData.commercialPickable).toBe(false);
    expect(uniforms.landscapeActive.value).toBe(true);
    await vi.runAllTimersAsync();
    expect(scene.stats.level).toBe("detail");
    expect(scene.group.children).toHaveLength(2);
    expect(scene.group.children[0]).toBe(relief);
    expect(scene.stats.featureCount).toBe(1);
    expect(dispose).toHaveBeenCalledTimes(8);
    expect(renderer.initTexture).toHaveBeenCalledTimes(18);
    expect(scene.stats.peakTextureBytes).toBeGreaterThan(scene.stats.textureBytes);
    scene.presented(300);
    expect(scene.stats.finalAt).toBe(300);
    scene.dispose();
    scene.dispose();
    expect(scene.stats.textureBytes).toBe(0);
    expect(dispose).toHaveBeenCalledTimes(18);
    expect(uniforms.landscapeActive.value).toBe(false);
  });

  it("cancels late decodes and never publishes a half-loaded world", async () => {
    const { scene, uniforms, renderer } = fixture();
    scene.request("detail");
    await vi.advanceTimersToNextTimerAsync();
    scene.dispose();
    await vi.runAllTimersAsync();
    expect(renderer.initTexture).toHaveBeenCalledTimes(1);
    expect(uniforms.landscapeNear.value).toBeNull();
    expect(scene.stats.level).toBe("pending");
    expect(scene.group.children).toHaveLength(0);
  });

  it("presents the requested level during a sustained drag after a bounded wait", async () => {
    const { scene } = fixture(() => true);
    scene.request("detail");
    await vi.runAllTimersAsync();
    const at = performance.now();
    scene.presented(at);
    expect(scene.stats.level).toBe("compact");
    scene.presented(at + 901);
    await vi.runAllTimersAsync();
    expect(scene.stats.level).toBe("detail");
    expect(scene.stats.finalAt).toBeUndefined();
    scene.presented(at + 917);
    expect(scene.stats.finalAt).toBe(at + 917);
    scene.dispose();
  });

  it("keeps the compact world anchored through a short gesture", async () => {
    let dragging = true;
    const { scene, uniforms } = fixture(() => dragging);
    scene.request("detail");
    await vi.runAllTimersAsync();
    expect(scene.stats.level).toBe("compact");
    const displayed = uniforms.landscapeNear.value;
    scene.presented(500);
    expect(uniforms.landscapeNear.value).toBe(displayed);
    dragging = false;
    scene.presented(700);
    await vi.runAllTimersAsync();
    expect(scene.stats.level).toBe("detail");
    expect(uniforms.landscapeNear.value).not.toBe(displayed);
    scene.dispose();
  });
});
