import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyResponse, sendToDevice } from "./fcm.server";
import { generateKeyPairSync } from "node:crypto";

describe("FCM por dispositivo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("distingue erros temporários, carga inválida e token revogado", async () => {
    const error = (status: number, code: string) =>
      Response.json(
        { error: { details: [{ errorCode: code }], message: "dado sensível" } },
        { status, headers: { "Retry-After": "135" } },
      );
    expect(await classifyResponse(error(429, "QUOTA_EXCEEDED"))).toMatchObject({
      status: "retry",
      retryAfter: 135,
    });
    expect(await classifyResponse(error(503, "UNAVAILABLE"))).toMatchObject({ status: "retry" });
    expect(await classifyResponse(error(400, "INVALID_ARGUMENT"))).toEqual({
      status: "terminal",
      reason: "FCM_400",
    });
    expect(await classifyResponse(error(404, "NOT_FOUND"))).toMatchObject({ status: "terminal" });
    expect(await classifyResponse(error(404, "UNREGISTERED"))).toMatchObject({
      status: "stale_token",
    });
    expect(await classifyResponse(Response.json({}))).toMatchObject({ status: "retry" });
    expect(await classifyResponse(Response.json({ name: "projects/demo/messages/123" }))).toEqual({
      status: "accepted",
      receipt: "projects/demo/messages/123",
    });
  });
  it("envia um link da própria Agenda e uma tag estável, sem duplicar a notificação", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    vi.stubEnv(
      "FIREBASE_SERVICE_ACCOUNT_JSON",
      JSON.stringify({
        client_email: "qa@example.test",
        private_key: privateKey.export({ format: "pem", type: "pkcs8" }),
      }),
    );
    vi.stubEnv("SITE_URL", "https://indumoveis.example.test/");
    const network = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: "fake", expires_in: 3600 }))
      .mockResolvedValueOnce(Response.json({ name: "projects/demo/messages/accepted" }))
      .mockRejectedValueOnce(new TypeError("rede"));
    vi.stubGlobal("fetch", network);
    const options = {
      activityId: "a",
      kind: "added",
      path: "/agenda?activity=a",
      title: "Agenda",
      body: "Montagem",
      tag: "registro",
    };
    expect(await sendToDevice("teste", options)).toMatchObject({ status: "accepted" });
    expect(JSON.parse(network.mock.calls[1][1].body).message.webpush).toMatchObject({
      fcm_options: { link: "https://indumoveis.example.test/agenda?activity=a" },
      notification: { tag: "registro" },
    });
    expect(await sendToDevice("teste", options)).toMatchObject({
      status: "retry",
      reason: "transport",
    });
  });
});
