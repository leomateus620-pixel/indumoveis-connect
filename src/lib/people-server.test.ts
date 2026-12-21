import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collect, execute, storePortrait } from "./people.server";
import { digest } from "./people";

const lab = vi.hoisted(() => ({
  rpc: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
  remove: vi.fn(),
  check: vi.fn(),
  create: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: lab.rpc,
    auth: { admin: { createUser: lab.create } },
    storage: { from: () => ({ upload: lab.upload, download: lab.download, remove: lab.remove }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: lab.check }) }) }),
  },
}));
function header(side: number) {
  // Only the framing is exercised here. Browser tests decode real WebP files.
  const bytes = new Uint8Array(30);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("RIFF"));
  view.setUint32(4, 22, true);
  bytes.set(new TextEncoder().encode("WEBPVP8X"), 8);
  view.setUint16(24, side - 1, true);
  view.setUint16(27, side - 1, true);
  return bytes;
}
const blob = (n: number) => btoa(String.fromCharCode(...header(n)));
const images = { original: blob(1080), thumb: blob(160), detail: blob(640) };
const scope = { op: crypto.randomUUID(), ed: crypto.randomUUID() };
const subject = crypto.randomUUID();
beforeEach(() => {
  vi.resetAllMocks();
  lab.upload.mockResolvedValue({ error: null });
  lab.download.mockImplementation((key: string) => ({
    data: { arrayBuffer: async () => header(key.endsWith("thumb.webp") ? 160 : 640).buffer },
  }));
  lab.check.mockResolvedValue({ data: null, error: null });
  lab.rpc.mockResolvedValue({ data: null, error: null });
});
describe("Operações privadas do cadastro", () => {
  it("autoriza antes de consultar o lote ou criar contas", async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: false }) } as unknown as SupabaseClient;
    await expect(
      execute(scope.op, db, {
        action: "preview",
        ed: scope.ed,
        destination: "test.invalid",
        source: "{}",
      }),
    ).rejects.toThrow();
    expect(lab.rpc).not.toHaveBeenCalled();
    expect(lab.create).not.toHaveBeenCalled();
  });
  it("uma prévia de link não consome a retirada", async () => {
    const response = await collect(new Request("https://example.invalid/api/retirada"));
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(lab.rpc).not.toHaveBeenCalled();
  });
  it("verifica as duas cópias antes de ativar uma referência", async () => {
    await storePortrait(scope, subject, 3, images, "Origem de teste", {
      hash: await digest(header(1080)),
      size: 1080,
    });
    expect(lab.download).toHaveBeenCalledTimes(2);
    expect(lab.rpc).toHaveBeenCalledWith(
      "person_change",
      expect.objectContaining({ subject, expected: 3, action_key: "portrait" }),
    );
    expect(lab.remove).not.toHaveBeenCalled();
  });
  it("limpa somente a primeira variante nova após falha no segundo upload", async () => {
    lab.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: true });
    await expect(storePortrait(scope, subject, 1, images, "Teste de falha")).rejects.toThrow();
    expect(lab.remove).toHaveBeenCalledWith([lab.upload.mock.calls[0][0]]);
    expect(lab.rpc).not.toHaveBeenCalled();
  });
  it("reconcilia resposta perdida sem apagar objeto referenciado", async () => {
    lab.rpc.mockResolvedValue({ error: true });
    lab.check.mockResolvedValue({ data: { id: subject }, error: null });
    await storePortrait(scope, subject, 3, images, "Teste resposta");
    expect(lab.remove).not.toHaveBeenCalled();
  });
  it("bloqueia divergência entre arquivo e manifesto antes do envio", async () => {
    await expect(
      storePortrait(scope, subject, 3, images, "Teste hash", { hash: "0".repeat(64), size: 1080 }),
    ).rejects.toThrow();
    expect(lab.upload).not.toHaveBeenCalled();
  });
});
