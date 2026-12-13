import { describe, it, expect, vi } from "vitest";
import { readAgendaPages } from "./agenda-pages";

const page = (ids: string[], count: number | null) => ({
  data: ids.map((id) => ({ id })),
  count,
  error: null,
});

describe("Fontes da Agenda com limite de resposta", () => {
  it("segue o total autorizado mesmo com teto menor do que o pedido", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(page(["a", "b"], 3))
      .mockResolvedValueOnce(page(["c"], 3));
    const result = await readAgendaPages(new AbortController().signal, read);
    expect(result.data).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
    expect(read.mock.calls).toEqual([
      [0, 999],
      [2, 1001],
    ]);
  });
  it("não consulta a página seguinte se a primeira estiver completa", async () => {
    const read = vi.fn().mockResolvedValue(page([], 0));
    expect((await readAgendaPages(new AbortController().signal, read)).data).toEqual([]);
    expect(read).toHaveBeenCalledOnce();
  });
  it.each([page(["a"], 2), page(["b"], 3), page([], 2)])(
    "sinaliza total instável, resposta vazia ou repetida",
    async (last) => {
      const read = vi
        .fn()
        .mockResolvedValueOnce(page(["a"], 2))
        .mockResolvedValueOnce(last);
      await expect(readAgendaPages(new AbortController().signal, read)).rejects.toThrow(
        "Atualize esta fonte",
      );
    },
  );
  it("interrompe a leitura ao trocar de conta ou edição", async () => {
    const controller = new AbortController();
    const read = vi.fn(async () => {
      controller.abort();
      return page(["a"], 3);
    });
    await expect(readAgendaPages(controller.signal, read)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(read).toHaveBeenCalledOnce();
  });
});
