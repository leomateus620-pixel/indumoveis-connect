import { createFileRoute } from "@tanstack/react-router";
import { EcosystemPage } from "@/features/ecosystem/EcosystemPage";

export const Route = createFileRoute("/_authenticated/_app/ecossistema")({
  head: () => ({ meta: [{ title: "Ecossistema — Sistema Indumóveis" }] }),
  validateSearch: (s: Record<string, unknown>) => {
    const id = (v: unknown) =>
      typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;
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
    navigate = Route.useNavigate();
  return (
    <EcosystemPage
      selection={search}
      change={(next) => void navigate({ to: ".", search: next, replace: true, resetScroll: false })}
    />
  );
}
