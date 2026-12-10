import { describe, expect, it } from "vitest";
import {
  createLimiter,
  isStaleReading,
  shouldSkipRead,
  STALE_READING_MS,
} from "./document-summary";

const now = Date.parse("2027-05-01T12:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("leitura em andamento", () => {
  it("lendo recente não refaz na chamada automática", () => {
    const prev = { status: "lendo" as const, source_hash: "h", updated_at: ago(60_000) };
    expect(shouldSkipRead(prev, "h", false, now)).toBe(true);
    expect(isStaleReading(prev, now)).toBe(false);
  });
  it("lendo parado há mais de 3 min refaz e libera o botão", () => {
    const prev = {
      status: "lendo" as const,
      source_hash: "h",
      updated_at: ago(STALE_READING_MS + 1),
    };
    expect(shouldSkipRead(prev, "h", false, now)).toBe(false);
    expect(isStaleReading(prev, now)).toBe(true);
  });
  it("forçar sempre relê; arquivo novo relê", () => {
    const prev = { status: "pronto" as const, source_hash: "h", updated_at: ago(1) };
    expect(shouldSkipRead(prev, "h", true, now)).toBe(false);
    expect(shouldSkipRead(prev, "x", false, now)).toBe(false);
    expect(shouldSkipRead(prev, "h", false, now)).toBe(true);
  });
});

describe("fila de resumos", () => {
  it("roda no máximo 2 ao mesmo tempo", async () => {
    const limit = createLimiter(2);
    let active = 0;
    let peak = 0;
    const jobs = Array.from({ length: 6 }, (_, i) =>
      limit(async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        return i;
      }),
    );
    expect(await Promise.all(jobs)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(peak).toBe(2);
  });
});
