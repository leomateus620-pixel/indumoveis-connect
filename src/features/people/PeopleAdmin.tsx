import { useState } from "react";
import { UserPlus, Search, FileUp, ShieldCheck, ChevronRight, ContactRound } from "lucide-react";
import { toast } from "sonner";
import { Section, NativeSelect, Loading, ErrorBox } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Identity } from "@/components/app/Identity";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  useCentral,
  useEdition,
  useProfiles,
  useDbMutation,
  useUserRoles,
  identityChanged,
  personCommand,
  ecoInvitation,
  linkProfile,
} from "@/lib/api";
import {
  target,
  status,
  type Member,
  type Area,
  type Command,
  type Identity as Profile,
} from "@/lib/people";
import { normalizeSearch } from "@/lib/ecosystem";
import { preparePhoto } from "./kit";
import { ImportPanel } from "./ImportPanel";
import { AccessPanel, Permissions } from "./AccessPanel";

export function PeopleAdmin({ person }: { person?: string }) {
  const { data: edition } = useEdition();
  const query = useCentral(),
    { data: profiles = [] } = useProfiles("admin");
  const [current, select] = useState<string | undefined>(person);
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("");
  const [panel, setPanel] = useState<"import" | "access" | null>(null);
  if (query.isError) return <ErrorBox error={query.error} onRetry={() => void query.refetch()} />;
  if (!edition || !query.data) return <Loading />;
  const { people, areas } = query.data;
  const areaNames = new Map(areas.map((a) => [a.id, a.name]));
  const tags = (p: Member) =>
    p.links
      .map((l) =>
        [l.title !== "Integra" ? l.title : null, l.area && areaNames.get(l.area)]
          .filter(Boolean)
          .join(" · "),
      )
      .join(" / ");
  const filtered = people.filter(
    (p) =>
      (!filter ||
        (filter === "unlinked" && !p.profile) ||
        (filter === "review" && (p.review || !p.email || !p.portrait)) ||
        p.links.some((l) => l.area === filter)) &&
      normalizeSearch([p.name, p.email, p.ref, tags(p)].join(" ")).includes(
        normalizeSearch(search),
      ),
  );
  const selected = people.find((x) => x.id === current);
  return (
    <div className="mb-6 min-w-0 space-y-5">
      <Section title={`Cadastro central · ${edition.year}`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {people.length} pessoas · {people.filter((p) => p.profile).length} com conta ·{" "}
            {people.filter((p) => p.review).length} com vínculo em revisão
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setPanel(panel === "access" ? null : "access")}
            >
              <ShieldCheck />
              Criar acessos
            </Button>
            <Button
              variant="outline"
              onClick={() => setPanel(panel === "import" ? null : "import")}
            >
              <FileUp />
              Importar Comissão Central
            </Button>
            <Button onClick={() => select("new")}>
              <UserPlus />
              Nova pessoa
            </Button>
          </div>
        </div>
        {panel === "import" && <ImportPanel ed={edition.id} year={edition.year} areas={areas} />}
        {panel === "access" && <AccessPanel ed={edition.id} year={edition.year} people={people} />}
        <div className="my-3 grid gap-2 sm:grid-cols-[1fr_minmax(13rem,30%)]">
          <label className="relative">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Pesquisar pessoas"
              placeholder="Nome, cargo, comissão ou e-mail"
            />
          </label>
          <NativeSelect
            aria-label="Filtrar pessoas"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Todas as pessoas</option>
            <option value="review">Pendências</option>
            <option value="unlinked">Sem conta vinculada</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <ul className="max-h-[34rem] divide-y overflow-y-auto">
          {filtered.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => select(p.id)}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-2 px-2 py-3 text-left text-sm font-medium hover:bg-muted/60 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              >
                <Identity name={p.name} portrait={p.portrait}>
                  {tags(p) || "Lotação pendente"}
                </Identity>
                <span className="col-start-1 ml-9 text-xs text-muted-foreground sm:col-start-2 sm:ml-0">
                  {!p.portrait && "Foto pendente · "}
                  {p.delivery
                    ? status[p.delivery]
                    : p.profile
                      ? "Conta vinculada"
                      : p.email
                        ? "Sem conta"
                        : "Adicionar e-mail"}
                </span>
                <ChevronRight className="col-start-2 row-start-1 size-4 text-muted-foreground sm:col-start-3" />
              </button>
            </li>
          ))}
        </ul>
        {!filtered.length && (
          <div className="grid justify-items-center gap-2 rounded-lg border border-dashed p-7 text-center text-sm text-muted-foreground">
            <ContactRound className="size-7" />
            {people.length
              ? "Nenhuma pessoa corresponde à pesquisa."
              : "Adicione uma pessoa ou confira o kit antes de importar."}
          </div>
        )}
      </Section>
      <Sheet
        open={!!selected || current === "new"}
        onOpenChange={(v) => {
          if (!v) select(undefined);
        }}
      >
        <SheetContent className="w-full overflow-y-auto p-5 sm:max-w-xl">
          <SheetHeader className="p-0">
            <SheetTitle>{selected ? "Ficha institucional" : "Nova pessoa"}</SheetTitle>
            <SheetDescription>Indumóveis · {edition.year} · Administração</SheetDescription>
          </SheetHeader>
          <Editor
            key={current + "-" + selected?.revision}
            p={selected}
            areas={areas}
            profiles={profiles}
            ed={edition.id}
            select={select}
            access={() => {
              select(undefined);
              setPanel("access");
            }}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
