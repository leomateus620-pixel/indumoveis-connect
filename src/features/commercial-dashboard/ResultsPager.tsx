import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { count, moveToResults } from "./presentation";

export function useResultsPage<T>(
  items: T[],
  size: number,
  rowKey: (row: T) => string,
  selected?: string,
) {
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [page, setPage] = useState(0);
  const [lastSeen, mark] = useState(selected);
  const last = Math.max(0, Math.ceil(items.length / size) - 1);
  const linked = selected ? items.findIndex((row) => rowKey(row) === selected) : -1;
  const current = linked >= 0 ? Math.floor(linked / size) : Math.min(last, page);
  const start = current * size;
  useEffect(() => {
    if (selected) {
      setPage(current);
      mark(selected);
    }
  }, [selected, current]);
  function move(next: number) {
    setPage(next);
    moveToResults(heading.current);
  }
  return {
    heading,
    currentKey: selected ?? lastSeen,
    recordTrigger: () => {
      trigger.current =
        document.activeElement instanceof HTMLElement && document.activeElement !== document.body
          ? document.activeElement
          : null;
    },
    restore: () => {
      (trigger.current?.isConnected ? trigger.current : heading.current)?.focus({
        preventScroll: true,
      });
    },
    reset: () => setPage(0),
    rows: items.slice(start, start + size),
    range: items.length
      ? `${count(start + 1)}–${count(Math.min(start + size, items.length))} de ${count(items.length)}`
      : "Sem resultados",
    pager: last > 0 && (
      <nav className="cd-pagination" aria-label="Páginas de resultados">
        <Button variant="outline" disabled={!current} onClick={() => move(current - 1)}>
          <ArrowLeft aria-hidden="true" /> Anterior
        </Button>
        <span>
          {count(current + 1)} de {count(last + 1)}
        </span>
        <Button variant="outline" disabled={current === last} onClick={() => move(current + 1)}>
          Próxima <ArrowRight aria-hidden="true" />
        </Button>
      </nav>
    ),
  };
}
