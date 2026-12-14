import { describe, expect, it } from "vitest";
import { buildAgendaItems, filterAgendaItems, groupAgendaItemsAcrossDays } from "./agenda";
import {
  agendaWeek,
  monthCounts,
  moveAgendaMonth,
  nextAgendaDate,
  weekBounds,
} from "./agenda-week";

const zone = "America/Sao_Paulo";
const at = (hour: string) => "2026-12-14T" + hour + ":00-03:00";
const act = (id: string, start: string | null, end: string | null, override = {}) => ({
  id,
  title: id,
  status: "aberta",
  start_at: start,
  end_at: end,
  all_day: false,
  ...override,
});
const items = (
  activities: unknown[],
  inspections: unknown[] = [],
  installments: unknown[] = [],
  timeZone = zone,
) => buildAgendaItems({ activities, inspections, installments, timeZone });

describe("recorte civil da semana", () => {
  it("conta uma vez por origem, sem deduplicar o tempo concomitante", () => {
    const x = act("a", at("09:00"), at("10:00"), {
      activity_assignees: ["a", "b", "c", "d"].map((profile_id) => ({ profile_id })),
    });
    const set = items([
      x,
      x,
      act("b", at("09:30"), at("11:00")),
      act("c", at("00:00"), at("23:59"), { all_day: true }),
      act("d", at("17:00"), null),
      act("e", at("12:00"), at("14:00"), { status: "cancelada" }),
      act("f", null, null),
    ]);
    const week = agendaWeek(set, "2026-12-16", zone, new Date(at("08:00")));
    expect(week).toMatchObject({
      count: 4,
      minutes: 150,
      withoutDuration: 2,
      cancelled: 1,
      unscheduled: 1,
      next: { key: "a" },
    });
    expect(week.days).toHaveLength(7);
    expect(week.days[0]).toMatchObject({ date: "2026-12-14", count: 4, minutes: 150 });
    expect(week.days[6].date).toBe("2026-12-20");
  });
  it("trata o fim à meia-noite como exclusivo e divide uma virada de domingo", () => {
    const cross = act("cross", "2026-12-13T23:30:00-03:00", at("00:30"));
    const exact = act("exact", cross.start_at, at("00:00"));
    const set = items([cross, exact]);
    expect(agendaWeek(set, "2026-12-13", zone)).toMatchObject({ minutes: 60, count: 2 });
    expect(agendaWeek(set, "2026-12-14", zone)).toMatchObject({ minutes: 30, count: 1 });
    expect(groupAgendaItemsAcrossDays(set)["2026-12-14"].map((i) => i.key)).toEqual(["cross"]);
  });
  it("filtra primeiro o conteúdo e alcança o outro mês, inclusive fontes civis e homônimos", () => {
    const set = items(
      [
        act("x", "2026-12-31T23:30:00-03:00", "2027-01-02T00:00:00-03:00", { status: "concluida" }),
        act("y", "2027-01-02T08:00:00-03:00", null),
      ],
      [{ id: "x", scheduled_for: "2027-01-01", status: "agendada" }],
      [{ id: "x", due_date: "2027-01-01", status: "aberta" }],
    );
    expect(agendaWeek(set, "2026-12-31", zone)).toMatchObject({
      count: 4,
      minutes: 1470,
      completed: 1,
      withoutDuration: 3,
    });
    expect(monthCounts(set, 2027)).toEqual([4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(monthCounts(set, 2026)[11]).toBe(1);
    expect(agendaWeek(filterAgendaItems(set, { query: "y" }), "2026-12-31", zone)).toMatchObject({
      count: 1,
    });
    expect(nextAgendaDate(set, "2027-01-01")).toBe("2027-01-02");
  });
  it("limita o dia ao mês e preserva o ano bissexto", () => {
    expect(moveAgendaMonth("2027-01-31", "2027-02")).toBe("2027-02-28");
    expect(moveAgendaMonth("2028-03-31", "2028-02")).toBe("2028-02-29");
    expect(weekBounds("2027-01-01")).toEqual({ start: "2026-12-28", end: "2027-01-04" });
  });
  it("conta horas reais em semana de 167 horas e rejeita intervalos invertidos", () => {
    const tz = "America/New_York",
      start = "2026-03-02T00:00:00-05:00",
      end = "2026-03-09T00:00:00-04:00";
    const set = items(
      [act("horário de verão", start, end), act("inválida", start, "2026-03-01T23:00:00-05:00")],
      [],
      [],
      tz,
    );
    expect(agendaWeek(set, "2026-03-08", tz)).toMatchObject({
      count: 2,
      minutes: 167 * 60,
      withoutDuration: 1,
    });
  });
});
