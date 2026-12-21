/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageHeader, Section, Restricted, Loading, FormRow, Pending } from "@/components/app/ui";
import { Portrait } from "@/components/app/Identity";
import { OrganizationAdmin } from "@/features/people/OrganizationAdmin";
import { PeopleAdmin } from "@/features/people/PeopleAdmin";
import { useProfileName } from "@/components/app/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCan,
  useProfiles,
  useUserRoles,
  usePermissions,
  useEdition,
  useTemplates,
  useAudit,
  useDbMutation,
  api,
  useMe,
  useIsAdmin,
  useCompanyEditions,
  useUnitTerminology,
} from "@/lib/api";
import {
  SEGMENT_KEYS,
  UNIT_PLACEHOLDERS,
  defaultTerm,
  describeUnits,
  segmentNames,
  toTerminologyMap,
  type UnitTerminologyRow,
} from "@/lib/terminology";
import { ROLE_LABEL, MODULES, fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/_app/admin")({
  head: () => ({
    meta: [
      { title: "Administração — Sistema Indumóveis" },
      { name: "description", content: "Usuários, perfis, edição e parâmetros." },
      { property: "og:title", content: "Administração — Sistema Indumóveis" },
      { property: "og:description", content: "Usuários, perfis, edição e parâmetros." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { aba?: string; pessoa?: string } => ({
    pessoa: typeof s.pessoa === "string" ? s.pessoa : undefined,
    aba: typeof s.aba === "string" ? s.aba : undefined,
  }),
  component: AdminPage,
});

const ADMIN_TABS = [
  "usuarios",
  "perfis",
  "edicao",
  "checklists",
  "nomenclatura",
  "organograma",
  "auditoria",
];

const ROLES = ["admin", "comercial", "financeiro", "operacao", "consulta"];

function AdminPage() {
  const can = useCan("admin");
  const { aba, pessoa } = Route.useSearch();
  const admin = useIsAdmin();
  const navigate = Route.useNavigate();
  if (!can.read) return <Restricted />;
  return (
    <>
      <PageHeader title="Administração" />
      <Tabs
        value={aba && ADMIN_TABS.includes(aba) ? aba : "usuarios"}
        onValueChange={(v) => navigate({ search: { aba: v }, replace: true })}
        className="min-w-0 p-4 md:p-6 xl:p-8"
      >
        <TabsList className="flex h-auto max-w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="usuarios">Pessoas e usuários</TabsTrigger>
          {admin && <TabsTrigger value="organograma">Organograma</TabsTrigger>}
          <TabsTrigger value="perfis">Perfis e permissões</TabsTrigger>
          <TabsTrigger value="edicao">Edição e políticas</TabsTrigger>
          <TabsTrigger value="nomenclatura">Nomenclatura</TabsTrigger>
          <TabsTrigger value="checklists">Checklists</TabsTrigger>
          <TabsTrigger value="auditoria">Histórico</TabsTrigger>
        </TabsList>
        <TabsContent value="usuarios" className="mt-4">
          {admin ? (
            <>
              <PeopleAdmin person={pessoa} />
              <Users />
            </>
          ) : (
            <Restricted />
          )}
        </TabsContent>
        <TabsContent value="organograma" className="mt-4">
          {admin ? <OrganizationAdmin /> : <Restricted />}
        </TabsContent>
        <TabsContent value="perfis" className="mt-4">
          <Perms />
        </TabsContent>
        <TabsContent value="edicao" className="mt-4">
          <EditionForm />
        </TabsContent>
        <TabsContent value="nomenclatura" className="mt-4">
          <Terminology />
        </TabsContent>
        <TabsContent value="checklists" className="mt-4">
          <Checklists />
        </TabsContent>
        <TabsContent value="auditoria" className="mt-4">
          <Audit />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Users() {
  const { data: profiles = [], isLoading } = useProfiles("admin");
  const { data: roles = [] } = useUserRoles();
  const { data: me } = useMe();
  const m = useDbMutation(
    async (v: { user: string; role: string; on: boolean }) => {
      if (v.on) return api.insert("user_roles", { user_id: v.user, role: v.role });
      const r = roles.find((x: any) => x.user_id === v.user && x.role === v.role);
      if (r) return api.remove("user_roles", r.id);
    },
    { success: "Perfil atualizado" },
  );
  if (isLoading) return <Loading />;
  return (
    <Section title="Usuários e perfis">
      <p className="mb-3 text-sm text-muted-foreground">
        Os papéis abaixo controlam o acesso de cada conta. As comissões são mantidas separadamente.
      </p>
      <div className="overflow-x-auto border-y bg-card md:border-x">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-2">Usuário</th>
              {ROLES.map((r) => (
                <th key={r} className="px-2 text-center">
                  {ROLE_LABEL[r]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {profiles.map((p: any) => (
              <tr key={p.id} className="border-t">
                <td className="max-w-56 break-words px-3 py-3">
                  <div className="flex items-center gap-3">
                    <Portrait
                      className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-xs"
                      person={{
                        portrait: p.portrait,
                        name: p.full_name || "Perfil",
                        avatar: p.avatar_url,
                      }}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold">{p.full_name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{p.email}</p>
                    </div>
                  </div>
                </td>
                {ROLES.map((r) => {
                  const on = roles.some((x: any) => x.user_id === p.id && x.role === r);
                  return (
                    <td key={r} className="text-center">
                      <Checkbox
                        aria-label={`${ROLE_LABEL[r]} para ${p.email}`}
                        checked={on}
                        disabled={m.isPending || p.id === me?.id}
                        onCheckedChange={(v) => m.mutate({ user: p.id, role: r, on: !!v })}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Perms() {
  const { data = [] } = usePermissions();
  const m = useDbMutation((v: { role: string; module: string; read: boolean; write: boolean }) =>
    api.raw
      .from("role_permissions")
      .upsert({ role: v.role, module: v.module, can_read: v.read, can_write: v.write })
      .then((r: any) => {
        if (r.error) throw r.error;
      }),
  );
  const get = (role: string, module: string) =>
    data.find((p: any) => p.role === role && p.module === module) ?? {
      can_read: false,
      can_write: false,
    };
  return (
    <Section title="Matriz de permissões">
      <p className="mb-3 text-sm text-muted-foreground">
        Leitura permite consultar; edição permite criar, alterar e confirmar operações do módulo. As
        regras são aplicadas no servidor. Administração tem acesso total.
      </p>
      <div className="overflow-x-auto border-y bg-card md:border-x">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-2">Módulo</th>
              {ROLES.filter((r) => r !== "admin").map((r) => (
                <th key={r} className="px-2 text-center">
                  {ROLE_LABEL[r]}
                  <br />
                  <span className="font-normal">ler · editar</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.filter((x) => x.key !== "admin").map((mod) => (
              <tr key={mod.key} className="border-t">
                <td className="py-2 font-medium">{mod.label}</td>
                {ROLES.filter((r) => r !== "admin").map((r) => {
                  const p = get(r, mod.key);
                  return (
                    <td key={r} className="px-2 text-center">
                      <span className="inline-flex gap-3">
                        <Checkbox
                          aria-label={`${ROLE_LABEL[r]} ler ${mod.label}`}
                          checked={p.can_read}
                          onCheckedChange={(v) =>
                            m.mutate({
                              role: r,
                              module: mod.key,
                              read: !!v,
                              write: !!v && p.can_write,
                            })
                          }
                        />
                        <Checkbox
                          aria-label={`${ROLE_LABEL[r]} editar ${mod.label}`}
                          checked={p.can_write}
                          onCheckedChange={(v) =>
                            m.mutate({
                              role: r,
                              module: mod.key,
                              read: p.can_read || !!v,
                              write: !!v,
                            })
                          }
                        />
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function EditionForm() {
  const { data: e } = useEdition();
  const [f, setF] = useState<any>({});
  const [loadedId, setLoadedId] = useState<string>();
  const savedOpening = e?.opening_time ? e.opening_time.slice(0, 5) : "";
  // Recarregar a edição (ex.: foco na janela) não descarta alterações ainda não salvas.
  useEffect(() => {
    if (e && e.id !== loadedId) {
      setLoadedId(e.id);
      setF({
        name: e.name,
        year: e.year,
        starts_on: e.starts_on,
        ends_on: e.ends_on,
        venue: e.venue ?? "",
        hold: e.reservation_hold_days ?? "",
        template: e.contract_template ?? "",
        opening: e.opening_time ? e.opening_time.slice(0, 5) : "",
      });
    }
  }, [e, loadedId]);
  const m = useDbMutation(
    () =>
      api.update("editions", e!.id, {
        name: f.name,
        year: Number(f.year),
        starts_on: f.starts_on,
        ends_on: f.ends_on,
        venue: f.venue || null,
        reservation_hold_days: f.hold === "" ? null : Number(f.hold),
        reservation_expiry_action: f.hold === "" ? null : "alertar",
        contract_template: f.template || null,
        // Só envia o horário quando a coluna já existe no banco (migração aplicada).
        ...(e && "opening_time" in e && f.opening !== savedOpening
          ? { opening_time: f.opening || null }
          : {}),
      }),
    { success: "Edição atualizada" },
  );
  if (!e) return <Loading />;
  return (
    <form
      className="grid gap-4 lg:grid-cols-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        m.mutate(undefined);
      }}
    >
      <Section title="Edição ativa">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormRow label="Nome" htmlFor="en">
            <Input
              id="en"
              value={f.name ?? ""}
              onChange={(x) => setF({ ...f, name: x.target.value })}
            />
          </FormRow>
          <FormRow label="Ano" htmlFor="ey">
            <Input
              id="ey"
              type="number"
              value={f.year ?? ""}
              onChange={(x) => setF({ ...f, year: x.target.value })}
            />
          </FormRow>
          <FormRow label="Início" htmlFor="es">
            <Input
              id="es"
              type="date"
              value={f.starts_on ?? ""}
              onChange={(x) => setF({ ...f, starts_on: x.target.value })}
            />
          </FormRow>
          <FormRow label="Término" htmlFor="ee">
            <Input
              id="ee"
              type="date"
              value={f.ends_on ?? ""}
              onChange={(x) => setF({ ...f, ends_on: x.target.value })}
            />
          </FormRow>
        </div>
        <div className="mt-3">
          <FormRow
            label="Horário oficial de abertura"
            htmlFor="eo"
            hint={
              e && "opening_time" in e
                ? `No dia de início, fuso ${e.timezone}. Vazio = abertura a confirmar; a contagem do portal só aparece com o horário definido.`
                : "Disponível após aplicar a migração do horário de abertura no banco."
            }
          >
            <Input
              id="eo"
              type="time"
              value={f.opening ?? ""}
              disabled={!e || !("opening_time" in e)}
              onChange={(x) => setF({ ...f, opening: x.target.value })}
            />
          </FormRow>
        </div>
        <div className="mt-3">
          <FormRow label="Local" htmlFor="ev">
            <Input
              id="ev"
              value={f.venue ?? ""}
              onChange={(x) => setF({ ...f, venue: x.target.value })}
              placeholder="Não informado"
            />
          </FormRow>
        </div>
      </Section>
      <Section title="Política de reservas">
        <FormRow
          label="Prazo de validade da reserva (dias)"
          htmlFor="eh"
          hint="Vazio = sem política. Quando definido, reservas vencidas são sinalizadas para ação manual; nenhuma negociação é cancelada automaticamente."
        >
          <Input
            id="eh"
            type="number"
            min={1}
            value={f.hold ?? ""}
            onChange={(x) => setF({ ...f, hold: x.target.value })}
          />
        </FormRow>
        {f.hold === "" && (
          <div className="mt-3">
            <Pending title="Política não definida">
              Informe o prazo oficial quando a Indumóveis definir a regra.
            </Pending>
          </div>
        )}
      </Section>
      <Section title="Modelo contratual" className="lg:col-span-2">
        <Textarea
          className="min-h-56 font-mono text-sm"
          value={f.template ?? ""}
          onChange={(x) => setF({ ...f, template: x.target.value })}
          placeholder="Cole aqui o modelo aprovado pelo jurídico. Ele será copiado como rascunho inicial de cada novo contrato."
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Marcadores de unidade: {UNIT_PLACEHOLDERS.join(", ")}. São preenchidos com a nomenclatura
          atual apenas quando um novo contrato é preparado; contratos existentes não mudam.
        </p>
      </Section>
      <div className="lg:col-span-2">
        <Button type="submit" disabled={m.isPending}>
          Salvar edição
        </Button>
      </div>
    </form>
  );
}

function Checklists() {
  const { data = [] } = useTemplates();
  const [name, setName] = useState("");
  const add = useDbMutation(
    () => api.insert("checklist_templates", { name: name.trim(), items: [] }),
    { success: "Checklist criado", onSuccess: () => setName("") },
  );
  return (
    <div className="space-y-4">
      {data.map((t: any) => (
        <TemplateEditor key={t.id} t={t} />
      ))}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate(undefined);
        }}
      >
        <Input
          placeholder="Nome do novo checklist"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full sm:max-w-xs"
        />
        <Button type="submit" variant="outline">
          Adicionar
        </Button>
      </form>
    </div>
  );
}
function TemplateEditor({ t }: { t: any }) {
  const [text, setText] = useState((t.items ?? []).join("\n"));
  const [active, setActive] = useState(t.is_active);
  const m = useDbMutation(
    () =>
      api.update("checklist_templates", t.id, {
        items: text
          .split("\n")
          .map((s: string) => s.trim())
          .filter(Boolean),
        is_active: active,
      }),
    { success: "Checklist salvo" },
  );
  return (
    <Section title={t.name}>
      <FormRow label="Itens (um por linha)" htmlFor={`ti-${t.id}`}>
        <Textarea
          id={`ti-${t.id}`}
          className="min-h-32"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </FormRow>
      <div className="mt-2 flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={active} onCheckedChange={(v) => setActive(!!v)} />
          Ativo
        </label>
        <Button size="sm" onClick={() => m.mutate(undefined)} disabled={m.isPending}>
          Salvar
        </Button>
      </div>
    </Section>
  );
}

const TABLE_LABEL: Record<string, string> = {
  companies: "Empresa",
  spaces: "Espaço",
  deals: "Negociação",
  contracts: "Contrato",
  installments: "Parcela",
  payments: "Pagamento",
  inspections: "Vistoria",
  documents: "Documento",
  user_roles: "Perfil de usuário",
  role_permissions: "Permissão",
  editions: "Edição",
};
const ACTION: Record<string, string> = { INSERT: "criou", UPDATE: "alterou", DELETE: "removeu" };
function Audit() {
  const { data = [], isLoading } = useAudit();
  const name = useProfileName("admin");
  if (isLoading) return <Loading />;
  return (
    <Section title="Últimas 200 alterações">
      <ul className="divide-y text-sm">
        {data.map((a: any) => (
          <li
            key={a.id}
            className="flex flex-col gap-1 py-2 sm:flex-row sm:justify-between sm:gap-3"
          >
            <span>
              <strong>{name(a.actor)}</strong> {ACTION[a.action]}{" "}
              {TABLE_LABEL[a.table_name] ?? a.table_name}
            </span>
            <span className="tnum shrink-0 text-xs text-muted-foreground">
              {fmtDateTime(a.created_at)}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Terminology() {
  const isAdmin = useIsAdmin();
  const editions = useCompanyEditions().data ?? [];
  const [editionId, setEditionId] = useState("");
  const current = editionId || editions.find((e) => e.is_active)?.id || editions[0]?.id || "";
  const query = useUnitTerminology(current || undefined);
  const [rows, setRows] = useState<UnitTerminologyRow[]>([]);
  useEffect(() => {
    if (!current) return;
    const map = toTerminologyMap(query.data);
    setRows(
      SEGMENT_KEYS.map((key) => ({
        edition_id: current,
        segment_key: key,
        ...(map[key] ?? defaultTerm(key)),
      })),
    );
  }, [current, query.data]);
  const save = useDbMutation(() => api.saveUnitTerminology(rows), {
    success: "Nomenclatura salva",
  });
  const preview = toTerminologyMap(rows);
  const invalid = rows.some((r) => !r.singular.trim() || !r.plural.trim());
  return (
    <Section title="Nomenclatura das unidades comerciais">
      <p className="mb-3 text-sm text-muted-foreground">
        Como cada pavilhão ou área chama suas unidades. Os nomes aparecem em Empresas,
        Comercialização, Mapa e em novos contratos.
      </p>
      <label className="mb-4 flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Edição</span>
        <select
          className="h-9 rounded-md border bg-background px-2"
          value={current}
          onChange={(e) => setEditionId(e.target.value)}
        >
          {editions.map((e) => (
            <option key={e.id} value={e.id}>
              {e.year}
            </option>
          ))}
        </select>
      </label>
      {query.isLoading ? (
        <Loading />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!invalid) save.mutate(undefined);
          }}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">Pavilhão / área</th>
                  <th className="py-2 pr-3 font-medium">Singular</th>
                  <th className="py-2 pr-3 font-medium">Plural</th>
                  <th className="py-2 font-medium">Prévia</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row, index) => {
                  const name = segmentNames[row.segment_key as keyof typeof segmentNames];
                  const update = (patch: Partial<UnitTerminologyRow>) =>
                    setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
                  return (
                    <tr key={row.segment_key}>
                      <td className="py-2 pr-3 font-medium">{name}</td>
                      <td className="py-2 pr-3">
                        <Input
                          aria-label={`Singular para ${name}`}
                          value={row.singular}
                          maxLength={40}
                          disabled={!isAdmin}
                          onChange={(e) => update({ singular: e.target.value })}
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <Input
                          aria-label={`Plural para ${name}`}
                          value={row.plural}
                          maxLength={40}
                          disabled={!isAdmin}
                          onChange={(e) => update({ plural: e.target.value })}
                        />
                      </td>
                      <td className="tnum py-2 text-muted-foreground">
                        {describeUnits(preview, [[row.segment_key as never, 1]])} ·{" "}
                        {describeUnits(preview, [[row.segment_key as never, 3]])}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm">
            Exemplo: <strong>{describeUnits(preview, { p3: 3, external: 2 })}</strong>
          </p>
          {isAdmin && (
            <Button className="mt-4" type="submit" disabled={save.isPending || invalid}>
              Salvar nomenclatura
            </Button>
          )}
        </form>
      )}
    </Section>
  );
}
