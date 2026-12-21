/* eslint-disable @typescript-eslint/no-explicit-any */
import { Identity } from "./Identity";
import type { Context } from "@/lib/people";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
  CommandEmpty,
} from "@/components/ui/command";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCompanies, useProfiles, useActivities, useCan } from "@/lib/api";
import { FormRow, NativeSelect, StatusBadge } from "./ui";
import { ACTIVITY_STATUS, fmtDate } from "@/lib/format";
import { ActivityDialog } from "./ActivityDialog";
export { ActivityDialog } from "./ActivityDialog";

export const RELATED_LABEL: Record<string, string> = {
  company: "Empresa",
  deal: "Negociação",
  contract: "Contrato",
  inspection: "Vistoria",
  space: "Espaço",
  installment: "Parcela",
};

export function RelatedLink({
  type,
  id,
  children,
}: {
  type: string;
  id: string;
  children: ReactNode;
}) {
  const cls = "font-medium text-primary underline-offset-4 hover:underline";
  switch (type) {
    case "company":
      return (
        <Link to="/empresas/$id" params={{ id }} className={cls}>
          {children}
        </Link>
      );
    case "contract":
      return (
        <Link to="/contratos/$id" params={{ id }} className={cls}>
          {children}
        </Link>
      );
    case "inspection":
      return (
        <Link to="/vistorias/$id" params={{ id }} className={cls}>
          {children}
        </Link>
      );
    case "deal":
      return (
        <Link to="/comercializacao" search={{ id }} className={cls}>
          {children}
        </Link>
      );
    case "space":
      return (
        <Link to="/mapa" search={{ space: id }} className={cls}>
          {children}
        </Link>
      );
    case "activity":
      return (
        <Link to="/agenda" search={{ activity: id }} className={cls}>
          {children}
        </Link>
      );
    case "installment":
      return (
        <Link to="/financeiro" className={cls}>
          {children}
        </Link>
      );
    default:
      return <span>{children}</span>;
  }
}

export function CompanySelect({
  value,
  onChange,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
}) {
  const { data = [] } = useCompanies();
  return (
    <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)} required>
      <option value="">Selecione a empresa…</option>
      {data.map((c: any) => (
        <option key={c.id} value={c.id}>
          {c.trade_name} — {c.legal_name}
        </option>
      ))}
    </NativeSelect>
  );
}

export function ProfileSelect({
  value,
  onChange,
  id,
  placeholder = "Selecione…",
  module,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  placeholder?: string;
  module: "vistorias" | "comercial";
}) {
  const { data = [] } = useProfiles(module);
  const [open, setOpen] = useState(false);
  const selected = data.find((p) => p.id === value);
  const select = (v: string) => {
    onChange(v);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          type="button"
          role="combobox"
          aria-expanded={open}
          className="h-auto min-h-10 w-full justify-start whitespace-normal text-left"
        >
          {selected ? (
            <Identity
              name={selected.full_name || "Perfil"}
              portrait={selected.portrait}
              avatar={selected.avatar_url}
            />
          ) : value ? (
            "Perfil indisponível"
          ) : (
            placeholder
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(90vw,24rem)] p-0">
        <Command>
          <CommandInput placeholder="Buscar por nome…" />
          <CommandList>
            <CommandEmpty>
              Nenhum perfil habilitado. Confira o vínculo e as permissões.
            </CommandEmpty>
            <CommandItem onSelect={() => select("")}>{placeholder}</CommandItem>
            {data
              .filter((p) => p.eligible)
              .map((p) => (
                <CommandItem
                  key={p.id}
                  value={p.id}
                  keywords={[p.full_name || ""]}
                  onSelect={() => select(p.id)}
                >
                  <Identity
                    name={p.full_name || "Perfil"}
                    portrait={p.portrait}
                    avatar={p.avatar_url}
                  />
                </CommandItem>
              ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
export function useProfileName(module: Context) {
  const { data = [] } = useProfiles(module);
  const byId = new Map(data.map((p) => [p.id as string, p]));
  return (id?: string | null) => {
    const p = id && byId.get(id);
    return p ? (
      <Identity name={p.full_name || "Perfil legado"} portrait={p.portrait} avatar={p.avatar_url} />
    ) : (
      "—"
    );
  };
}

/** Diálogo que pede uma observação/motivo antes de confirmar. */
export function ConfirmNoteDialog({
  open,
  onOpenChange,
  title,
  label,
  required,
  onConfirm,
  busy,
  hint,
}: {
  hint?: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  label: string;
  required?: boolean;
  onConfirm: (note: string) => void;
  busy?: boolean;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setNote("");
      }}
    >
      <DialogContent className="max-h-[min(90dvh,48rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        <FormRow label={label + (required ? " *" : "")} htmlFor="cnote">
          <Textarea
            id="cnote"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
          />
        </FormRow>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button disabled={busy || (required && !note.trim())} onClick={() => onConfirm(note)}>
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Atividades vinculadas a um registro, com criação rápida. */
export function RelatedActivities({
  type,
  id,
  canWrite: cw,
}: {
  type: string;
  id: string;
  canWrite?: boolean;
}) {
  const agenda = useCan("agenda");
  const canWrite = cw ?? agenda.write;
  const { data = [] } = useActivities();
  const items = data.filter((a: any) => a.related_type === type && a.related_id === id);
  const [open, setOpen] = useState(false);
  return (
    <div>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma atividade vinculada.</p>
      ) : (
        <ul className="divide-y text-sm">
          {items.map((a: any) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              <span className="truncate">{a.title}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="tnum text-xs text-muted-foreground">{fmtDate(a.due_at)}</span>
                <StatusBadge map={ACTIVITY_STATUS} value={a.status} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)}>
          Nova atividade
        </Button>
      )}
      <ActivityDialog open={open} onOpenChange={setOpen} related={{ type, id }} />
    </div>
  );
}
