import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/app/ui";
import { identityChanged, personCommand, useCentral } from "@/lib/api";
import { suggestedUnit, target, type Area, type Review, type Line } from "@/lib/people";
import { ROLE_LABEL } from "@/lib/format";
import { unpack } from "./kit";
import { Permissions } from "./AccessPanel";

type Kit = Awaited<ReturnType<typeof unpack>>;
type Item = {
  line: Line;
  review: Review;
  selected: boolean;
  photo: boolean;
  unit: string | null;
  result?: string;
};
export function ImportPanel({ ed, year, areas }: { ed: string; year: number; areas: Area[] }) {
  const qc = useQueryClient(),
    destination = target(),
    directory = useCentral();
  const [kit, setKit] = useState<Kit>(),
    [items, setItems] = useState<Item[]>([]),
    [busy, setBusy] = useState(false);
  const [exceptions, filter] = useState(false),
    [evidence, confirm] = useState(""),
    [progress, setProgress] = useState("");
  const chosen = items.filter((x) => x.selected);
  const summary = `${chosen.filter((x) => x.line.nome && !x.review.person).length} pessoas novas · ${chosen.filter((x) => x.unit && x.line.nome && !x.review.assigned).length} vínculos · ${chosen.filter((x) => x.unit === "new").length} comissões novas · ${chosen.filter((x) => x.photo).length} fotos · 0 contas`;
  function edit(item: Item, changes: Partial<Item>) {
    setItems((old) => old.map((x) => (x === item ? { ...x, ...changes } : x)));
  }
  async function preview(data: Kit, results?: Map<string, string>) {
    const { rows } = await personCommand({
      action: "preview",
      ed,
      destination,
      source: data.source,
    });
    if (rows?.length !== 33) throw Error("Prévia incompleta.");
    const reviewed = rows.map((review, index) => {
      const line = data.rows[index];
      const member = directory.data?.people.find((p) => p.id === review.person);
      if (review.known && member && !member.review && member.links.length)
        review = { ...review, assigned: true };
      if (review.ref !== line.ref) throw Error("Ordem divergente.");
      const unit = suggestedUnit(line, review);
      return {
        line,
        review,
        unit,
        selected: false,
        photo: !!data.pictures.get(line.ref) && !review.photo,
        result: results?.get(line.ref),
      };
    });
    setItems(reviewed);
    setKit(data);
  }
  async function open(file: File) {
    setBusy(true);
    setItems([]);
    setKit(undefined);
    setProgress("Conferindo manifesto, originais e cadastros…");
    try {
      await preview(await unpack(file));
      setProgress("Prévia concluída. Revise as exceções e selecione as ações.");
    } catch {
      setProgress(
        "Confira o ZIP original, a edição e a permissão. Nenhuma alteração foi aplicada.",
      );
    } finally {
      setBusy(false);
    }
  }
  const ready = (x: Item) =>
    !x.review.block &&
    (x.line.ref === "L12"
      ? x.unit === "new"
      : !x.review.known || x.photo || (!!x.unit && !x.review.assigned));
  async function apply() {
    if (
      !kit ||
      !chosen.length ||
      !window.confirm(
        `Aplicar em ${destination} · edição ${year}?\n${summary}\n${chosen.map((x) => x.line.ref).join(", ")}`,
      )
    )
      return;
    setBusy(true);
    const results = new Map<string, string>();
    for (const x of chosen) {
      setProgress(`Conferindo ${x.line.ref} · ${results.size + 1}/${chosen.length}`);
      try {
        const result = await personCommand({
          action: "apply",
          destination,
          ed,
          ref: x.line.ref,
          version: x.review.version,
          source: kit.source,
          unit: x.unit,
          evidence,
          photo: x.photo ? kit.pictures.get(x.line.ref) : undefined,
        });
        results.set(x.line.ref, result.notice ?? "Conferido");
      } catch {
        results.set(x.line.ref, "Revisar esta linha. A decisão mudou ou não foi confirmada.");
      }
    }
    try {
      await preview(kit, results);
      setProgress("Conferência posterior concluída. Revise os resultados por referência.");
    } catch {
      setItems([]);
      setProgress("Reabra o kit para conferir os resultados antes de repetir.");
      toast.error("Conferência indisponível.");
    } finally {
      identityChanged();
      void qc.invalidateQueries({ queryKey: ["db"] });
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="my-5 min-w-0 rounded-lg border bg-muted/20 p-4 text-sm">
      <legend className="px-2 font-semibold">Importar Comissão Central</legend>
      <p className="mb-2 break-all text-xs text-muted-foreground">
        Destino · {destination} · edição {year}
      </p>
      <label className="grid gap-2">
        Kit privado ZIP
        <Input
          type="file"
          accept=".zip"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void open(file);
          }}
        />
      </label>
      <p role="status" className="mt-2">
        {progress}
      </p>
      {!!items.length && kit && (
        <>
          <div className="my-3 flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setItems(
                  items.map((x) => ({
                    ...x,
                    selected:
                      ready(x) &&
                      !x.review.similar &&
                      !x.review.external &&
                      !x.review.account &&
                      !["L14", "L16"].includes(x.line.ref),
                  })),
                )
              }
            >
              Selecionar ações resolvidas
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setItems(items.map((x) => ({ ...x, selected: false })))}
            >
              Limpar seleção
            </Button>
            <label>
              <input
                type="checkbox"
                checked={exceptions}
                onChange={(e) => filter(e.target.checked)}
              />{" "}
              Só exceções
            </label>
          </div>
          <ul className="max-h-[50dvh] divide-y overflow-auto rounded-md border bg-card">
            {items.map((x) => {
              const { line: r, review: c } = x,
                img = kit.pictures.get(r.ref);
              if (
                exceptions &&
                !c.block &&
                !c.external &&
                (c.assigned || x.unit) &&
                !x.result &&
                img &&
                !r.observacoes.length
              )
                return null;
              const blocked = !!c.block || ["L20", "L26"].includes(r.ref);
              return (
                <li
                  key={r.ref}
                  className="grid gap-2 p-3 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,32%)]"
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${r.ref}`}
                      disabled={!ready(x)}
                      checked={x.selected}
                      onChange={(e) => edit(x, { selected: e.target.checked })}
                    />
                    {img && (
                      <img
                        alt=""
                        loading="lazy"
                        className="size-10 rounded-full object-cover"
                        src={"data:image/webp;base64," + img.thumb}
                      />
                    )}
                    <div className="min-w-0 break-words">
                      <strong>
                        {r.ref} · {r.nome || "Sem ocupante"}
                      </strong>
                      <p>{r.cargo_ou_comissao || "Lotação pendente"}</p>
                      <p className="text-muted-foreground">{r.email || "Sem e-mail"}</p>
                      <p className="text-xs">
                        {c.block ||
                          (!r.nome
                            ? "Somente catálogo"
                            : c.person
                              ? "Cadastro encontrado"
                              : "Nova pessoa")}{" "}
                        ·{" "}
                        {c.account ? (c.linked ? "Vinculada" : "Conta para conferir") : "Sem conta"}{" "}
                        · {c.roles.map((k) => ROLE_LABEL[k]).join(", ") || "Sem permissões"}
                      </p>
                      {c.roles.length > 0 && (
                        <details>
                          <summary>Permissões efetivas</summary>
                          <Permissions roles={c.roles} />
                        </details>
                      )}
                      {c.similar && (
                        <p>
                          Possível grafia alternativa. Confira a identidade antes de selecionar.
                        </p>
                      )}
                      {(c.external || r.observacoes.length > 0) && (
                        <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                          {r.observacoes.join(" ")}{" "}
                          {c.external && "Há ocorrência empresarial. Conferir separadamente."}
                        </p>
                      )}
                      {x.result && <strong className="block text-primary">{x.result}</strong>}
                    </div>
                  </div>
                  <div className="grid content-start gap-2">
                    {c.assigned ? (
                      <span>Vínculo confirmado</span>
                    ) : (
                      !blocked && (
                        <NativeSelect
                          aria-label={`Vínculo ${r.ref}`}
                          value={x.unit ?? ""}
                          onChange={(e) =>
                            edit(x, { unit: e.target.value || null, selected: false })
                          }
                        >
                          <option value="">Manter lotação em revisão</option>
                          {r.tipo === "cargo_externo" ? (
                            <option value="entity">Presidência externa independente</option>
                          ) : (
                            <>
                              {areas.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                  {c.areas.some((m) => m.id === a.id) ? " · candidato" : ""}
                                </option>
                              ))}
                              {r.tipo === "comissao" &&
                                !c.areas.some((a) => a.name === r.cargo_ou_comissao) && (
                                  <option value="new">Estrutura distinta · criar comissão</option>
                                )}
                            </>
                          )}
                        </NativeSelect>
                      )
                    )}
                    {img && !c.photo && !c.block ? (
                      <label>
                        <input
                          type="checkbox"
                          checked={x.photo}
                          onChange={(e) => edit(x, { photo: e.target.checked, selected: false })}
                        />{" "}
                        Incluir foto verificada
                      </label>
                    ) : (
                      <small>
                        {c.photo
                          ? "Preservar retrato atual"
                          : r.nome
                            ? r.foto.arquivo
                              ? "Foto não validada"
                              : "Foto pendente"
                            : ""}
                      </small>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="my-3 font-semibold">{summary}</p>
          <label>
            Registro da confirmação administrativa
            <Input
              placeholder="Evidência da revisão das linhas selecionadas"
              maxLength={320}
              value={evidence}
              onChange={(e) => confirm(e.target.value)}
            />
          </label>
          <Button
            className="mt-3"
            disabled={!chosen.length || evidence.trim().length < 6 || busy}
            onClick={apply}
          >
            Confirmar lote · {chosen.length} linhas
          </Button>
        </>
      )}
    </fieldset>
  );
}
