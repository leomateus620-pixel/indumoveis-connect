import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MoveRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { monthBounds, timeInZone, type AgendaItem } from "@/lib/agenda";
import {
  civilOffset,
  durationLabel,
  monthCounts,
  nextAgendaDate,
  type AgendaWeek,
} from "@/lib/agenda-week";

import { dayLabel, weekdays, months } from "@/lib/agenda-presentation";

type PeriodProps = {
  month: string;
  today: string;
  items: AgendaItem[];
  partial: boolean;
  onMonth: (month: string) => void;
  onDay: (day: string) => void;
};

export function AgendaPeriod({ month, today, items, partial, onMonth, onDay }: PeriodProps) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(month.slice(0, 4));
  const grid = useRef<HTMLDivElement>(null);
  const validYear = /^[1-9]\d{3}$/.test(year);
  const cursor = validYear ? Number(year) : Number(month.slice(0, 4));
  const current = Number(month.slice(5)) - 1;
  const counts = useMemo(() => monthCounts(items, cursor), [items, cursor]);
  const { start, end } = monthBounds(month);
  const next = nextAgendaDate(items, end);
  const change = (value: string) => {
    setOpen(false);
    onMonth(value);
  };
  const go = (date: string) => {
    setOpen(false);
    onDay(date);
  };
  const stepYear = (n: number) => setYear(String(Math.max(1000, Math.min(9999, cursor + n))));
  const keyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - 3,
      ArrowDown: index + 3,
      Home: 0,
      End: 11,
      PageUp: index - 12,
      PageDown: index + 12,
    };
    if (!(e.key in target)) return;
    e.preventDefault();
    const to = target[e.key];
    if (to < 0 || to > 11) stepYear(to < 0 ? -1 : 1);
    grid.current?.querySelectorAll("button")[(to + 12) % 12]?.focus();
  };
  return (
    <div className="agenda-month-nav">
      <Popover
        open={open}
        onOpenChange={(value) => {
          if (value) setYear(month.slice(0, 4));
          setOpen(value);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className="agenda-period-choice"
            aria-label={`Escolher mês, ${months[current]} ${month.slice(0, 4)}`}
          >
            {months[current]} <span>{month.slice(0, 4)}</span>
            <ChevronDown aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="agenda-month-picker"
          aria-label="Escolher período"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            grid.current?.querySelectorAll("button")[current]?.focus();
          }}
        >
          <div className="agenda-year">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Ano anterior"
              disabled={cursor <= 1000}
              onClick={() => stepYear(-1)}
            >
              <ChevronLeft />
            </Button>
            <input
              inputMode="numeric"
              aria-label="Ano"
              value={year}
              maxLength={4}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
              onBlur={() => setYear(String(cursor))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  // Enter leva à grade. O mesmo gesto não pode ativar o mês recém-focado.
                  e.preventDefault();
                  if (validYear) grid.current?.querySelectorAll("button")[current]?.focus();
                }
                if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                  e.preventDefault();
                  stepYear(e.key === "ArrowUp" ? 1 : -1);
                }
              }}
            />
            <Button
              size="icon"
              variant="ghost"
              aria-label="Próximo ano"
              disabled={cursor >= 9999}
              onClick={() => stepYear(1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="agenda-months" ref={grid}>
            {months.map((name, index) => {
              const id = `${cursor}-${String(index + 1).padStart(2, "0")}`;
              const active = today.startsWith(id);
              return (
                <button
                  type="button"
                  key={name}
                  aria-current={active ? "date" : undefined}
                  aria-pressed={month === id}
                  aria-description={`${name} de ${cursor}${active ? ", mês atual" : ""}${partial ? "" : `, ${counts[index]} ${counts[index] === 1 ? "evento" : "eventos"}`}`}
                  onClick={() => change(id)}
                  onKeyDown={(e) => keyDown(e, index)}
                >
                  {name.slice(0, 3)}
                  {!partial && <small>{counts[index]}</small>}
                </button>
              );
            })}
          </div>
          <div className="agenda-picker-footer">
            <Button variant="ghost" onClick={() => go(today)}>
              Hoje
            </Button>
            {next && (
              <Button variant="ghost" onClick={() => go(next)}>
                Próximo período com eventos
                <ArrowRight />
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      <div className="agenda-month-actions">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Mês anterior"
          disabled={month === "1000-01"}
          onClick={() => onMonth(civilOffset(start, -1).slice(0, 7))}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Próximo mês"
          disabled={month === "9999-12"}
          onClick={() => onMonth(civilOffset(end, 1).slice(0, 7))}
        >
          <ChevronRight />
        </Button>
        <Button variant="outline" size="sm" onClick={() => onDay(today)}>
          Hoje
        </Button>
      </div>
    </div>
  );
}

type WeekProps = {
  week: AgendaWeek;
  today: string;
  selected?: string;
  timeZone: string;
  own: boolean;
  partial: boolean;
  scope: string[];
  onDay: (date: string) => void;
  onWeek: (date: string) => void;
  onNext: (item: AgendaItem) => void;
};

export function AgendaWeekStrip({
  week,
  today,
  selected,
  timeZone,
  own,
  partial,
  scope,
  onDay,
  onWeek,
  onNext,
}: WeekProps) {
  const { start, days, next } = week;
  const finish = days[6].date;
  const from = dayLabel(start, {
    day: "numeric",
    month: start.slice(0, 7) === finish.slice(0, 7) ? undefined : "short",
  });
  const until = dayLabel(finish, { day: "numeric", month: "short" });
  const max = Math.max(1, ...days.map((day) => day.count));
  const showNumbers = !partial || week.count > 0;
  const notes = [
    week.withoutDuration && `${week.withoutDuration} sem duração`,
    week.completed && `${week.completed} ${week.completed === 1 ? "concluída" : "concluídas"}`,
    week.cancelled &&
      `${week.cancelled} ${week.cancelled === 1 ? "cancelado" : "cancelados"} fora da carga`,
    week.unscheduled && `${week.unscheduled} sem data na edição`,
  ].filter(Boolean);
  return (
    <section className="agenda-week" aria-label={own ? "Sua semana" : "Semana da equipe"}>
      <div className="agenda-week-head">
        <div className="agenda-week-title">
          <h2>{own ? "Sua semana" : "Semana da equipe"}</h2>
          <div>
            <button
              type="button"
              aria-label="Semana anterior"
              onClick={() => onWeek(civilOffset(start, -7))}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              {from} a {until}
            </span>
            <button
              type="button"
              aria-label="Próxima semana"
              onClick={() => onWeek(civilOffset(start, 7))}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="agenda-week-number">
          <span>Compromissos</span>
          <strong>{showNumbers ? week.count : "—"}</strong>
        </div>
        <div className="agenda-week-number">
          <span>Horas programadas</span>
          <strong>{showNumbers ? durationLabel(week.minutes) : "—"}</strong>
        </div>
        <div className="agenda-week-upcoming">
          <span>
            <Clock3 aria-hidden /> Próxima atividade
          </span>
          {next ? (
            <button type="button" onClick={() => onNext(next)}>
              <b>
                {next.date === today
                  ? "Hoje"
                  : weekdays[days.findIndex((d) => d.date === next.date)]}{" "}
                {next.allDay ? "· dia inteiro" : timeInZone(next.startAt, timeZone)}
              </b>{" "}
              <span>{next.title}</span>
              <MoveRight aria-hidden />
            </button>
          ) : (
            <p>{partial ? "Consulta incompleta" : "Sem atividade futura na semana"}</p>
          )}
        </div>
      </div>
      <div className="agenda-seven" role="group" aria-label="Programação por dia">
        {days.map(({ date, count, minutes, cancelled }, index) => (
          <button
            type="button"
            key={date}
            aria-current={date === today ? "date" : undefined}
            aria-pressed={date === selected}
            aria-description={`${dayLabel(date)}${date === today ? ", hoje" : ""}${partial ? ", dados parciais" : ""}, ${count} ${count === 1 ? "compromisso" : "compromissos"}, ${durationLabel(minutes)}${cancelled ? `, ${cancelled} com cancelamento` : ""}`}
            onClick={() => onDay(date)}
          >
            <span>{weekdays[index]}</span>
            <strong>{Number(date.slice(8))}</strong>
            <small data-busy={count > 0}>{count || (cancelled ? "×" : partial ? "—" : "0")}</small>
            <i aria-hidden>
              <i style={{ width: `${(count / max) * 100}%` }} />
            </i>
          </button>
        ))}
      </div>
      {(notes.length > 0 || partial || scope.length > 0) && (
        <div className="agenda-week-notes">
          {partial && <strong>Dados parciais</strong>}
          {scope.length > 0 && <span>Filtros · {scope.join(" · ")}</span>}
          {notes.length > 0 && <span>{notes.join(" · ")}</span>}
        </div>
      )}
    </section>
  );
}
