import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { CommercialMapWorkspace } from "./CommercialMapWorkspace";
import type { MapHandle, MapRendererProps, MapCameraSnapshot } from "./types";
import { saveParkReturn } from "@/features/pavilion-interior/parkReturn";
import { SaleModeContext } from "@/features/guided-sales/sale-mode-context";
import type { CommercialLot } from "@/lib/commercial";

const commands = vi.hoisted(() => ({
  pan: vi.fn(),
  rotate: vi.fn(),
  zoom: vi.fn(),
  rendererMount: vi.fn(),
}));

vi.mock("./Map2D", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    Map2D: forwardRef<MapHandle, MapRendererProps>(function TestLightMap(props, ref) {
      useImperativeHandle(ref, () => ({
        focus: () => {},
        focusLandmark: () => true,
        zoom: () => {},
        pan: () => {},
        rotate: () => {},
        getTarget: () => [95, 55],
        restoreOverview: () => {},
        restoreCommercial: () => {},
        captureCamera: () => props.initialCamera,
      }));
      return (
        <div
          data-testid="light-map"
          data-selected={props.selectedId ?? ""}
          data-view={props.view}
          data-initial-camera={JSON.stringify(props.initialCamera ?? null)}
          data-sales={Array.from(props.saleSelectedGeometryIds ?? []).join(",")}
        />
      );
    }),
  };
});
vi.mock("./MapRenderer", async () => {
  const { forwardRef, useEffect, useImperativeHandle, useRef } = await import("react");
  return {
    default: forwardRef<MapHandle, MapRendererProps>(function TestRenderer(props, ref) {
      const ready = useRef(props.onReady);
      useImperativeHandle(ref, () => ({
        focus: () => {},
        focusLandmark: () => true,
        zoom: commands.zoom,
        pan: commands.pan,
        rotate: commands.rotate,
        getTarget: () => [95, 55],
        restoreOverview: () => {},
        restoreCommercial: () => {},
      }));
      useEffect(() => {
        commands.rendererMount();
        ready.current();
      }, []);
      return (
        <div
          data-testid="navigation-renderer"
          data-lighting={props.lighting}
          data-quality={props.quality}
          data-numbers={props.showNumbers}
          data-measures={props.lotAnnotations
            ?.filter((lot) => lot.edges.length)
            .map((lot) => [lot.number, ...lot.edges.map((e) => e.text)].join(":"))
            .join("|")}
          data-areas={props.lotAnnotations?.map((lot) => lot.area).join("|")}
          data-selected={props.selectedId ?? ""}
          data-view={props.view}
          data-initial-camera={JSON.stringify(props.initialCamera ?? null)}
          data-sales={Array.from(props.saleSelectedGeometryIds ?? []).join(",")}
        >
          <button onClick={() => props.onSelect("indumoveis:external:lot:01")}>Select A</button>
          <button onClick={() => props.onSelect("indumoveis:external:lot:02")}>Select C</button>
          <button onClick={() => props.onSelect("indumoveis:pavilion:12")}>Select B</button>
          <button onClick={() => props.onDeselect?.()}>Empty ground</button>
          <button onClick={() => props.onManualOrientation?.()}>Manual orbit</button>
        </div>
      );
    }),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1366);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 1366,
    bottom: 768,
    width: 1366,
    height: 768,
    toJSON: () => ({}),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("selection presentation session", () => {
  it("unifies display and layers, preserves the inspected lot, and restores preferences on return", async () => {
    const first = render(<CommercialMapWorkspace />);
    fireEvent.click(await screen.findByRole("button", { name: "Select A" }));
    const display = screen.getByRole("button", { name: "Visualização e camadas" });
    fireEvent.click(display);
    const panel = screen.getByRole("region", { name: "Visualização e camadas" });
    expect(display).toHaveAttribute("aria-expanded", "true");
    expect(display).toHaveAttribute("aria-controls", panel.id);
    const lighting = within(panel).getByRole("combobox", { name: "Iluminação" });
    lighting.focus();
    expect(lighting).toHaveFocus();
    fireEvent.change(lighting, { target: { value: "warm" } });
    fireEvent.change(within(panel).getByRole("combobox", { name: "Qualidade gráfica" }), {
      target: { value: "light" },
    });
    const layers = within(panel).getByRole("region", { name: "Camadas" });
    expect(within(layers).getByText("Disponível")).toBeVisible();
    expect(within(layers).getByText("Vendido")).toBeVisible();
    fireEvent.click(within(layers).getByRole("checkbox", { name: "Números dos lotes" }));
    const map = screen.getByTestId("navigation-renderer");
    expect(map).toHaveAttribute("data-selected", "indumoveis:external:lot:01");
    expect(map).toHaveAttribute("data-lighting", "warm");
    expect(map).toHaveAttribute("data-quality", "light");
    expect(map).toHaveAttribute("data-numbers", "false");
    expect(commands.rendererMount).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(display).toHaveFocus();
    expect(display).toHaveAttribute("aria-expanded", "false");
    expect(map).toHaveAttribute("data-selected", "indumoveis:external:lot:01");
    first.unmount();
    render(<CommercialMapWorkspace />);
    expect(await screen.findByTestId("navigation-renderer")).toHaveAttribute(
      "data-lighting",
      "warm",
    );
  });
  it("intercepts lot clicks only in the opt-in mode without replacing the pavilion inspection", async () => {
    const ids = ["indumoveis:external:lot:01", "indumoveis:external:lot:02"];
    const lots = new Map(
      ids.map((geometryId, i) => [
        geometryId,
        {
          id: `space-${i}`,
          geometryId,
          environmentId: null,
          segmentKey: "external",
          code: `0${i + 1}`,
          areaM2: 203,
          areaPending: false,
          status: "disponivel",
          cornerState: "regular",
          pricingState: "priced",
          grossCents: 10000,
        } satisfies CommercialLot,
      ]),
    );
    function Harness() {
      const [active, setActive] = useState(false);
      const [selectedIds, setSelected] = useState<ReadonlySet<string>>(new Set());
      return (
        <SaleModeContext.Provider
          value={{
            active,
            canUse: true,
            selectedIds,
            resumeSale: () => {},
            toggleMode: () => setActive(!active),
            toggleLot: (lot) => {
              const next = new Set(selectedIds);
              if (next.has(lot.id)) next.delete(lot.id);
              else next.add(lot.id);
              setSelected(next);
              return true;
            },
          }}
        >
          <CommercialMapWorkspace lotsByGeometry={lots} />
        </SaleModeContext.Provider>
      );
    }
    render(<Harness />);
    fireEvent.click(await screen.findByRole("button", { name: "Select A" }));
    const renderer = screen.getByTestId("navigation-renderer");
    expect(renderer).toHaveAttribute("data-selected", ids[0]);
    expect(renderer).toHaveAttribute("data-sales", "");
    fireEvent.click(screen.getByRole("button", { name: "Modo Comercialização" }));
    expect(screen.getByRole("button", { name: "Modo Comercialização" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Explicar seleção para venda" }));
    expect(
      screen.getByText("O verde-petróleo indica os lotes incluídos na seleção para venda."),
    ).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Select A" }));
    fireEvent.click(screen.getByRole("button", { name: "Select C" }));
    expect(renderer).toHaveAttribute("data-selected", "");
    expect(renderer).toHaveAttribute("data-sales", ids.join(","));
    fireEvent.click(screen.getByRole("button", { name: "Select B" }));
    expect(renderer).toHaveAttribute("data-selected", "indumoveis:pavilion:12");
    expect(renderer).toHaveAttribute("data-sales", ids.join(","));
    fireEvent.click(screen.getByRole("button", { name: "Select A" }));
    expect(renderer).toHaveAttribute("data-sales", ids[1]);
    expect(commands.rendererMount).toHaveBeenCalledOnce();
  });
  it("opens a clean lot record from the map and hands only confirmed edge measures to the renderers", async () => {
    const unit = (n: number, measured: boolean) =>
      ({
        id: `space-${n}`,
        geometryId: `indumoveis:external:lot:0${n}`,
        environmentId: null,
        segmentKey: "external",
        code: `0${n}`,
        areaM2: 203,
        areaPending: false,
        status: "disponivel",
        cornerState: "regular",
        pricingState: "priced",
        pricingBasis: "fixed",
        grossCents: 345100,
        policyVersion: 1,
        policySource: "Política 2027.pdf",
        priceSource: { name: "Controle 2027(1).xlsx", page: 7, sha256: "abc" },
        physical: {
          number: n,
          plan: "V1 - Mapa parque Externo (10).pdf",
          page: 1,
          sha256: "5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0",
          street: "Rua Argentina",
          areaEvidence: "Área de 203 m² declarada para o módulo da faixa.",
          measurements: measured
            ? (["frontage", "side"] as const).map((axis) => ({
                axis,
                part: 1,
                value: axis === "side" ? 18 : 11.3,
                status: "confirmed" as const,
                source: "V1 - Mapa parque Externo (10).pdf",
                locator: "p. 1 · Quadra I · face Sul · Rua Argentina",
                evidence: "Módulo da quadra",
                revision: 1,
                verifiedAt: "2026-12-21T00:00:00Z",
              }))
            : [],
        },
        control: {
          row: 7,
          codes: [n],
          area: 203,
          rateCents: 1700,
          quotedCents: 345100,
          source: "Controle 2027(1).xlsx",
          sheet: "Área Externa",
          sha256: "def",
          formula: null,
        },
      }) satisfies CommercialLot;
    const lots = new Map([unit(1, true), unit(2, false)].map((lot) => [lot.geometryId, lot]));
    render(<CommercialMapWorkspace lotsByGeometry={lots} />);
    fireEvent.click(await screen.findByRole("button", { name: "Select A" }));
    expect(screen.getByTestId("navigation-renderer")).toHaveAttribute(
      "data-measures",
      "01:Frente · 11,3 m:Lateral · 18 m",
    );
    expect(screen.getByTestId("navigation-renderer")).toHaveAttribute(
      "data-areas",
      "203 m²|203 m²",
    );
    const record = screen.getByRole("complementary", { name: "Detalhes da área" });
    record.querySelectorAll("details").forEach((node) => (node.open = true));
    const terms = Array.from(record.querySelectorAll(".im-dimensions dt")).map(
      (n) => n.textContent,
    );
    expect(terms).toEqual(["Área", "Frente", "Lateral"]);
    expect(within(record).getByText("11,3 m")).toBeInTheDocument();
    expect(within(record).getByText("18 m")).toBeInTheDocument();
    expect(within(record).getByText("Valor oficial")).toBeInTheDocument();
    expect(record.textContent).not.toMatch(
      /\.pdf|\.xlsx|SHA-256|linha \d|página|p\. \d|\b[FGHIJN]\d{1,3}\b|Origem das medidas|Fontes e revisões|[0-9a-f]{40}/,
    );
    fireEvent.click(screen.getByRole("button", { name: "Select B" }));
    expect(screen.getByRole("complementary", { name: "Detalhes da área" }).textContent).not.toMatch(
      /\.pdf|\.xlsx|Referência/,
    );
  });
  it("exposes keyboard-focusable rotation and zoom controls while help is closed", async () => {
    render(<CommercialMapWorkspace />);
    const right = await screen.findByRole("button", { name: "Girar à direita" });
    expect(screen.queryByText("Como navegar")).toBeNull();
    right.focus();
    expect(right).toHaveFocus();
    fireEvent.click(right);
    fireEvent.click(screen.getByRole("button", { name: "Girar à esquerda" }));
    fireEvent.click(screen.getByRole("button", { name: "Aproximar" }));
    expect(commands.rotate.mock.calls).toEqual([[1], [-1]]);
    expect(commands.zoom).toHaveBeenCalledWith(1.2);
  });
  it("opens walking from the header and returns focus there on both ways out", async () => {
    render(<CommercialMapWorkspace />);
    await screen.findByTestId("navigation-renderer");
    const walking = screen.getByRole("button", { name: "Navegar pelo parque" });
    expect(within(screen.getByRole("banner")).getByText("Navegar pelo parque")).toBeVisible();
    expect(
      within(screen.getByRole("navigation", { name: "Navegação do mapa" })).queryByRole("button", {
        name: "Navegar pelo parque",
      }),
    ).toBeNull();
    fireEvent.click(walking);
    const panel = screen.getByRole("region", { name: "Navegar pelo parque" });
    expect(walking).toHaveAttribute("aria-expanded", "true");
    expect(walking).toHaveAttribute("aria-controls", panel.id);
    expect(within(panel).getByRole("heading")).toHaveFocus();
    fireEvent.click(within(panel).getByRole("button", { name: "Sair da navegação" }));
    await waitFor(() => expect(walking).toHaveFocus());
    expect(walking).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(walking);
    fireEvent.click(walking);
    await waitFor(() => expect(walking).toHaveFocus());
    expect(screen.queryByRole("region", { name: "Navegar pelo parque" })).toBeNull();
  });
  it("keeps lot inspection during help, pans on demand and returns focus before closing the lot", async () => {
    render(<CommercialMapWorkspace />);
    fireEvent.click(await screen.findByRole("button", { name: "Select A" }));
    const help = screen.getByRole("button", { name: "Ajuda de navegação" });
    fireEvent.click(help);
    const panel = screen.getByRole("region", { name: "Ajuda de navegação" });
    expect(within(panel).getByRole("heading", { name: "Como navegar" })).toBeVisible();
    expect(within(panel).getByRole("button", { name: "Fechar ajuda" })).toHaveFocus();
    const direction = within(panel).getByRole("button", { name: "Mover para direita" });
    direction.focus();
    fireEvent.click(direction);
    expect(commands.pan).toHaveBeenCalledWith(1, 0);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(help).toHaveFocus();
    expect(help).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("complementary", { name: "Detalhes da área" })).toBeVisible();
    expect(commands.rendererMount).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("complementary", { name: "Detalhes da área" })).toBeNull();
  });
  it("keeps display and help directly reachable when secondary camera actions are collapsed", async () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue({
      ...document.body.getBoundingClientRect(),
      width: 390,
      right: 390,
    });
    render(<CommercialMapWorkspace />);
    await screen.findByTestId("navigation-renderer");
    const dock = screen.getByRole("navigation", { name: "Navegação do mapa" });
    const more = within(dock).getByRole("button", { name: "Mais ações do mapa" });
    const display = within(dock).getByRole("button", { name: "Visualização e camadas" });
    const help = within(dock).getByRole("button", { name: "Ajuda de navegação" });
    fireEvent.click(more);
    const camera = screen.getByRole("region", { name: "Mais ações do mapa" });
    expect(within(camera).getByRole("button", { name: "Girar à esquerda" })).toBeEnabled();
    fireEvent.click(display);
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("region", { name: "Visualização e camadas" })).toBeVisible();
    fireEvent.click(help);
    const search = screen.getByRole("button", { name: "Buscar lote, pavilhão, via ou estrutura" });
    fireEvent.click(search);
    expect(help).toHaveAttribute("aria-expanded", "false");
    const query = screen.getByRole("textbox", { name: "Lote, pavilhão, via ou estrutura" });
    expect(query).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(search).toHaveFocus();
    fireEvent.click(search);
    expect(query).toHaveFocus();
  });
  it("restores the pre-A view after A to B to Escape without changing the gesture scheme", async () => {
    render(<CommercialMapWorkspace />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Superior" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Superior" }));
    fireEvent.click(screen.getByRole("button", { name: "Select A" }));
    expect(screen.getByTestId("navigation-renderer")).toHaveAttribute(
      "data-selected",
      "indumoveis:external:lot:01",
    );
    fireEvent.click(screen.getByRole("button", { name: "3D" }));
    fireEvent.click(screen.getByRole("button", { name: "Select B" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByTestId("navigation-renderer")).toHaveAttribute("data-selected", "");
    expect(screen.getByRole("button", { name: "Superior" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("combobox", { name: "Gesto de navegação" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Girar mapa" })).toBeNull();
  });
  it("keeps the original free orientation indicator across repeated selection and closes on empty ground", async () => {
    const { rerender } = render(<CommercialMapWorkspace />);
    await waitFor(() => expect(screen.getByRole("button", { name: "3D" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Manual orbit" }));
    fireEvent.click(screen.getByRole("button", { name: "Select A" }));
    fireEvent.click(screen.getByRole("button", { name: "Select A" }));
    fireEvent.click(screen.getByRole("button", { name: "Superior" }));
    rerender(<CommercialMapWorkspace statuses={{ "indumoveis:external:lot:01": "vendido" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Empty ground" }));
    expect(screen.getByTestId("navigation-renderer")).toHaveAttribute("data-view", "perspective");
    expect(screen.getByRole("button", { name: "3D" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Orientação livre")).toBeVisible();
    expect(screen.getByTestId("navigation-renderer")).toHaveAttribute("data-selected", "");
  });
});

describe("return from Pavilhão 1 interior", () => {
  const camera2d: MapCameraSnapshot = { kind: "2d", x: 116, y: 44, width: 28, height: 17 };
  const camera3d: MapCameraSnapshot = { kind: "3d", position: [120, 29, 65], target: [104, 0, 51] };
  const save = (camera: MapCameraSnapshot, orientationFree = false) =>
    saveParkReturn({
      editionId: "current-edition",
      selectionId: "indumoveis:pavilion:1",
      camera,
      view: camera.kind === "2d" ? "top" : "front",
      orientationFree,
      search: { space: "previous-external-space" },
    });

  it("restores a saved 2D park camera without starting the 3D renderer", async () => {
    save(camera2d);
    const { container } = render(<CommercialMapWorkspace editionId="current-edition" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector(".im-map-stage")).toHaveAttribute("data-representation", "2d");
    expect(screen.getByTestId("light-map")).toHaveAttribute(
      "data-selected",
      "indumoveis:pavilion:1",
    );
    expect(screen.getByTestId("light-map")).toHaveAttribute("data-view", "top");
    expect(
      JSON.parse(screen.getByTestId("light-map").getAttribute("data-initial-camera")!),
    ).toEqual(camera2d);
    expect(screen.queryByTestId("navigation-renderer")).not.toBeInTheDocument();
    expect(commands.rendererMount).not.toHaveBeenCalled();
    // The user can explicitly request the heavier representation afterwards.
    expect(screen.getByRole("button", { name: "Oblíqua" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Ajuda de navegação" }));
    const help = screen.getByRole("region", { name: "Ajuda de navegação" });
    expect(within(help).getByText("Arraste a planta ou use as setas abaixo.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Visualização e camadas" }));
    fireEvent.click(screen.getByRole("button", { name: "Tentar visualização 3D" }));
    await screen.findByTestId("navigation-renderer");
    await waitFor(() => expect(commands.rendererMount).toHaveBeenCalledOnce());
  });

  it("keeps Pavilhão 1 selected over a stale external URL selection, then accepts a new selection", async () => {
    save(camera2d);
    const { rerender } = render(
      <CommercialMapWorkspace
        editionId="current-edition"
        externalSelection="indumoveis:external:lot:01"
      />,
    );
    expect(screen.getByTestId("light-map")).toHaveAttribute(
      "data-selected",
      "indumoveis:pavilion:1",
    );
    rerender(
      <CommercialMapWorkspace
        editionId="current-edition"
        externalSelection="indumoveis:external:lot:02"
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("light-map")).toHaveAttribute(
        "data-selected",
        "indumoveis:external:lot:02",
      ),
    );
    expect(
      JSON.parse(screen.getByTestId("light-map").getAttribute("data-initial-camera")!),
    ).toEqual(camera2d);
  });

  it("passes the saved 3D camera and orientation to the renderer on return", async () => {
    save(camera3d);
    render(<CommercialMapWorkspace editionId="current-edition" />);
    const renderer = await screen.findByTestId("navigation-renderer");
    expect(JSON.parse(renderer.getAttribute("data-initial-camera")!)).toEqual(camera3d);
    expect(renderer).toHaveAttribute("data-selected", "indumoveis:pavilion:1");
    expect(renderer).toHaveAttribute("data-view", "front");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Oblíqua" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
  });

  it("preserves a saved free orientation without marking an orientation preset active", async () => {
    save(camera3d, true);
    render(<CommercialMapWorkspace editionId="current-edition" />);
    await screen.findByText("Orientação livre");
    expect(screen.getByTestId("navigation-renderer")).toHaveAttribute("data-view", "front");
    expect(screen.getByRole("button", { name: "Oblíqua" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      JSON.parse(screen.getByTestId("navigation-renderer").getAttribute("data-initial-camera")!),
    ).toEqual(camera3d);
  });

  it("honours a fresh external deep link when park restoration is disabled", async () => {
    save(camera2d);
    render(
      <CommercialMapWorkspace
        editionId="current-edition"
        restorePark={false}
        externalSelection="indumoveis:external:lot:01"
      />,
    );
    const renderer = await screen.findByTestId("navigation-renderer");
    expect(renderer).toHaveAttribute("data-selected", "indumoveis:external:lot:01");
    expect(renderer).toHaveAttribute("data-initial-camera", "null");
    expect(renderer).toHaveAttribute("data-view", "perspective");
  });
});

describe("pavilion interior entry and return", () => {
  it.each([8, 12, 13] as const)("opens P%s and saves park state", async (pavilion) => {
    const open = vi.fn();
    render(
      <CommercialMapWorkspace
        editionId="current-edition"
        initialPavilionNumber={pavilion}
        parkSearch={{ status: "disponivel", deal: "previous-deal" }}
        onOpenInterior={open}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Acesso Interno" }));
    expect(open).toHaveBeenCalledExactlyOnceWith(pavilion);
    const saved = JSON.parse(
      sessionStorage.getItem(`indumoveis:pavilion-${pavilion}:park-return:v1`)!,
    );
    expect(saved).toMatchObject({
      editionId: "current-edition",
      selectionId: `indumoveis:pavilion:${pavilion}`,
      search: { status: "disponivel", deal: "previous-deal" },
    });
    expect(sessionStorage.getItem("indumoveis:pavilion-1:park-return:v1")).toBeNull();
  });

  it("restores the P13 camera when P1 has a newer saved visit", async () => {
    const camera: MapCameraSnapshot = { kind: "2d", x: 211, y: 74, width: 26, height: 16 };
    saveParkReturn({
      editionId: "current-edition",
      selectionId: "indumoveis:pavilion:13",
      camera,
      view: "top",
      orientationFree: false,
    });
    saveParkReturn({
      editionId: "current-edition",
      selectionId: "indumoveis:pavilion:1",
      camera: { kind: "3d", position: [90, 20, 50], target: [75, 0, 40] },
      view: "front",
      orientationFree: false,
    });
    render(<CommercialMapWorkspace editionId="current-edition" initialPavilionNumber={13} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId("light-map")).toHaveAttribute(
      "data-selected",
      "indumoveis:pavilion:13",
    );
    expect(
      JSON.parse(screen.getByTestId("light-map").getAttribute("data-initial-camera")!),
    ).toEqual(camera);
    expect(commands.rendererMount).not.toHaveBeenCalled();
  });
});

it("keeps pavilion sheets without interiors out of the access flow", async () => {
  const open = vi.fn();
  render(
    <CommercialMapWorkspace
      editionId="current-edition"
      externalSelection="indumoveis:pavilion:14"
      onOpenInterior={open}
    />,
  );
  await screen.findByTestId("navigation-renderer");
  expect(screen.queryByRole("button", { name: "Acesso Interno" })).not.toBeInTheDocument();
  expect(open).not.toHaveBeenCalled();
});
