import { useEffect } from "react";
import type { Dispatch } from "react";

/** Only the intent to resume lives in this tab. A reload gets its position from the device. */
export function useWalkingReload(
  userId: string | undefined,
  editionId: string | undefined,
  watching: boolean,
  dispatch: Dispatch<{ type: "open" | "watch" }>,
) {
  const key = userId && editionId ? `indumoveis:walking:${userId}:${editionId}` : undefined;
  useEffect(() => {
    if (!key) return;
    let resume = false;
    try {
      const navigation = performance.getEntriesByType?.("navigation")[0] as
        PerformanceNavigationTiming | undefined;
      resume = navigation?.type === "reload" && sessionStorage.getItem(key) === "1";
      sessionStorage.removeItem(key);
    } catch {
      return;
    }
    if (!resume) return;
    dispatch({ type: "open" });
    let mounted = true;
    void navigator.permissions
      ?.query({ name: "geolocation" })
      .then((permission) => {
        if (mounted && permission.state === "granted") dispatch({ type: "watch" });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [key, dispatch]);
  useEffect(() => {
    if (!key || !watching) return;
    const save = (event: PageTransitionEvent) => {
      if (!event.persisted) {
        try {
          sessionStorage.setItem(key, "1");
        } catch {
          /* Storage is optional. */
        }
      }
    };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [key, watching]);
}
