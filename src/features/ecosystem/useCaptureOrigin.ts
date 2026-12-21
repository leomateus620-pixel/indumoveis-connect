import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { matchDestination } from "@/lib/navigation";

type Origin = { index: number; path: string; scroll: number; container: number; user: string };
let origin: Origin | undefined;
const entry = 'a[href="/ecossistema"],a[href^="/ecossistema?"]';

export function useCaptureOrigin(user: string) {
  const router = useRouter();
  useEffect(() => {
    let pending = 0;
    function capture(event: MouseEvent) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
        return;
      if (!(event.target instanceof Element) || !event.target.closest(entry)) return;
      const from = router.state.location;
      if (
        from.pathname === "/ecossistema" ||
        (from.pathname !== "/portal" && !matchDestination(from.pathname))
      )
        return;
      origin = {
        index: from.state.__TSR_index + 1,
        path: from.pathname,
        user,
        scroll: window.scrollY,
        container: document.querySelector("main")?.scrollTop ?? 0,
      };
    }
    document.addEventListener("click", capture, true);
    const before = router.subscribe(
      "onBeforeNavigate",
      ({ fromLocation: from, toLocation: to }) => {
        if (to.pathname !== "/ecossistema" || !from || from.pathname === to.pathname) return;
        if (to.state.__TSR_index !== from.state.__TSR_index + 1) return;
        if (from.pathname !== "/portal" && !matchDestination(from.pathname)) return;
        origin = {
          index: to.state.__TSR_index,
          path: from.pathname,
          user,
          scroll: window.scrollY,
          container: document.querySelector("main")?.scrollTop ?? 0,
        };
      },
    );
    const after = router.subscribe("onRendered", ({ fromLocation: from, toLocation: to }) => {
      const saved = origin;
      if (
        saved?.user !== user ||
        from?.pathname !== "/ecossistema" ||
        to.pathname !== saved.path ||
        saved.index !== to.state.__TSR_index + 1
      )
        return;
      let attempts = 0;
      const resume = () => {
        if (router.state.location.pathname !== saved.path) return;
        const anchor = [...document.querySelectorAll<HTMLAnchorElement>(entry)].find(
          (el) => el.getClientRects().length > 0,
        );
        if (!anchor && attempts++ < 45) {
          pending = requestAnimationFrame(resume);
          return;
        }
        anchor?.focus({ preventScroll: true });
        window.scrollTo({ top: saved.scroll, behavior: "instant" });
        document.querySelector("main")?.scrollTo({ top: saved.container, behavior: "instant" });
      };
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(resume);
    });
    return () => {
      before();
      after();
      cancelAnimationFrame(pending);
      document.removeEventListener("click", capture, true);
      if (router.state.location.pathname !== "/ecossistema") origin = undefined;
    };
  }, [router, user]);
}

export function useExit(user: string) {
  const router = useRouter();
  return () => {
    if (
      origin?.user === user &&
      origin.index === router.state.location.state.__TSR_index &&
      router.history.canGoBack()
    )
      router.history.back();
    else void router.navigate({ to: "/portal", replace: true });
  };
}
