import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { Route } from "@/routes/_authenticated/mapa";

const state = vi.hoisted(() => ({
  user: "first",
  edition: "one",
  route: "/_authenticated/mapa",
  search: {},
  mounted: vi.fn(),
  disposed: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: (id: string) => (options: object) => ({
    id,
    options,
    useSearch: () => state.search,
    useRouteContext: () => ({ user: { id: state.user } }),
  }),
  useMatches: ({ select }: { select: (matches: { routeId: string }[]) => unknown }) =>
    select([{ routeId: state.route }]),
  useRouterState: () => state.route,
  Outlet: () => <p>Interior aberto</p>,
}));
vi.mock("@/components/app/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/lib/api", () => ({ useEdition: () => ({ data: { id: state.edition } }) }));
vi.mock("./ParkPage", () => ({
  ParkPage: ({ active }: { active: boolean }) => {
    useEffect(() => {
      state.mounted();
      return () => {
        state.disposed();
      };
    }, []);
    return <canvas data-testid="scene" data-active={active} />;
  },
}));

afterEach(cleanup);
describe("sessão do parque", () => {
  it("carrega o exterior na primeira visita e descarta a instância ao trocar edição ou usuário", async () => {
    const Layout = Route.options.component as React.ComponentType;
    state.route = "/_authenticated/mapa/pavilhoes/8/interior";
    const ui = render(<Layout />);
    expect(screen.getByText("Interior aberto")).toBeVisible();
    expect(state.mounted).not.toHaveBeenCalled();
    state.route = "/_authenticated/mapa";
    ui.rerender(<Layout />);
    const initial = await screen.findByTestId("scene");
    state.route = "/_authenticated/mapa/pavilhoes/13/interior";
    ui.rerender(<Layout />);
    expect(initial.closest("[inert]")).toHaveAttribute("hidden");
    state.edition = "two";
    ui.rerender(<Layout />);
    expect(state.disposed).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("scene")).toBeNull();
    state.route = "/_authenticated/mapa";
    ui.rerender(<Layout />);
    const next = await screen.findByTestId("scene");
    expect(next).not.toBe(initial);
    state.user = "second";
    ui.rerender(<Layout />);
    await waitFor(() => expect(state.mounted).toHaveBeenCalledTimes(3));
    expect(state.disposed).toHaveBeenCalledTimes(2);
    ui.unmount();
    expect(state.disposed).toHaveBeenCalledTimes(3);
  });
});
