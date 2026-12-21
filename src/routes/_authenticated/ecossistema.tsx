import { createFileRoute, Link, lazyRouteComponent } from "@tanstack/react-router";
import { AccessGate, Notice } from "@/components/app/AccessGate";
import { matchDestination, canOpen } from "@/lib/navigation";

const Scene = lazyRouteComponent(
  () => import("@/features/ecosystem/EcosystemPage"),
  "EcosystemPage",
);
export const Route = createFileRoute("/_authenticated/ecossistema")({
  head: () => ({ meta: [{ title: "Ecossistema — Sistema Indumóveis" }] }),
  validateSearch: (s: Record<string, unknown>) => {
    const id = (v: unknown) =>
      v === undefined
        ? undefined
        : typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v)
          ? v.toLowerCase()
          : "invalid";
    return {
      area: id(s.area),
      person: id(s.person),
      people: s.people === true || s.people === "true" ? true : undefined,
    } as { area?: string; person?: string; people?: boolean };
  },
  component: Page,
});
function Page() {
  const search = Route.useSearch(),
    navigate = Route.useNavigate(),
    { user } = Route.useRouteContext();
  const destination = matchDestination("/ecossistema")!;
  return (
    <AccessGate userId={user.id}>
      {(me) =>
        canOpen(me.perms, destination, me.roles.includes("admin")) ? (
          <Scene
            key={user.id}
            userId={user.id}
            selection={search}
            change={(next) =>
              void navigate({ to: ".", search: next, replace: true, resetScroll: false })
            }
          />
        ) : (
          <Notice title="Acesso restrito ao Ecossistema">
            <Link to="/portal">Voltar ao Portal</Link>
          </Notice>
        )
      }
    </AccessGate>
  );
}
