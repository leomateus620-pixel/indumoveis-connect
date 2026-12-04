import { FRESH_MS, WALK_IDLE_MS, filterFix, readFix, type Position } from "./position";

/** One high-accuracy subscription for an explicitly started walking session. */
export function watchDevicePosition(
  geo: Geolocation,
  previous: { current: Position | null },
  callbacks: {
    position(fix: Position): void;
    idle(): void;
    signal(value: "stale" | "unavailable" | "denied"): void;
  },
) {
  let generation = 0;
  let watch: number | undefined;
  let freshness: number | undefined;
  let idle: number | undefined;
  let retry: number | undefined;
  let delay = 5_000;
  let resumeAfter = 0;
  let stopped = false;

  function clearSubscription() {
    generation++;
    if (watch !== undefined) geo.clearWatch(watch);
    watch = undefined;
    window.clearTimeout(freshness);
    window.clearTimeout(idle);
    window.clearTimeout(retry);
    retry = undefined;
  }

  function start() {
    if (stopped || document.hidden || watch !== undefined) return;
    const token = ++generation;
    const current = () => !stopped && !document.hidden && token === generation;
    let approximatePending = false;
    function retryLater() {
      if (!current() || retry !== undefined) return;
      retry = window.setTimeout(() => {
        clearSubscription();
        start();
      }, delay);
      delay = Math.min(60_000, delay * 2);
    }
    function missing() {
      if (!current()) return;
      callbacks.signal(previous.current ? "stale" : "unavailable");
      retryLater();
    }
    function rejected(error: GeolocationPositionError) {
      if (!current()) return;
      if (error.code === 1) {
        stopped = true;
        clearSubscription();
        previous.current = null;
        callbacks.signal("denied");
      } else missing();
    }
    function requestApproximate() {
      if (!current()) return;
      if (approximatePending || !geo.getCurrentPosition) return;
      approximatePending = true;
      try {
        geo.getCurrentPosition(
          (sample) => {
            approximatePending = false;
            accept(sample);
          },
          rejected,
          {
            enableHighAccuracy: false,
            maximumAge: 0,
            timeout: 8_000,
          },
        );
      } catch {
        missing();
      }
    }
    function recover() {
      missing();
      requestApproximate();
    }
    function accept(sample: GeolocationPosition) {
      if (!current()) return;
      const reading = readFix(sample, Date.now());
      if (!reading || reading.at < resumeAfter) return;
      const fix = filterFix(previous.current, reading);
      if (!fix) return;
      previous.current = fix;
      callbacks.position(fix);
      window.clearTimeout(retry);
      retry = undefined;
      delay = 5_000;
      window.clearTimeout(idle);
      window.clearTimeout(freshness);
      idle = window.setTimeout(callbacks.idle, WALK_IDLE_MS);
      freshness = window.setTimeout(recover, Math.max(0, fix.at + FRESH_MS - Date.now()));
    }
    try {
      // Device timeouts can exclude time spent in the browser permission prompt.
      // Keep that prompt's live watch. After consent a silent provider can be reacquired.
      freshness = window.setTimeout(async () => {
        let permission: PermissionState | undefined;
        try {
          permission = (await navigator.permissions?.query({ name: "geolocation" }))?.state;
        } catch {
          /* Browser without a permission query. */
        }
        if (!current()) return;
        if (permission === "prompt") return;
        if (permission === "granted") recover();
        else requestApproximate();
      }, 20_000);
      watch = geo.watchPosition(
        accept,
        (error) => {
          if (!current()) return;
          if (error.code === 1) rejected(error);
          else recover();
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
      );
    } catch {
      missing();
    }
  }
  function suspend() {
    clearSubscription();
    if (previous.current && !stopped) callbacks.signal("stale");
  }
  function resume() {
    resumeAfter = Date.now();
    start();
  }
  const visibility = () => (document.hidden ? suspend() : resume());
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", suspend);
  window.addEventListener("pageshow", resume);
  start();
  return () => {
    stopped = true;
    clearSubscription();
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", suspend);
    window.removeEventListener("pageshow", resume);
  };
}
