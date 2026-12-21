/* eslint-disable @typescript-eslint/no-explicit-any */
import { Identity } from "./Identity";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CalendarPlus2,
  Check,
  ChevronsUpDown,
  FileText,
  Link2,
  LoaderCircle,
  Pencil,
  Save,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FormRow, NativeSelect } from "./ui";
import {
  saveActivity,
  useActivityCategories,
  useAgendaPeople,
  useCommissions,
  useDbMutation,
  useEdition,
  useMe,
} from "@/lib/api";
import {
  activitySources,
  dateKeyInZone,
  localInputInZone,
  type ActivitySource,
} from "@/lib/agenda";
import { civilOffset, durationLabel } from "@/lib/agenda-week";
import { normalizeSearch, orgId, organizationalNotice, type AgendaPerson } from "@/lib/ecosystem";
import { errMsg } from "@/lib/format";
import { ActivityOriginPicker } from "./ActivityOriginPicker";
import { cn } from "@/lib/utils";
import "./ActivityDialog.css";

type ActivityDefaults = {
  assignee?: string;
  commission?: string;
  title?: string;
  description?: string;
  date?: string;
};
type Related = { type: string; id: string };
type ActivityForm = ReturnType<typeof blankForm>;
type EditorSession = {
  identity: string;
  snapshot: any;
  expectedVersion: number;
  timeZone?: string;
  title?: string;
  description?: string;
  date?: string;
  relatedType?: string;
  relatedId?: string;
  userId?: string;
  touched: Set<keyof ActivityForm>;
};

