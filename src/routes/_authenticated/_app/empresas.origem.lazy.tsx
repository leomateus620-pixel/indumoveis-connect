import { createLazyFileRoute } from "@tanstack/react-router";
import { OriginPage } from "@/features/exhibitor-origin/OriginPage";

export const Route = createLazyFileRoute("/_authenticated/_app/empresas/origem")({
  component: OriginRoute,
});

function OriginRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <OriginPage
      search={search}
      onSearch={(patch) => {
        void navigate({
          to: ".",
          search: (current) => ({ ...current, ...patch }),
          resetScroll: false,
          replace: true,
        });
      }}
    />
  );
}
