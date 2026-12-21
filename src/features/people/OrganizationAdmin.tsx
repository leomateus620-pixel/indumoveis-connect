import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowDown, Workflow } from "lucide-react";
import { toast } from "sonner";
import { Section, NativeSelect, Loading, ErrorBox } from "@/components/app/ui";
import { Identity } from "@/components/app/Identity";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  useDbMutation,
  useEcosystem,
  useOrganization,
  changeOrganization,
  identityChanged,
  type OrganizationChange,
} from "@/lib/api";
import { directoryIndex } from "@/lib/ecosystem";
import { fmtDateTime } from "@/lib/format";

export function OrganizationAdmin() {
  const directory = useEcosystem(),
    org = useOrganization();
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [order, sort] = useState("0");
  const [checked, check] = useState(""),
    [evidence, proof] = useState(""),
    [membership, setMember] = useState(""),
    [designation, designate] = useState("");
  const editionId = directory.data?.editionId;
  const command = useDbMutation(
    (input: OrganizationChange) => changeOrganization(editionId!, input),
    {
      onSuccess: (_, change) => {
        if (change.task === "preview") {
          check(JSON.stringify(change.info));
          return;
        }
        identityChanged();
        check("");
        if (change.task === "position") setMember("");
        proof("");
        toast.success("Organograma atualizado.");
      },
    },
  );
  if (org.isError) return <ErrorBox error={org.error} onRetry={() => void org.refetch()} />;
  if (directory.isError)
    return <ErrorBox error={directory.error} onRetry={() => void directory.refetch()} />;
  if (!directory.data || !org.data) return <Loading />;
  const data = directory.data,
    index = directoryIndex(data);
  const offices = data.links.filter((m) => m.kind === "office" && m.id);
  const nodes = [
    ...offices.map((m) => ({
      id: "office:" + m.id,
      name: m.title + " · " + index.people.get(m.personId)?.name,
      portrait: index.people.get(m.personId)?.portrait,
    })),
    ...data.areas.map((a) => ({ id: "area:" + a.id, name: a.name, portrait: null })),
  ];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const paths = org.data.relations ?? [],
    history = org.data.history;
  const node = (id: string) => {
    const n = byId.get(id);
    return n?.portrait ? (
      <Identity name={n.name} portrait={n.portrait} />
    ) : (
      n?.name || "Cargo sem ocupante vigente"
    );
  };
  const select = (v: string, set: (v: string) => void, title: string) => (
    <label className="grid gap-1">
      {title}
      <NativeSelect
        value={v}
        onChange={(e) => {
          set(e.target.value);
          check("");
        }}
      >
        <option value="">Escolha um cargo ou comissão</option>
        {nodes.map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
  const info = { from, to, order: Number(order), evidence },
    valid = evidence.trim().length >= 6 && !command.isPending;
  return (
    <div className="grid min-w-0 gap-5 text-sm xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0 space-y-4">
        <Section title="Relação de comando">
          <div className="grid gap-3">
            <p className="text-muted-foreground">
              O traçado pertence à estrutura desta edição. Uma troca de titular mantém os ramos do
              cargo.
            </p>
            <label className="grid gap-1">
              Fonte da decisão
              <Input
                maxLength={400}
                value={evidence}
                placeholder="Ato, ata ou confirmação institucional"
                onChange={(e) => proof(e.target.value)}
              />
            </label>
            {select(from, setFrom, "Origem")}
            {select(to, setTo, "Destino")}
            <label className="grid gap-1">
              Ordem de exibição
              <Input type="number" min={0} value={order} onChange={(e) => sort(e.target.value)} />
            </label>
            <Button
              variant="outline"
              disabled={!from || !to || from === to || command.isPending}
              onClick={() => command.mutate({ task: "preview", info })}
            >
              <Workflow />
              Simular traçado
            </Button>
            {checked === JSON.stringify(info) && (
              <>
                <div
                  className="grid justify-items-center gap-2 rounded-lg border bg-muted/40 p-4 text-center"
                  role="status"
                >
                  <span>{node(from)}</span>
                  <ArrowDown className="size-4 text-primary" />
                  <span>{node(to)}</span>
                  <small>Simulação · sem gravação</small>
                </div>
                <Button disabled={!valid} onClick={() => command.mutate({ task: "confirm", info })}>
                  Confirmar relação nesta edição
                </Button>
              </>
            )}
          </div>
        </Section>
        <Section title="Identificar um cargo">
          <div className="grid gap-3">
            <p className="text-muted-foreground">
              Cadastre o vínculo na ficha da pessoa. Para substituir um titular, encerre o vínculo
              anterior e confirme o novo ocupante. Para o CCP, registre o título sem comissão na
              ficha, selecione a posição e depois o vínculo.
            </p>
            <NativeSelect
              aria-label="Posição institucional"
              value={designation}
              onChange={(e) => {
                designate(e.target.value);
                setMember("");
              }}
            >
              <option value="">Outro cargo independente</option>
              <option value="ccp">Presidência do CCP</option>
              <option value="president">Presidência</option>
              <option value="vice">Vice-Presidência</option>
            </NativeSelect>
            <NativeSelect
              aria-label="Vínculo confirmado"
              value={membership}
              onChange={(e) => setMember(e.target.value)}
            >
              <option value="">Selecione o vínculo</option>
              {data.links
                .filter((m) => {
                  if (!m.id || Object.values(data.leadership ?? {}).includes(m.id)) return false;
                  if (designation === "ccp") return m.kind === "entity" && !m.commissionId;
                  return (
                    m.kind === "office" &&
                    !!m.commissionId &&
                    (!designation || index.areas.get(m.commissionId)?.is_coordinating)
                  );
                })
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} · {index.people.get(m.personId)?.name}
                  </option>
                ))}
            </NativeSelect>
            <Button
              variant="outline"
              disabled={!membership || !valid}
              onClick={() => {
                if (confirm("Identificar o cargo com a fonte informada?"))
                  command.mutate({
                    task: "position",
                    info: { membership, designation: designation || null, evidence },
                  });
              }}
            >
              Confirmar posição
            </Button>
          </div>
        </Section>
      </div>
      <Section title={`${paths.length} relações vigentes`}>
        <Link to="/ecossistema" className="inline-flex items-center gap-2 font-medium text-primary">
          Abrir organograma <ArrowRight className="size-4" />
        </Link>
        <ul className="mt-3 max-h-[68vh] divide-y overflow-y-auto">
          {history.map((h) => {
            const path = paths.find((r) => r.id === h.id);
            return (
              <li key={h.id} className="grid gap-2 py-3">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  {node(path?.from ?? h.parent)}
                  <ArrowRight className="size-4 text-muted-foreground" />
                  {node(path?.to ?? h.child)}
                </div>
                <details>
                  <summary className="cursor-pointer text-xs text-muted-foreground">
                    {h.end
                      ? "Encerrada em " + fmtDateTime(h.end)
                      : "Confirmada em " + fmtDateTime(h.since)}{" "}
                    · Ver origem
                  </summary>
                  <p className="my-2 break-words text-xs">{h.evidence}</p>
                  {!h.end && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!valid}
                      onClick={() => {
                        if (confirm("Encerrar esta relação preservando o histórico?"))
                          command.mutate({ task: "end", info: { id: h.id, evidence } });
                      }}
                    >
                      Encerrar com a fonte informada
                    </Button>
                  )}
                </details>
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
