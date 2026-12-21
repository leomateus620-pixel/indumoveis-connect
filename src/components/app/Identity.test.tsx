import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { identityChanged, qk, useIdentitySync } from "@/lib/api";
import { Portrait } from "./Identity";

const download = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ download }) } },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  download.mockReset();
});

function clientFor(id: string) {
  const qc = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  qc.setQueryData(qk.edition, { id: "edition" });
  qc.setQueryData(qk.me(undefined), { id, roles: ["operacao"], perms: {} });
  return qc;
}

describe("Identidade nas superfícies autenticadas", () => {
  it("compartilha uma miniatura, renova o retrato e libera as URLs ao trocar de sessão", async () => {
    const qc = clientFor("operator");
    let serial = 0;
    const revoke = vi.fn();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL() {
          return "blob:test-" + ++serial;
        }
        static override revokeObjectURL = revoke;
      },
    );
    // O laboratório torna os dois consumidores visíveis simultaneamente.
    vi.stubGlobal("IntersectionObserver", undefined);
    download.mockImplementation(async () => ({ data: new Blob(["picture"]) }));
    const view = (portrait: string) => (
      <QueryClientProvider client={qc}>
        <Portrait person={{ name: "Nome Sintético", portrait }} />
        <Portrait person={{ name: "Nome Sintético", portrait }} />
      </QueryClientProvider>
    );
    const { container, rerender, unmount } = render(view("first"));
    const sources = () => [...container.querySelectorAll("img")].map((img) => img.src);
    await waitFor(() => expect(sources()).toHaveLength(2));
    expect(download).toHaveBeenCalledTimes(1);
    const first = sources();
    rerender(view("second"));
    await waitFor(() => expect(sources()).toHaveLength(2));
    expect(download).toHaveBeenCalledTimes(2);
    expect(download).toHaveBeenLastCalledWith("second/thumb.webp");
    for (const url of first) {
      expect(revoke).toHaveBeenCalledWith(url);
      expect(sources()).not.toContain(url);
    }
    const previous = sources();
    download.mockResolvedValue({ data: null, error: new Error("Acesso negado") });
    await act(async () => {
      qc.setQueryData(qk.me(undefined), { id: "other", roles: [], perms: {} });
    });
    await waitFor(() => expect(download).toHaveBeenCalledTimes(3));
    expect(sources()).toHaveLength(0);
    expect(container.textContent).toBe("NSNS");
    for (const url of previous) expect(revoke).toHaveBeenCalledWith(url);
    unmount();
    qc.clear();
  });

  it("atualiza identidades em duas abas sem invalidar valores comerciais ou a sessão", async () => {
    const clients = [clientFor("reader"), clientFor("reader")];
    const keys = [
      "profiles",
      "central",
      "eco-attendees",
      "agenda_people",
      "ecosystem",
      "organization",
    ];
    for (const client of clients) {
      for (const key of [...keys, "commercial-lots"]) client.setQueryData(qk.list(key), []);
      client.setQueryData(["auth", "session"], true);
    }
    function Listener() {
      useIdentitySync();
      return null;
    }
    const { unmount } = render(
      <>
        {clients.map((client, index) => (
          <QueryClientProvider key={index} client={client}>
            <Listener />
          </QueryClientProvider>
        ))}
      </>,
    );
    identityChanged();
    await waitFor(() => {
      for (const client of clients) {
        expect(client.getQueryState(qk.me(undefined))?.isInvalidated).toBe(true);
        for (const key of keys)
          expect(client.getQueryState(qk.list(key))?.isInvalidated).toBe(true);
        expect(client.getQueryState(qk.list("commercial-lots"))?.isInvalidated).toBe(false);
        expect(client.getQueryState(["auth", "session"])?.isInvalidated).toBe(false);
      }
    });
    unmount();
    clients.forEach((client) => client.clear());
  });
});
