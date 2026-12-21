import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  qk,
  useActivities,
  useCommercialDetails,
  useCommercialLots,
  useCommercialOverview,
  useCommercialSale,
  useDbMutation,
  useMapDealSpaces,
} from "./api";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

function session(id: string, admin = true, finance = true) {
  return {
    id,
    roles: [admin ? "admin" : "consulta"],
    perms: {
      mapa: { read: true },
      comercial: { read: true },
      empresas: { read: true },
      contratos: { read: true },
      financeiro: { read: finance },
      agenda: { read: false },
    },
  };
}

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(qk.edition, { id: "edicao-um" });
  client.setQueryData(qk.me(undefined), session("ana"));
  return {
    client,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  };
}

// Os observadores desativados deixam as chaves dos hooks reais no cache sem
// usar a rede. É possível inspecionar a invalidação antes de qualquer refetch.
function useReadModels() {
  useCommercialOverview(false);
  useCommercialDetails("p3", false);
  useCommercialDetails("p8", false);
  useCommercialLots("p3", false, false);
  useCommercialLots("p3", false, true);
  useCommercialSale("venda", false);
  useMapDealSpaces("venda", false);
  useActivities();
}

describe("cache da Agenda e das quatro famílias comerciais", () => {
  it("isola apresentação, segmento, conta, administração, financeiro e edição", () => {
    const { client, wrapper } = setup();
    const counts = () =>
      [
        "commercial-overview",
        "commercial-details",
        "commercial-lots",
        "commercial-sale",
        "deal",
        "activities",
      ].map((name) => client.getQueryCache().findAll({ queryKey: qk.list(name) }).length);
    const { rerender, unmount } = renderHook(useReadModels, { wrapper });
    expect(counts()).toEqual([1, 2, 2, 1, 1, 1]);
    client.setQueryData(qk.me(undefined), session("bruno"));
    rerender();
    expect(counts()).toEqual([2, 4, 4, 2, 2, 2]);
    client.setQueryData(qk.me(undefined), session("bruno", false));
    rerender();
    expect(counts()).toEqual([3, 6, 6, 3, 3, 3]);
    client.setQueryData(qk.me(undefined), session("bruno", false, false));
    rerender();
    expect(counts()).toEqual([4, 8, 8, 4, 4, 3]);
    client.setQueryData(qk.edition, { id: "edicao-dois" });
    rerender();
    expect(counts()).toEqual([5, 10, 10, 5, 5, 4]);
    unmount();
    client.clear();
  });

  it("invalida as projeções após confirmação e conserva o cache se a gravação falhar", async () => {
    const { client, wrapper } = setup();
    const modelsView = renderHook(useReadModels, { wrapper });
    modelsView.unmount();
    const { result, unmount } = renderHook(
      () => {
        return useDbMutation(async (accept: boolean) => {
          if (!accept) throw new Error("Conflito");
          return "ok";
        });
      },
      { wrapper },
    );
    const models = client
      .getQueryCache()
      .getAll()
      .filter((q) => q.queryKey[1] !== "me" && q.queryKey[1] !== "edition");
    expect(models).toHaveLength(10);
    expect(models.some((q) => q.queryKey[1] === "profiles" && q.queryKey[2] === "agenda")).toBe(
      true,
    );
    expect(models.some((q) => q.queryKey[1] === "eco-attendees")).toBe(true);
    for (const q of models) client.setQueryData(q.queryKey, []);
    client.setQueryData(["auth", "session"], true);
    await act(async () => {
      await expect(result.current.mutateAsync(false)).rejects.toThrow("Conflito");
      expect(models.every((q) => !q.state.isInvalidated)).toBe(true);
      await result.current.mutateAsync(true);
    });
    expect(models.every((q) => q.state.isInvalidated)).toBe(true);
    expect(client.getQueryState(["auth", "session"])?.isInvalidated).toBe(false);
    unmount();
    client.clear();
  });
});