function Editor({
  p,
  profiles,
  areas,
  ed,
  select,
  access,
}: {
  p?: Member;
  profiles: Profile[];
  areas: Area[];
  ed: string;
  select: (id?: string) => void;
  access: () => void;
}) {
  const [name, setName] = useState(p?.name ?? ""),
    [email, setEmail] = useState(p?.email ?? ""),
    [proof, setProof] = useState("");
  const [kind, setKind] = useState<"commission" | "entity" | "office">("commission"),
    [area, setArea] = useState(""),
    [title, setTitle] = useState(""),
    [file, setFile] = useState<File>();
  const { data: roles = [] } = useUserRoles();
  const account = profiles.find((x) => x.id === p?.profile);
  const change = useDbMutation(personCommand, {
    success: "Ficha atualizada",
    onSuccess: (r) => {
      identityChanged();
      select(r.id ?? undefined);
    },
  });
  const invite = useDbMutation(ecoInvitation, {
    success: "Solicitação atualizada",
    onSuccess: identityChanged,
  });
  const link = useDbMutation(
    async (id: Profile["id"]) => linkProfile(ed, p!.id, p!.revision, id, proof),
    { success: "Conta vinculada", onSuccess: identityChanged },
  );
  const disabled = proof.trim().length < 6 || change.isPending || link.isPending;
  type Edit = Extract<Command, { action: "change" }>;
  const save = (kind: Edit["kind"], info: Omit<Edit["info"], "evidence">, photo?: Edit["photo"]) =>
    change.mutate({
      action: "change",
      kind,
      info: { ...info, evidence: proof },
      subject: p?.id ?? null,
      expected: p?.revision ?? 0,
      ed,
      destination: target(),
      photo,
    });
  const request = (action: "request" | "approve" | "cancel") =>
    invite.mutate({ p_edition_id: ed, p_person: p!.id, p_revision: p!.revision, p_action: action });
  return (
    <div className="mt-5 grid gap-5 text-sm [&_label]:grid [&_label]:gap-1 [&_h3]:mb-2 [&_h3]:font-semibold">
      {p && (
        <Identity name={p.name} portrait={p.portrait} large>
          {p.ref} · {p.portrait ? "Retrato institucional" : "Foto pendente"} · Revisão {p.revision}
        </Identity>
      )}
      <label className="rounded-lg bg-muted/60 p-3">
        Evidência da alteração
        <Input
          placeholder="Fonte da confirmação, sem segredos"
          maxLength={320}
          value={proof}
          onChange={(e) => setProof(e.target.value)}
        />
        <small>Informe ao menos seis caracteres para salvar a revisão.</small>
      </label>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save(p ? "edit" : "new", { name, email: email || null });
        }}
      >
        <label>
          Nome institucional
          <Input required value={name} maxLength={180} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          E-mail de contato
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <small>O endereço de acesso permanece sob controle do titular.</small>
        </label>
        <Button disabled={disabled}>
          {!p
            ? "Cadastrar pessoa"
            : !p.email
              ? "Adicionar e-mail"
              : email !== p.email
                ? "Alterar contato"
                : "Salvar identidade"}
        </Button>
      </form>
      {p && (
        <>
          <section className="border-t pt-4">
            <h3>Comissões e cargos</h3>
            {p.links.map((l) => (
              <div key={l.id} className="mb-2 flex items-center justify-between gap-2">
                <span>
                  {[l.title, areas.find((a) => a.id === l.area)?.name].filter(Boolean).join(" · ")}
                  <small className="block text-muted-foreground">
                    Desde {l.since.split("-").reverse().join("/")}
                  </small>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => save("end", { link: l.id })}
                >
                  Encerrar hoje
                </Button>
              </div>
            ))}
            <div className="grid gap-2">
              <NativeSelect
                aria-label="Tipo de vínculo"
                value={kind}
                onChange={(e) => setKind(e.target.value as typeof kind)}
              >
                <option value="commission">Comissão</option>
                <option value="office">Cargo</option>
                <option value="entity">Entidade independente</option>
              </NativeSelect>
              {kind !== "entity" && (
                <NativeSelect
                  aria-label="Comissão"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                >
                  <option value="">Escolha a área</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
              <Input
                aria-label="Título"
                placeholder={kind === "commission" ? "Integra" : "Título confirmado"}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Button
                variant="outline"
                disabled={
                  disabled ||
                  (kind !== "entity" && !area) ||
                  (kind !== "commission" && !title.trim())
                }
                onClick={() =>
                  save("add", {
                    area: kind === "entity" ? null : area,
                    kind,
                    title: title || "Integra",
                  })
                }
              >
                Adicionar vínculo
              </Button>
            </div>
          </section>
          <section className="grid gap-2 border-t pt-4">
            <h3>Retrato institucional</h3>
            <label>
              WebP quadrado de 640 a 4096 px
              <Input
                type="file"
                accept="image/webp"
                onChange={(e) => setFile(e.target.files?.[0])}
              />
            </label>
            {["L20", "L27"].includes(p.ref ?? "") && (
              <p>Foto bloqueada no kit. Exija nova identificação e confirmação expressa.</p>
            )}
            <Button
              variant="outline"
              disabled={disabled || !file}
              onClick={async () => {
                try {
                  save(
                    "portrait",
                    {},
                    await preparePhoto(new Uint8Array(await file!.arrayBuffer())),
                  );
                } catch {
                  toast.error("Revise o WebP e suas dimensões.");
                }
              }}
            >
              Confirmar identidade e atualizar foto
            </Button>
          </section>
          <section className="grid gap-2 border-t pt-4">
            <h3>Conta e permissões</h3>
            {account ? (
              <>
                <p>
                  E-mail de acesso · {account.email} ·{" "}
                  {account.suspended
                    ? "Suspensa"
                    : account.confirmed
                      ? "Confirmado"
                      : "A confirmar"}
                </p>
                <Permissions
                  roles={roles.filter((x) => x.user_id === account.id).map((x) => x.role)}
                />
              </>
            ) : (
              <>
                <p>Sem conta vinculada</p>
                {profiles
                  .filter(
                    (x) =>
                      !x.personId &&
                      x.email &&
                      p.email &&
                      x.email.toLowerCase() === p.email.toLowerCase(),
                  )
                  .map((x) => (
                    <Button
                      key={x.id}
                      variant="outline"
                      disabled={disabled || !!x.suspended || !x.confirmed}
                      onClick={() => link.mutate(x.id)}
                    >
                      Vincular conta de {x.full_name}
                    </Button>
                  ))}
                {p.email && !p.invitation && <Button onClick={access}>Criar acesso</Button>}
                {p.email && !p.delivery && (
                  <details>
                    <summary className="cursor-pointer">Convite convencional</summary>
                    {!p.invitation ? (
                      <Button
                        variant="outline"
                        disabled={invite.isPending}
                        onClick={() => request("request")}
                      >
                        Solicitar revisão de acesso
                      </Button>
                    ) : (
                      <>
                        <p>
                          {p.invitation === "sent" ? "Convite enviado" : "Aguardando conferência"}
                        </p>
                        {p.invitation === "requested" && (
                          <Button disabled={invite.isPending} onClick={() => request("approve")}>
                            Aprovar e enviar convite
                          </Button>
                        )}
                        {["review", "requested"].includes(p.invitation) && (
                          <Button variant="outline" onClick={() => request("cancel")}>
                            Cancelar
                          </Button>
                        )}
                      </>
                    )}
                  </details>
                )}
              </>
            )}
            {p.delivery && <p>{status[p.delivery]}</p>}
            {p.delivery && ["review", "expired", "sent"].includes(p.delivery) && (
              <Button
                variant="outline"
                disabled={change.isPending}
                onClick={() => {
                  if (confirm("Revogar a retirada e enviar instruções individuais de recuperação?"))
                    change.mutate({ action: "revoke", subject: p.id, destination: target(), ed });
                }}
              >
                Revogar retirada e recuperar acesso
              </Button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
