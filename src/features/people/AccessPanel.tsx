import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MODULES, ROLE_LABEL } from "@/lib/format";
import { target, type Member } from "@/lib/people";
import { identityChanged, personCommand, usePermissions, useDelivery } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/app/ui";
import { Input } from "@/components/ui/input";
import { Identity } from "@/components/app/Identity";

type Role = "consulta" | "financeiro" | "comercial" | "operacao";
const roles: Role[] = ["consulta", "financeiro", "comercial", "operacao"];
type Permission = { role: string; module: string; can_read: boolean; can_write: boolean };
function effective(data: Permission[], roles: string[]) {
  const map: Record<string, [boolean, boolean]> = {};
  for (const p of data.filter((p) => roles.includes(p.role))) {
    const previous = map[p.module];
    map[p.module] = [!!previous?.[0] || p.can_read || p.can_write, !!previous?.[1] || p.can_write];
  }
  return map;
}
export function Permissions({ roles }: { roles: string[] }) {
  const { data = [] } = usePermissions();
  const scope = effective(data, roles);
  const admin = roles.includes("admin");
  return (
    <div className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
      {MODULES.map((m) => (
        <span
          key={m.key}
          className="flex items-center justify-between gap-2 rounded bg-muted px-2 py-1.5"
        >
          {m.label}
          <strong>
            {admin
              ? "Administração"
              : scope[m.key]?.[1]
                ? "Ler e editar"
                : scope[m.key]?.[0]
                  ? "Ler"
                  : "Sem acesso"}
          </strong>
        </span>
      ))}
    </div>
  );
}

export function AccessPanel({ people, ed, year }: { people: Member[]; ed: string; year: number }) {
  const { data: ready } = useDelivery(),
    { data: rules = [] } = usePermissions(),
    qc = useQueryClient();
  const [selected, set] = useState<Record<string, Role | "">>({}),
    [evidence, proof] = useState(""),
    [busy, pending] = useState(false),
    [messages, report] = useState<Record<string, string>>({});
  const candidates = people.filter((p) => !p.profile && p.email && !p.invitation && !p.delivery);
  const list = candidates.filter((p) => selected[p.id]);
  const destination = target();
  async function create() {
    if (
      !ready ||
      !list.length ||
      !confirm(
        `Criar ${list.length} acessos em ${destination}, edição ${year}, e enviar instruções individuais de retirada?\n${list.map((p) => p.name + " · " + ROLE_LABEL[selected[p.id]]).join("\n")}`,
      )
    )
      return;
    pending(true);
    try {
      for (const p of list) {
        const scope = selected[p.id];
        if (!scope) continue;
        try {
          const result = await personCommand({
            action: "grant",
            destination,
            ed,
            subject: p.id,
            expected: p.revision,
            scope,
            approved: effective(rules, [scope]),
            evidence,
          });
          report((old) => ({ ...old, [p.id]: result.notice ?? "Conferir entrega" }));
        } catch {
          report((old) => ({
            ...old,
            [p.id]: "Revisar acesso. Confira o estado antes de nova tentativa.",
          }));
        }
      }
    } finally {
      set({});
      pending(false);
      identityChanged();
      await qc.invalidateQueries({ queryKey: ["db"] });
    }
  }
  return (
    <fieldset className="my-4 min-w-0 rounded-lg border p-4 text-sm" disabled={busy}>
      <legend className="px-2 font-semibold">Criar acessos selecionados</legend>
      <p>
        <span className="break-all">{destination}</span> · edição {year} · {candidates.length}{" "}
        contatos para conferência
      </p>
      <p className="my-2 text-muted-foreground">
        Revise cada escopo. Se nenhum servir, mantenha pendente até definir um papel restrito na
        matriz. Um novo papel exigirá revisão de todas as permissões.
      </p>
      {!ready && (
        <p role="status" className="my-3 rounded-md bg-muted p-3">
          Retirada privada indisponível. Configure o cofre antes de criar contas.
        </p>
      )}
      <div className="max-h-[46vh] divide-y overflow-auto">
        {candidates.map((p) => (
          <div key={p.id} className="py-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Identity name={p.name} portrait={p.portrait}>
                {p.email}
              </Identity>
              <NativeSelect
                value={selected[p.id] || ""}
                aria-label={"Escopo de " + p.name}
                onChange={(e) => set({ ...selected, [p.id]: e.target.value as Role | "" })}
              >
                <option value="">Escopo pendente</option>
                {roles.map((k) => (
                  <option key={k} value={k}>
                    {ROLE_LABEL[k]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {selected[p.id] && <Permissions roles={[selected[p.id]]} />}
          </div>
        ))}
      </div>
      {people
        .filter((p) => messages[p.id])
        .map((p) => (
          <p key={p.id} role="status">
            {p.name} · {messages[p.id]}
          </p>
        ))}
      <label className="my-3 grid gap-1">
        Evidência de identidade e aprovação individual
        <Input
          value={evidence}
          maxLength={320}
          onChange={(e) => proof(e.target.value)}
          placeholder="Registre a conferência dos itens selecionados"
        />
      </label>
      <Button
        disabled={!ready || !list.length || busy || evidence.trim().length < 6}
        onClick={create}
      >
        Criar acessos selecionados · {list.length}
      </Button>
    </fieldset>
  );
}
