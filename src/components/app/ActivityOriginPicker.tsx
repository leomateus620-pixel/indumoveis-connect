import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { type ActivitySource } from "@/lib/agenda";
import { useActivityOrigins } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function ActivityOriginPicker({
  kind,
  value,
  locked,
  onChange,
}: {
  kind: ActivitySource;
  value: string;
  locked: boolean;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(text), 180);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, isLoading, isError, refetch } = useActivityOrigins(
    kind,
    value ? "" : debounced,
    value || undefined,
  );
  const selected = data?.find((item) => item.id === value);
  return (
    <div className="activity-editor__origin">
      {!value && (
        <label>
          <Search aria-hidden />
          <Input
            aria-label="Buscar vínculo por nome ou código"
            type="search"
            placeholder="Nome, código ou referência"
            value={text}
            maxLength={120}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      )}
      {isError ? (
        <div role="alert">
          Não foi possível consultar a origem.{" "}
          <Button type="button" variant="link" onClick={() => void refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : isLoading || (!value && text !== debounced) ? (
        <p role="status">Buscando…</p>
      ) : value ? (
        <div className="activity-editor__origin-value">
          <div>
            <b>{selected?.label ?? "Vínculo mantido na origem"}</b>
            {selected?.detail && <span>{selected.detail}</span>}
          </div>
          {!locked && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Trocar registro"
              onClick={() => onChange("")}
            >
              <X />
            </Button>
          )}
        </div>
      ) : data?.length ? (
        <ul aria-label="Registros disponíveis">
          {data.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(item.id);
                  setText("");
                }}
              >
                <b>{item.label}</b>
                <span>{item.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">Nenhum registro encontrado.</p>
      )}
      {!value && data?.length === 40 && <p>Refine a busca para ver outros registros.</p>}
    </div>
  );
}
