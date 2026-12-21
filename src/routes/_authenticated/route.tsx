import { useCaptureOrigin } from "@/features/ecosystem/useCaptureOrigin";
import { useIdentitySync } from "@/lib/api";
import { UnitTermsProvider } from "@/lib/use-unit-terms";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { BootScreen } from "@/components/app/BootScreen";
import { useAgendaPush } from "@/components/app/useAgendaPush";
import { CommercialSaleModeProvider } from "@/features/guided-sales/CommercialSaleMode";

// Proteção de sessão compartilhada pelo portal (/portal) e pelo layout operacional (_app).
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location, context }) => {
    // Server-verified user cached so menu clicks don't wait on the network;
    // the root auth listener clears/invalidates it on sign-in/out changes.
    const user = await context.queryClient
      .ensureQueryData({
        queryKey: ["auth", "user"],
        queryFn: async () => {
          const { data, error } = await supabase.auth.getUser();
          return error ? null : data.user;
        },
        staleTime: 5 * 60_000,
      })
      .catch(() => null);
    if (!user) {
      context.queryClient.removeQueries({ queryKey: ["auth", "user"] });
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }
    return { user };
  },
  // Hydration already presents the boot screen. The park has its own usable
  // SVG while 3D loads, so avoid holding it behind the default minimum dwell.
  get pendingMinMs() {
    return typeof window !== "undefined" && window.location.pathname === "/mapa" ? 0 : undefined;
  },
  pendingComponent: () => <BootScreen />,
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  useCaptureOrigin(user.id);
  useAgendaPush(user.id);
  useIdentitySync();
  return (
    <CommercialSaleModeProvider userId={user.id}>
      <UnitTermsProvider>
        <Outlet />
      </UnitTermsProvider>
    </CommercialSaleModeProvider>
  );
}
