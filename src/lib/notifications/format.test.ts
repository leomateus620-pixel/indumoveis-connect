import { describe, expect, it } from "vitest";
import { buildGoogleEvent, buildNotification, resolveRecipients } from "./format";

describe("resolveRecipients", () => {
  it("inclui participantes e criador, sem duplicar e sem quem fez a ação", () => {
    expect(resolveRecipients(["a", "b", "a"], "c", "b").sort()).toEqual(["a", "c"]);
    expect(resolveRecipients(["a"], "a", null)).toEqual(["a"]);
  });
});

describe("buildNotification", () => {
  it("usa horário local da edição na inclusão", () => {
    const n = buildNotification("added", { title: "Reunião", start_at: "2027-05-14T18:00:00Z", timezone: "America/Sao_Paulo" });
    expect(n.title).toBe("Você foi incluído(a): Reunião — 14/05/2027, 15:00");
  });
});

describe("buildGoogleEvent", () => {
  const base = { id: "x", title: "T", timezone: "America/Sao_Paulo" };
  it("sem fim usa +1 hora", () => {
    const e = buildGoogleEvent({ ...base, start_at: "2027-05-14T18:00:00Z" }, "https://s");
    expect(e.end).toEqual({ dateTime: "2027-05-14T19:00:00.000Z", timeZone: "America/Sao_Paulo" });
  });
  it("dia todo usa data local com fim exclusivo no dia seguinte", () => {
    const e = buildGoogleEvent({ ...base, all_day: true, start_at: "2027-05-15T02:00:00Z" }, "https://s");
    expect(e.start).toEqual({ date: "2027-05-14" });
    expect(e.end).toEqual({ date: "2027-05-15" });
  });
  it("marca o id da atividade e os lembretes pedidos", () => {
    const e = buildGoogleEvent({ ...base, start_at: "2027-05-14T18:00:00Z" }, "https://s");
    expect(e.extendedProperties.private.indumoveis_activity_id).toBe("x");
    expect(e.reminders.overrides.map((o) => o.minutes)).toEqual([1440, 120, 60]);
  });
});
