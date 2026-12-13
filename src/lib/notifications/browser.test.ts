import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmPushToken, detectPushState, requestPushToken, storedToken } from "../push-client";

const fake = vi.hoisted(() => ({ token: "teste-local-do-dispositivo" }));
vi.mock("firebase/app", () => ({ getApps: () => [{}] }));
vi.mock("firebase/messaging", () => ({
  getMessaging: () => ({}),
  getToken: async () => fake.token,
  isSupported: async () => true,
}));

describe("Confirmação de dispositivo no navegador", () => {
  beforeEach(() => {
    vi.stubGlobal("Notification", { permission: "granted" });
    vi.stubGlobal("navigator", { serviceWorker: { register: async () => ({}) } });
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });
  it("o token do FCM só fica ativo depois de confirmado no perfil atual", async () => {
    expect(await requestPushToken()).toEqual({ token: fake.token });
    expect(storedToken()).toBeNull();
    confirmPushToken(fake.token);
    expect(await detectPushState(async (t) => t === fake.token)).toBe("enabled");
    expect(await detectPushState(async () => false)).toBe("available");
    await expect(
      detectPushState(async () => {
        throw new Error("Consulta indisponível");
      }),
    ).rejects.toThrow("Consulta indisponível");
  });
});

const origin = "https://agenda.example.invalid";
const id = "11111111-1111-4111-8111-111111111111";
const worker = readFileSync("public/firebase-messaging-sw.js", "utf8");

function setup(open: { url: string; focus(): Promise<void> }[] = []) {
  const listeners = new Map<string, (event: unknown) => void>();
  const clients = { matchAll: async () => open, openWindow: vi.fn() };
  const order: string[] = [];
  const messaging = { onBackgroundMessage: vi.fn() };
  runInNewContext(worker, {
    URL,
    self: {
      clients,
      location: { origin },
      addEventListener(key: string, fn: (event: unknown) => void) {
        listeners.set(key, fn);
        order.push(key);
      },
    },
    importScripts: () => order.push("firebase"),
    firebase: { initializeApp: vi.fn(), messaging: () => messaging },
  });
  const click = async (data: object) => {
    const waitUntil = vi.fn(),
      stopImmediatePropagation = vi.fn();
    listeners.get("notificationclick")?.({
      notification: { data, close: vi.fn() },
      waitUntil,
      stopImmediatePropagation,
    });
    await waitUntil.mock.calls[0]?.[0];
    expect(stopImmediatePropagation).toHaveBeenCalledOnce();
  };
  return { clients, order, click };
}

describe("Clique no aviso do service worker", () => {
  it("ouve antes do SDK e abre o ID sem substituir uma edição em andamento em outra aba", async () => {
    const context = setup([{ url: origin + "/agenda", focus: vi.fn() }]);
    expect(context.order[0]).toBe("notificationclick");
    const path = "/agenda?activity=" + id;
    await context.click({ FCM_MSG: { data: { path } } });
    expect(context.clients.openWindow).toHaveBeenCalledWith(origin + path);
  });
  it("focaliza o detalhe já aberto sem duplicar janelas", async () => {
    const path = "/agenda?activity=" + id;
    const focus = vi.fn();
    const context = setup([{ url: origin + path, focus }]);
    await context.click({ path });
    expect(focus).toHaveBeenCalledOnce();
    expect(context.clients.openWindow).not.toHaveBeenCalled();
  });
  it("aceita somente a rota local e um identificador de atividade válido", async () => {
    const context = setup();
    for (const path of [
      "//outra.invalid",
      "https://outra.invalid/agenda?activity=" + id,
      "/agenda?activity=abc",
      "/portal",
    ]) {
      await context.click({ path });
      expect(context.clients.openWindow).toHaveBeenLastCalledWith(origin + "/agenda");
    }
  });
});
