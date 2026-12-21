import { afterEach, describe, expect, it, vi } from "vitest";
import { generateCredential, openVault, deliveryConfigured } from "./credential.server";
import { readSource, suggestedUnit, webpSize, type Line, type Review } from "./people";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function transport() {
  const entries = new Map<string, { value: string; until: number }>();
  let now = 0;
  vi.stubEnv("PEOPLE_REDIS_TOKEN", "test");
  vi.stubEnv(
    "PEOPLE_VAULT_KEY",
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))),
  );
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");
  vi.stubEnv("PEOPLE_REDIS_URL", "https://example.upstash.io");
  vi.stubGlobal("fetch", async (_: string, options: RequestInit) => {
    const [op, key, value, , mode, ttl] = JSON.parse(String(options.body));
    const current = entries.get(key);
    let result: string | number | null = null;
    if (op === "PING") result = "PONG";
    if (op === "SET" && !current && mode === "EX") {
      entries.set(key, { value, until: now + ttl });
      result = "OK";
    }
    if (op === "INCR") {
      result = Number(current?.value ?? 0) + 1;
      entries.set(key, { value: String(result), until: now + 900 });
    }
    if (op === "GETDEL" && current && current.until > now) result = current.value;
    if (op === "GETDEL" || op === "DEL") entries.delete(key);
    return Response.json({ result });
  });
  return {
    entries,
    advance: () => {
      now += 901;
    },
  };
}
describe("Retirada individual", () => {
  it("falha antes de criar uma conta se não houver cofre", () => {
    vi.stubEnv("PEOPLE_VAULT_KEY", "");
    expect(deliveryConfigured()).toBe(false);
    expect(() => openVault()).toThrow();
  });
  it("entrega uma vez sob disputa e não guarda credenciais em claro", async () => {
    const { entries } = transport();
    const vault = openVault();
    await vault.check();
    const first = generateCredential(),
      second = generateCredential();
    expect(first !== second && first.length === 20 && second.length === 20).toBe(true);
    await vault.save("one", first);
    await vault.save("two", second);
    expect(
      [...entries.values()].some((x) => x.value.includes(first) || x.value.includes(second)),
    ).toBe(false);
    await expect(vault.save("one", second)).rejects.toThrow();
    const result = await Promise.allSettled([vault.take("one"), vault.take("one")]);
    expect(result.filter((x) => x.status === "fulfilled" && x.value === first).length).toBe(1);
    await expect(vault.take("one")).rejects.toThrow();
    await vault.revoke("two");
    await expect(vault.take("two")).rejects.toThrow();
  });
  it("recusa a troca de titular, expiração e excesso de tentativas", async () => {
    const { entries, advance } = transport(),
      vault = openVault();
    await vault.save("a", generateCredential());
    entries.set("central:b", entries.get("central:a")!);
    await expect(vault.take("b")).rejects.toThrow();
    advance();
    await expect(vault.take("a")).rejects.toThrow();
    for (let i = 0; i < 4; i++) await expect(vault.take("c")).rejects.toThrow();
    await expect(vault.take("c")).rejects.toThrow("Limite");
  });
});
describe("Prévia da identidade", () => {
  it("não associa candidatos ambíguos nem substitui a unidade por posição", () => {
    const line = { ref: "X01", comparacao_catalogo: "revisar" } as Line;
    const check = { areas: [{ active: true, id: "existing" }] } as Review;
    expect(suggestedUnit(line, check)).toBeNull();
    expect(suggestedUnit({ ...line, comparacao_catalogo: "literal" }, check)).toBe("existing");
    expect(
      suggestedUnit(
        { ...line, comparacao_catalogo: "literal" },
        { ...check, areas: [...check.areas, ...check.areas] },
      ),
    ).toBeNull();
  });
  it("recusa manifesto modificado e contêiner inválido", async () => {
    await expect(readSource("{}")).rejects.toThrow();
    expect(() => webpSize(new Uint8Array(42))).toThrow();
  });
});
