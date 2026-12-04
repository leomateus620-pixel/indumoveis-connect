import type { MapCameraSnapshot, MapView } from "./types";
import { validCamera } from "@/features/pavilion-interior/parkReturn";

type ReloadPose = {
  selectionId: string | null;
  camera: MapCameraSnapshot;
  view: MapView;
  orientationFree: boolean;
  numbers: boolean;
  progress: boolean;
};

// The history entry scopes a reload to the exact park URL and browser tab.
export function readReloadPose(editionId?: string, userId?: string): ReloadPose | undefined {
  if (!editionId || !userId || typeof window === "undefined") return;
  const navigation = performance.getEntriesByType?.("navigation")[0] as
    PerformanceNavigationTiming | undefined;
  const entry = window.history.state?.parkReload;
  if (
    navigation?.type === "reload" &&
    entry?.editionId === editionId &&
    entry.userId === userId &&
    entry.url === window.location.href &&
    validCamera(entry.pose?.camera) &&
    ["top", "front", "perspective"].includes(entry.pose.view)
  )
    return entry.pose;
  return undefined;
}

export function saveReloadPose(editionId: string, userId: string, pose: ReloadPose) {
  try {
    window.history.replaceState(
      {
        ...window.history.state,
        parkReload: { editionId, userId, url: window.location.href, pose },
      },
      "",
    );
  } catch {
    // The renderer still works when the browser disallows history writes.
  }
}