export function ActivityDialog({
  open,
  onOpenChange,
  related,
  defaults,
  activity,
  onSaved,
  onReload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  related?: Related;
  defaults?: ActivityDefaults;
  activity?: any;
  onSaved?: (id: string, date?: string) => void;
  onReload?: () => Promise<any>;
}) {
  const { data: edition } = useEdition();
  const { data: me } = useMe();
  const { data: categories = [] } = useActivityCategories();
  const { data: commissions = [] } = useCommissions();
  const { data: directory = [], directoryError } = useAgendaPeople();
  const [memberFilter, setMemberFilter] = useState("");
  const [personSearch, setPersonSearch] = useState("");
  const people = useMemo(() => {
    const list = [...directory];
    for (const row of activity?.activity_assignees ?? []) {
      if (row.person_id && !list.some((p) => p.id === row.profile_id)) {
        const i = list.findIndex((p) => p.personId === row.person_id);
        const unchanged = {
          id: row.profile_id,
          full_name: row.profiles.full_name,
          commissions: list[i]?.commissions,
          portrait: list[i]?.portrait,
        };
        if (i < 0) list.push(unchanged);
        else list[i] = unchanged;
      }
    }
    return list;
  }, [directory, activity]);
  const personName = (p: AgendaPerson) =>
    (p.full_name || p.email || "Participante") + (orgId(p.id) ? " · " + organizationalNotice : "");
  const idempotency = useRef(crypto.randomUUID());
  const session = useRef<EditorSession | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const submitting = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [form, setForm] = useState(() => blankForm(defaults, related));

  useEffect(() => {
    if (!open) {
      session.current = null;
      return;
    }
    const identity = activity?.id ?? "new";
    if (!session.current || session.current.identity !== identity) {
      // Keep the record/version that this editing session actually started from.
      session.current = {
        identity,
        snapshot: activity,
        expectedVersion: activity?.version ?? 0,
        timeZone: edition?.timezone,
        title: defaults?.title,
        description: defaults?.description,
        date: defaults?.date,
        relatedType: related?.type,
        relatedId: related?.id,
        userId: me?.id,
        touched: new Set(),
      };
      setForm(
        activity ? activityForm(activity, edition?.timezone) : blankForm(defaults, related, me?.id),
      );
      setPersonSearch("");
      setMemberFilter("");
      setDirty(false);
      if (!activity) idempotency.current = crypto.randomUUID();
      return;
    }

    // Late context may fill untouched fields, without replacing a draft after a refetch.
    const current = session.current;
    const patch: Partial<ActivityForm> = {};
    const fill = <K extends keyof ActivityForm>(key: K, value: ActivityForm[K]) => {
      if (!current.touched.has(key)) patch[key] = value;
    };
    if (current.timeZone !== edition?.timezone) {
      current.timeZone = edition?.timezone;
      if (current.snapshot) {
        const localized = activityForm(current.snapshot, edition?.timezone);
        fill("start", localized.start);
        fill("end", localized.end);
      }
    }
    if (!current.snapshot) {
      if (current.title !== defaults?.title) fill("title", defaults?.title ?? "");
      if (current.description !== defaults?.description)
        fill("description", defaults?.description ?? "");
      if (current.date !== defaults?.date) {
        if (!current.touched.has("start") && !current.touched.has("end")) {
          const schedule = blankForm(defaults);
          fill("start", schedule.start);
          fill("end", schedule.end);
        }
        current.date = defaults?.date;
      }
      if (current.relatedType !== related?.type) fill("relatedType", related?.type ?? "");
      if (current.relatedId !== related?.id) fill("relatedId", related?.id ?? "");
      if (current.userId !== me?.id) fill("primaryAssignee", defaults?.assignee ?? me?.id ?? "");
      current.title = defaults?.title;
      current.description = defaults?.description;
      current.relatedType = related?.type;
      current.relatedId = related?.id;
      current.userId = me?.id;
    }
    if (Object.keys(patch).length) setForm((value) => ({ ...value, ...patch }));
  }, [open, activity, edition?.timezone, defaults, related, me?.id]);

  const close = (next: boolean) => {
    if (submitting.current) return;
    if (!next && dirty && !window.confirm("Descartar as alterações não salvas?")) return;
    onOpenChange(next);
  };
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    session.current?.touched.add(key);
    setDirty(true);
    setForm((current) => ({ ...current, [key]: value }));
  };
  const origin = form.relatedType as ActivitySource;
  const source = activitySources[origin];
  const availableSource = source && me?.perms?.[source.module]?.read;
  const zone = edition?.timezone ?? "America/Sao_Paulo";
  const today = dateKeyInZone(new Date(), zone);
  const minutes =
    form.start && form.end
      ? Math.round((Date.parse(form.end + "Z") - Date.parse(form.start + "Z")) / 60_000)
      : 0;
  const at = (value: string, time: string) => value.slice(0, 10) + "T" + time;
  const shift = (value: string, delta: number) =>
    new Date(Date.parse(value + "Z") + delta * 60_000).toISOString().slice(0, 16);
  const pickDay = (date: string) => {
    const start = at(date, form.start.slice(11) || "09:00");
    set("start", start);
    set(
      "end",
      !form.start && !form.allDay
        ? shift(start, 60)
        : form.end
          ? shift(start, Math.max(0, minutes))
          : "",
    );
  };
  const startValue = form.allDay ? form.start.slice(0, 10) : form.start;
  const endValue = form.allDay ? form.end.slice(0, 10) : form.end;
  const invalid =
    endValue && !startValue
      ? "Informe o início antes do fim."
      : endValue && endValue < startValue
        ? "O fim não pode ser anterior ao início."
        : "";
  const missingOrigin = !!form.relatedType && !form.relatedId;
  const peopleIds = [...new Set([form.primaryAssignee, ...form.assigneeIds].filter(Boolean))];
  const filtered = people.filter(
    (p) =>
      peopleIds.includes(p.id) ||
      ((!memberFilter || p.commissions?.includes(memberFilter)) &&
        normalizeSearch(personName(p)).includes(normalizeSearch(personSearch))),
  );
  const names = (ids: string[]) =>
    people
      .filter((row) => !orgId(row.id) && ids.includes(row.id))
      .map((row) => row.full_name || row.email)
      .join(", ");
  const previousIds = new Set<string>(
    (session.current?.snapshot?.activity_assignees ?? []).map(
      (row: { profile_id: string }) => row.profile_id,
    ),
  );
  const added = names(peopleIds.filter((id) => !previousIds.has(id) && id !== me?.id));
  const recipients = names([
    ...new Set([...peopleIds, activity?.created_by ?? me?.id].filter(Boolean)),
  ]);
  const summary = startValue
    ? new Date(startValue.slice(0, 10) + "T12:00:00Z").toLocaleDateString("pt-BR", {
        timeZone: "UTC",
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "Data a definir";
  const mutation = useDbMutation(
    async () => {
      if (submitting.current) throw new Error("Salvamento em andamento");
      if (!edition) throw new Error("A edição ainda não foi carregada");
      if (invalid) throw new Error(invalid);
      if (peopleIds.some((id) => orgId(id) && !people.some((p) => p.id === id)))
        throw new Error("Confirme a seleção no diretório antes de salvar.");
      if (missingOrigin) throw new Error("Escolha o registro da origem.");
      submitting.current = true;
      try {
        return await saveActivity({
          p_activity_id: activity?.id ?? null,
          p_edition_id: edition.id,
          p_title: form.title,
          p_description: form.description || null,
          p_kind: form.kind,
          p_category_id: form.categoryId || null,
          p_start_local: form.allDay && form.start ? at(form.start, "00:00") : form.start || null,
          p_end_local: form.allDay && form.end ? at(form.end, "00:00") : form.end || null,
          p_all_day: form.allDay,
          p_location: form.location || null,
          p_primary_assignee: form.primaryAssignee || null,
          p_assignee_ids: peopleIds.filter((id) => id !== form.primaryAssignee),
          p_commission_ids: form.commissionIds,
          p_related_type: form.relatedType || null,
          p_related_id: form.relatedId || null,
          p_expected_version: session.current?.expectedVersion ?? 0,
          p_idempotency_key: activity ? null : idempotency.current,
          includePeople: !!me?.perms?.agenda?.write,
        });
      } finally {
        submitting.current = false;
      }
    },
    {
      success: activity ? "Atividade atualizada" : "Atividade registrada",
      onSuccess: (id) => {
        setDirty(false);
        onOpenChange(false);
        onSaved?.(id, form.start.slice(0, 10) || undefined);
      },
    },
  );

  const reload = async () => {
    if (!onReload || !window.confirm("Descartar o rascunho e carregar a versão atual?")) return;
    const latest = await onReload();
    if (!latest || !session.current || session.current.identity !== latest.id) return;
    session.current.snapshot = latest;
    session.current.expectedVersion = latest.version;
    session.current.touched.clear();
    setForm(activityForm(latest, zone));
    setDirty(false);
    mutation.reset();
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="activity-editor"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const trigger = document.activeElement;
          triggerRef.current =
            trigger instanceof HTMLElement && trigger !== document.body ? trigger : null;
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          // O editor também abre a partir de fichas e painéis sem DialogTrigger.
          // Um detalhe reaberto tem seu próprio destino de foco.
          const trigger = triggerRef.current;
          if (trigger?.isConnected && document.activeElement === document.body)
            trigger.focus({ preventScroll: true });
        }}
      >
        <DialogHeader className="activity-editor__header">
          <span className="activity-editor__eyebrow">
            {activity ? <Pencil aria-hidden="true" /> : <CalendarPlus2 aria-hidden="true" />}
            Agenda Indumóveis
          </span>
          <DialogTitle className="activity-editor__title">
            {activity ? "Editar atividade" : "Nova atividade"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Informações, programação e equipe em um só lugar.
          </DialogDescription>
        </DialogHeader>
        <form
          className="activity-editor__form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!mutation.isPending && !invalid && !missingOrigin && form.title.trim())
              mutation.mutate(undefined);
          }}
        >
          <div className="activity-editor__body">
            <FormGroup title="Assunto e tipo" icon={FileText}>
              <FormRow label="Título *" htmlFor="activity-title">
                <Input
                  id="activity-title"
                  ref={titleRef}
                  required
                  maxLength={200}
                  value={form.title}
                  onChange={(event) => set("title", event.target.value)}
                />
              </FormRow>
              <div className="activity-editor__columns">
                <FormRow label="Tipo" htmlFor="activity-kind">
                  <NativeSelect
                    id="activity-kind"
                    value={form.kind}
                    onChange={(event) => set("kind", event.target.value)}
                  >
                    <option value="tarefa">Tarefa</option>
                    <option value="reuniao">Reunião</option>
                    <option value="prazo">Prazo</option>
                    <option value="entrega">Entrega</option>
                    <option value="pendencia">Pendência</option>
                  </NativeSelect>
                </FormRow>
                <FormRow label="Categoria" htmlFor="activity-category">
                  <NativeSelect
                    id="activity-category"
                    value={form.categoryId}
                    onChange={(event) => set("categoryId", event.target.value)}
                  >
                    <option value="">Sem categoria</option>
                    {categories
                      .filter((row: any) => row.is_active || row.id === form.categoryId)
                      .map((row: any) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                  </NativeSelect>
                </FormRow>
              </div>
              <FormRow label="Descrição" htmlFor="activity-description">
                <Textarea
                  id="activity-description"
                  placeholder="Detalhes opcionais"
                  maxLength={4000}
                  value={form.description}
                  onChange={(event) => set("description", event.target.value)}
                />
              </FormRow>
            </FormGroup>

            <FormGroup title="Quando e onde" icon={CalendarDays}>
              <div className="activity-editor__presets">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={form.start.startsWith(today)}
                  onClick={() => pickDay(today)}
                >
                  Hoje
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={form.start.startsWith(civilOffset(today, 1))}
                  onClick={() => pickDay(civilOffset(today, 1))}
                >
                  Amanhã
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={!form.start}
                  onClick={() => {
                    set("start", "");
                    set("end", "");
                    set("allDay", false);
                  }}
                >
                  Sem data
                </Button>
                <label className="activity-editor__all-day">
                  <Checkbox
                    checked={form.allDay}
                    onCheckedChange={(value) => {
                      set("allDay", value === true);
                      if (!form.start && value) pickDay(today);
                    }}
                  />
                  Dia inteiro
                </label>
              </div>
              <div className="activity-editor__columns">
                <FormRow label="Início" htmlFor="activity-start">
                  <Input
                    id="activity-start"
                    type={form.allDay ? "date" : "datetime-local"}
                    value={startValue}
                    onChange={(event) => {
                      const value = event.target.value;
                      const next =
                        value && form.allDay ? at(value, form.start.slice(11) || "09:00") : value;
                      set("start", next);
                      if (next && minutes > 0) set("end", shift(next, minutes));
                    }}
                  />
                </FormRow>
                <FormRow label="Fim" htmlFor="activity-end">
                  <Input
                    id="activity-end"
                    type={form.allDay ? "date" : "datetime-local"}
                    min={startValue || undefined}
                    value={endValue}
                    aria-invalid={!!invalid}
                    aria-describedby={invalid ? "activity-time-error" : undefined}
                    onChange={(event) =>
                      set(
                        "end",
                        event.target.value && form.allDay
                          ? at(event.target.value, form.end.slice(11) || "10:00")
                          : event.target.value,
                      )
                    }
                  />
                </FormRow>
              </div>
              {invalid && (
                <p role="alert" id="activity-time-error">
                  {invalid}
                </p>
              )}
              <div className={cn(!form.allDay && form.start && "activity-editor__place")}>
                {!form.allDay && form.start && (
                  <FormRow label="Duração em minutos" htmlFor="activity-duration">
                    <Input
                      type="number"
                      id="activity-duration"
                      min="0"
                      step="1"
                      placeholder="Sem duração"
                      value={form.end && minutes >= 0 ? minutes : ""}
                      onChange={(e) => {
                        const value = e.target.valueAsNumber;
                        if (!e.target.value) set("end", "");
                        else if (Number.isSafeInteger(value) && value >= 0 && value < 52596000)
                          set("end", shift(form.start, value));
                      }}
                    />
                  </FormRow>
                )}
                <FormRow label="Local" htmlFor="activity-location">
                  <Input
                    id="activity-location"
                    maxLength={240}
                    value={form.location}
                    onChange={(event) => set("location", event.target.value)}
                    placeholder="Onde será?"
                  />
                </FormRow>
              </div>
              <p className="activity-editor__summary" aria-live="polite">
                {!invalid && (
                  <strong>
                    {summary}
                    {form.allDay
                      ? " · dia inteiro"
                      : form.start &&
                        ` · ${form.start.slice(11)}${minutes > 0 ? " · " + durationLabel(minutes) : ""}`}
                  </strong>
                )}
                {form.start && <span>{zone.replaceAll("_", " ")}</span>}
              </p>
            </FormGroup>

            <FormGroup title="Equipe" icon={Users}>
              {directoryError && (
                <p role="alert">
                  Não foi possível consultar o diretório. Os vínculos atuais serão preservados.
                </p>
              )}
              <div className="activity-editor__columns">
                <FormRow label="Buscar pessoa" htmlFor="activity-person-search">
                  <Input
                    id="activity-person-search"
                    type="search"
                    value={personSearch}
                    onChange={(e) => setPersonSearch(e.target.value)}
                    placeholder="Nome do responsável ou participante"
                  />
                </FormRow>
                {people.some((p) => p.commissions?.length) && (
                  <FormRow label="Filtrar integrantes" htmlFor="activity-members">
                    <NativeSelect
                      id="activity-members"
                      value={memberFilter}
                      onChange={(e) => setMemberFilter(e.target.value)}
                    >
                      <option value="">Todas as comissões</option>
                      {commissions
                        .filter((c) => c.is_active)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </NativeSelect>
                  </FormRow>
                )}
              </div>
              <FormRow label="Responsável principal" htmlFor="activity-primary">
                <NativeSelect
                  id="activity-primary"
                  value={form.primaryAssignee}
                  onChange={(event) => {
                    set("primaryAssignee", event.target.value);
                    set(
                      "assigneeIds",
                      form.assigneeIds.filter(
                        (id) => id !== event.target.value && id !== form.primaryAssignee,
                      ),
                    );
                  }}
                >
                  {form.primaryAssignee && !people.some((p) => p.id === form.primaryAssignee) && (
                    <option value={form.primaryAssignee} disabled>
                      {directoryError ? "Responsável indisponível" : "Carregando responsável…"}
                    </option>
                  )}
                  <option value="">Sem responsável principal</option>
                  {filtered.map((person) => (
                    <option key={person.id} value={person.id}>
                      {personName(person)}
                    </option>
                  ))}
                </NativeSelect>
              </FormRow>
              <div className="activity-editor__columns">
                <MultiSelect
                  label="Participantes"
                  items={filtered
                    .filter((person) => person.id !== form.primaryAssignee)
                    .map((person: any) => ({
                      id: person.id,
                      label: personName(person),
                      portrait: person.portrait,
                    }))}
                  values={form.assigneeIds.filter((id) => id !== form.primaryAssignee)}
                  onChange={(values) => set("assigneeIds", values)}
                />
                <MultiSelect
                  label="Comissões relacionadas"
                  items={commissions
                    .filter((row: any) => row.is_active || form.commissionIds.includes(row.id))
                    .map((row: any) => ({ id: row.id, label: row.name }))}
                  values={form.commissionIds}
                  onChange={(values) => set("commissionIds", values)}
                />
              </div>
            </FormGroup>

            <FormGroup title="Vínculo" icon={Link2}>
              {related || (source && !availableSource) ? (
                <p>
                  {source?.label ?? "Origem"}{" "}
                  {["company", "inspection", "deal", "installment"].includes(origin)
                    ? "vinculada"
                    : "vinculado"}{" "}
                  pelo módulo de origem.
                </p>
              ) : (
                <FormRow label="Origem" htmlFor="activity-related-type">
                  <NativeSelect
                    id="activity-related-type"
                    value={form.relatedType}
                    onChange={(event) => {
                      set("relatedType", event.target.value);
                      set("relatedId", "");
                    }}
                  >
                    <option value="">Sem vínculo</option>
                    {Object.entries(activitySources)
                      .filter(([, item]) => me?.perms?.[item.module]?.read)
                      .map(([key, item]) => (
                        <option key={key} value={key}>
                          {item.label}
                        </option>
                      ))}
                  </NativeSelect>
                </FormRow>
              )}
              {availableSource && (
                <ActivityOriginPicker
                  key={origin}
                  kind={origin}
                  value={form.relatedId}
                  locked={!!related}
                  onChange={(id) => set("relatedId", id)}
                />
              )}
              {missingOrigin && <p role="status">Selecione um registro para salvar o vínculo.</p>}
              {peopleIds.some((id) => orgId(id)) && <p>{organizationalNotice}</p>}
              <div className="activity-editor__notice">
                <b>Avisos da atividade</b>
                {added && (!activity || activity.status === "aberta") && (
                  <p>Inclusão para {added}.</p>
                )}
                {activity?.status === "aberta" &&
                  names([...peopleIds, activity.created_by].filter((id) => id !== me?.id)) && (
                    <p>
                      Alterações para{" "}
                      {names([...peopleIds, activity.created_by].filter((id) => id !== me?.id))}.
                    </p>
                  )}
                {(!activity || activity.status === "aberta") && form.start && recipients && (
                  <p>Lembrete até 60 min antes para {recipients}.</p>
                )}
                <p>
                  O envio depende de acesso à atividade e dispositivo ativo. Comissões não recebem
                  avisos por vínculo.
                </p>
              </div>
            </FormGroup>
          </div>
          {mutation.isError && (
            <div className="activity-editor__error" role="alert">
              {errMsg(mutation.error)}
              {onReload && errMsg(mutation.error).includes("alterada por outra pessoa") && (
                <Button variant="link" type="button" onClick={() => void reload()}>
                  Carregar versão atual
                </Button>
              )}
            </div>
          )}
          <DialogFooter className="activity-editor__footer">
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Voltar
            </Button>
            <Button
              type="submit"
              disabled={
                mutation.isPending || !form.title.trim() || !!invalid || missingOrigin || !edition
              }
            >
              {mutation.isPending ? (
                <LoaderCircle className="activity-editor__saving" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              {mutation.isPending ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FormGroup({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="activity-editor__group">
      <legend className="activity-editor__legend">
        <span className="activity-editor__section-icon">
          <Icon aria-hidden="true" />
        </span>
        {title}
      </legend>
      <div className="activity-editor__fields">{children}</div>
    </fieldset>
  );
}

function MultiSelect({
  label,
  items,
  values,
  onChange,
}: {
  label: string;
  items: { id: string; label: string; portrait?: string | null }[];
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const selected = useMemo(() => items.filter((item) => values.includes(item.id)), [items, values]);
  return (
    <div className="space-y-1.5">
      <p id={labelId} className="text-sm font-medium">
        {label}
      </p>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-labelledby={labelId}
            className="activity-editor__multi-select w-full justify-between font-normal"
          >
            <span>
              {selected.length
                ? `${selected.length} selecionado${selected.length > 1 ? "s" : ""}`
                : "Selecionar…"}
            </span>
            <ChevronsUpDown className="size-4 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="activity-editor__choices w-[var(--radix-popover-trigger-width)] p-0"
        >
          <Command>
            <CommandInput placeholder="Buscar…" aria-label={`Buscar em ${label}`} />
            <CommandList>
              <CommandEmpty>Nenhum resultado.</CommandEmpty>
              <CommandGroup>
                {items.map((item, index) => (
                  <CommandItem
                    key={item.id}
                    value={item.label + " " + index}
                    onSelect={() =>
                      onChange(
                        values.includes(item.id)
                          ? values.filter((id) => id !== item.id)
                          : [...values, item.id],
                      )
                    }
                  >
                    <Check
                      className={cn(
                        "size-4",
                        values.includes(item.id) ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {item.portrait ? (
                      <Identity name={item.label} portrait={item.portrait} />
                    ) : (
                      item.label
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((item) => (
            <span key={item.id} className="activity-editor__selection">
              {item.label}
              <button
                type="button"
                className="activity-editor__remove-selection"
                aria-label={`Remover ${item.label}`}
                onClick={() => onChange(values.filter((id) => id !== item.id))}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function blankForm(defaults?: ActivityDefaults, related?: Related, me?: string) {
  return {
    title: defaults?.title ?? "",
    description: defaults?.description ?? "",
    kind: "tarefa",
    categoryId: "",
    start: defaults?.date ? defaults.date + "T09:00" : "",
    end: defaults?.date ? defaults.date + "T10:00" : "",
    allDay: false,
    location: "",
    primaryAssignee: defaults?.assignee ?? me ?? "",
    assigneeIds: [] as string[],
    commissionIds: defaults?.commission ? [defaults.commission] : ([] as string[]),
    relatedType: related?.type ?? "",
    relatedId: related?.id ?? "",
  };
}

function activityForm(activity: any, timeZone = "America/Sao_Paulo") {
  return {
    title: activity.title,
    description: activity.description ?? "",
    kind: activity.kind,
    categoryId: activity.category_id ?? "",
    start: localInputInZone(activity.start_at, timeZone),
    end: localInputInZone(activity.end_at, timeZone),
    allDay: !!activity.all_day,
    location: activity.location ?? "",
    primaryAssignee: activity.assignee_id ?? "",
    assigneeIds: (activity.activity_assignees ?? [])
      .map((row: any) => row.profile_id)
      .filter((id: string) => id !== activity.assignee_id),
    commissionIds: (activity.activity_commissions ?? []).map((row: any) => row.commission_id),
    relatedType: activity.related_type ?? "",
    relatedId: activity.related_id ?? "",
  };
}
