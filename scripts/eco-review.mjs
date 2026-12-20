// Isolated rehearsal only. No Auth/Storage credentials, transport or application bootstrap.
import { createHash, randomUUID } from "node:crypto";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import postgres from "postgres";

const check = (value, why) => {
  if (!value) throw new Error(why);
};
const normalize = (s) => s?.normalize("NFC").trim().toLocaleLowerCase("pt-BR") || "";
const key = (s) => normalize(s).normalize("NFD").replace(/\p{M}/gu, "");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const hash = (x) => digest(JSON.stringify(x));
const emailValid = (v) => !!v && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const blocked = new Set(["L20", "L27"]);

export function identity(row, source, candidates, rows) {
  if (!row.name) return { action: "sem ocupante" };
  const name = normalize(row.name),
    email = normalize(row.email);
  if (
    source &&
    (source.source_hash !== row.hash ||
      source.source_ref !== row.ref ||
      source.source_key !== row.key)
  )
    return { action: "revisar origem" };
  if (
    row.ref === "L10" ||
    name.split(/\s+/).length < 2 ||
    rows.some(
      (r) => r !== row && (key(r.name) === key(name) || (email && normalize(r.email) === email)),
    )
  )
    return { action: "revisar identidade" };
  const last = key(name).split(" ").at(-1),
    first = key(name).split(" ")[0];
  const matches = candidates.filter((c) => {
    const n = key(c.name);
    return (
      (email && normalize(c.email) === email) ||
      key(name) === n ||
      c.id === source?.person_id ||
      (n.startsWith(first + " ") && n.endsWith(" " + last)) ||
      n === first
    );
  });
  const person = matches.find(
    (c) =>
      c.domain === "pessoa" &&
      normalize(c.name) === name &&
      (source?.person_id === c.id || (email && normalize(c.email) === email)),
  );
  const other = matches.filter(
    (c) =>
      c !== person &&
      !(
        person?.profile_id &&
        person.profile_id === c.id &&
        c.domain === "perfil" &&
        c.active &&
        normalize(c.name) === name &&
        normalize(c.email) === email
      ),
  );
  if (
    other.length ||
    (source && !person) ||
    (person && email && person.email && normalize(person.email) !== email)
  )
    return { action: "revisar identidade", signals: matches.map((c) => c.domain) };
  if (person)
    return {
      action: source ? "preservar" : "reutilizar",
      id: person.id,
      revision: person.revision,
      complete: !!email && !person.email,
    };
  return { action: "criar pessoa" };
}

export function classify(row, areas) {
  if (row.kind === "cargo_externo")
    return { action: "independente", kind: "entity", title: row.title };
  const central = ["L01", "L02"].includes(row.ref);
  if (!central && row.kind !== "comissao") return { action: "pendente" };
  const literal = areas.filter((c) =>
    central ? c.is_coordinating : normalize(c.name) === normalize(row.title),
  );
  const candidate = areas.filter(
    (c) => row.candidate && normalize(c.name) === normalize(row.candidate),
  );
  const role = central
    ? { kind: "office", title: row.title }
    : { kind: "commission", title: "Integra" };
  if (literal.length === 1 && literal[0].is_active)
    return { ...role, action: "usar", id: literal[0].id };
  if (literal.length || central || candidate.length > 1 || candidate.some((c) => !c.is_active))
    return { action: "revisar catálogo" };
  if (row.match === "revisar" && candidate.length === 1)
    return { ...role, action: "equivalência", candidate: candidate[0].id };
  return row.match === "sem_equivalente_evidente"
    ? { ...role, action: "propor" }
    : { action: "revisar catálogo" };
}

async function preview(t, ed, manifest) {
  const { rows, source, version } = manifest;
  const sources = await t`select * from eco_roster where edition_id=${ed}`;
  const areas = await t`select * from commissions where edition_id=${ed} order by id`;
  const candidates =
    await t`select id,name,email,profile_id,revision,'pessoa' as domain,true as active from eco_people
   union all select coalesce(p.id,a.id),coalesce(p.full_name,a.raw_user_meta_data->>'full_name'),coalesce(p.email,a.email),null,null,'perfil',
   a.id is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()) and lower(p.email)=lower(a.email)
   from profiles p full join auth.users a using(id)
   union all select id,null,email,null,null,'login',false from auth.users a where not exists(select from profiles p where p.id=a.id and lower(p.email)=lower(a.email))
   union all select id,name,email,null,null,'contato',false from contacts
   union all select id,legal_name,email,null,null,'empresa',false from companies
   order by id,domain`;
  const roles = await t`select * from eco_memberships where edition_id=${ed} order by id`;
  const portraits = await t`select * from eco_portraits where edition_id=${ed} order by id`;
  return rows.map((row) => {
    const { ref } = row;
    const prior = sources.find(
      (s) => s.source_key === row.key || (s.source_version === version && s.source_ref === ref),
    );
    const person = identity(row, prior, candidates, rows);
    const area = classify(row, areas);
    const links = roles.filter((m) => m.person_id === person.id);
    const photos = portraits.filter((p) => p.person_id === person.id);
    const hasPhoto = photos.some((p) => !p.retired_at);
    const photo = blocked.has(ref)
      ? "bloqueado"
      : hasPhoto
        ? "preservar"
        : (row.photo?.status ?? "pendente");
    const catalog = areas.filter((c) => [area.id, area.candidate].includes(c.id));
    const token = hash([source, version, ed, row, prior, person, area, catalog, links, photos]);
    return { ref, person, area, photo, token };
  });
}

async function record(t, ed, actor, batch, ref, person, table, record) {
  const changes = { table, id: record.id ?? person, ref, after: hash(record) };
  await t`insert into eco_history(edition_id,actor,person_id,action,source,changes)
 values(${ed},${actor},${person},'add',${batch},${t.json(changes)})`;
}

async function apply(t, ctx, plan, created) {
  const { ed, actor, batch, manifest, decisions, directory } = ctx;
  let count = 0;
  for (const decision of decisions) {
    const { ref, proof } = decision;
    const step = plan.find((x) => x.ref === ref);
    check(step && proof?.trim() && step.token === decision.token, "Prévia vencida ou incompleta");
    const row = manifest.rows.find((x) => x.ref === ref);
    const { area, person } = step;
    let pid = person.id,
      unit = area.id;
    const add = async (table, added) => {
      await record(t, ed, actor, batch, ref, pid ?? null, table, added);
      count++;
    };
    if (decision.area === "reuse") {
      check(area.action === "usar" || area.action === "equivalência", "Sem correspondência única");
      unit = area.id ?? area.candidate;
      check(unit === decision.confirmedId, "Confirme o ID da comissão");
    } else if (decision.area === "distinct") {
      check(["propor", "equivalência"].includes(area.action), "Comissão não elegível");
      const [newArea] =
        await t`insert into commissions(edition_id,name,slug) values(${ed},${row.title},${"org-" + row.key.slice(0, 16)}) returning *`;
      unit = newArea.id;
      await add("commissions", newArea);
    } else
      check(
        !decision.area || (decision.area === "entity" && area.kind === "entity"),
        "Relação inválida",
      );
    if (!decision.identity || !row.name) continue;
    check(
      ["criar pessoa", "preservar", "reutilizar"].includes(person.action),
      "Identidade em revisão",
    );
    if (!pid) {
      const email = decision.email ? row.email : null;
      check(!email || emailValid(email), "Endereço inválido");
      const [newPerson] =
        await t`insert into eco_people(name,email) values(${row.name},${email}) returning *`;
      pid = newPerson.id;
      await add("eco_people", newPerson);
    }
    if (person.action !== "preservar") {
      const [roster] =
        await t`insert into eco_roster(edition_id,person_id,source_key,source_version,source_hash,source_ref,created_by,review)
      values(${ed},${pid},${row.key},${manifest.version},${row.hash},${ref},${actor},${!decision.area}) returning *`;
      await add("eco_roster", roster);
    }
    if (decision.area) {
      const existing =
        await t`select id from eco_memberships where edition_id=${ed} and person_id=${pid}
    and commission_id is not distinct from ${unit ?? null} and kind=${area.kind} and lower(title)=lower(${area.title}) and (ends_on is null or ends_on>=current_date)`;
      if (!existing.length) {
        const [membership] =
          await t`insert into eco_memberships(edition_id,person_id,commission_id,kind,title,origin,evidence,created_by)
       values(${ed},${pid},${unit ?? null},${area.kind},${area.title},${row.title},${proof},${actor}) returning *`;
        await add("eco_memberships", membership);
      }
    }
    if (decision.photo && step.photo !== "preservar") {
      const photo = row.photo;
      check(
        step.photo === "candidata" &&
          idPattern.test(photo.folder) &&
          decision.photo === photo.sha256,
        "Retrato bloqueado ou não confirmado",
      );
      const id = randomUUID(),
        target = join(directory, "objects", id);
      await mkdir(target, { recursive: true, mode: 0o700 });
      created.push(target);
      for (const variant of ["thumb", "detail"]) {
        const data = await readFile(join(directory, photo.folder, variant + ".webp"));
        check(digest(data) === photo.variants[variant], "Arquivo alterado");
        await writeFile(join(target, variant + ".webp"), data, { flag: "wx", mode: 0o600 });
      }
      const [entry] =
        await t`insert into eco_portraits(id,edition_id,person_id,sha256,proof,created_by)
     values(${id},${ed},${pid},${photo.sha256},${proof},${actor}) returning *`;
      await add("eco_portraits", entry);
    }
  }
  return { batch, count };
}

const tables = ["eco_portraits", "eco_memberships", "eco_roster", "eco_people", "commissions"];
async function undo(t, { ed, actor, batch, directory }, retired) {
  const entries =
    await t`select action,changes from eco_history where source=${batch} and edition_id=${ed}`;
  check(entries.length && entries.every((e) => e.action === "add"), "Lote ausente ou já revertido");
  for (const table of tables) {
    for (const { changes } of entries.filter((e) => e.changes.table === table)) {
      const { id, after } = changes;
      const [removed] =
        table === "eco_roster"
          ? await t`delete from eco_roster where edition_id=${ed} and person_id=${id} returning *`
          : await t`delete from ${t(table)} where id=${id} returning *`;
      check(removed && hash(removed) === after, "Registro modificado após o lote");
      if (table === "eco_portraits") retired.push(join(directory, "objects", id));
    }
  }
  await t`insert into eco_history(edition_id,actor,action,source,changes) values(${ed},${actor},'undo',${batch},'{}')`;
  return { batch, removed: entries.length };
}

export async function review({
  port,
  database,
  action,
  actor,
  manifest,
  directory,
  decisions = [],
  batch = randomUUID(),
}) {
  check(
    /^\d{2,5}$/.test(port) && /^indumoveis_eco[a-z_]*$/.test(database),
    "Use a base local isolada",
  );
  check(
    ["preview", "apply", "undo"].includes(action) && idPattern.test(batch) && idPattern.test(actor),
    "Ação ou identificador inválido",
  );
  check(
    manifest.year === 2027 &&
      manifest.version &&
      manifest.rows.every((r, i) => r.ref === "L" + String(i + 1).padStart(2, "0")),
    "Revisar versão ou ordem",
  );
  check(new Set(decisions.map((d) => d.ref)).size === decisions.length, "Decisão repetida");
  const db = postgres({
    host: "127.0.0.1",
    port: Number(port),
    database,
    username: "postgres",
    max: 1,
    onnotice() {},
  });
  const created = [],
    retired = [];
  let result;
  try {
    result = await db.begin(async (t) => {
      await t`select pg_advisory_xact_lock(hashtextextended('ecosystem rehearsal',0))`;
      await t`lock table editions,user_roles,auth.users,profiles,contacts,companies,commissions,eco_people,eco_roster,eco_memberships,eco_portraits in share row exclusive mode`;
      const editions = await t`select id,year from editions where is_active`;
      check(editions.length === 1 && editions[0].year === manifest.year, "Edição divergente");
      const ed = editions[0].id;
      check(
        (await t`select 1 from user_roles where user_id=${actor} and role='admin'`).length,
        "Sem administração",
      );
      const ctx = { ed, actor, batch, manifest, directory, decisions };
      if (action === "undo") return undo(t, ctx, retired);
      const plan = await preview(t, ed, manifest);
      if (action === "preview") return plan;
      check(
        !(await t`select 1 from eco_history where source=${batch}`).length,
        "Lote já utilizado",
      );
      return apply(t, ctx, plan, created);
    });
  } catch (error) {
    for (const path of created) await rm(path, { recursive: true, force: true });
    throw error;
  } finally {
    await db.end();
  }
  for (const path of retired) await rm(path, { recursive: true, force: true });
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const [action, file, actor, input] = process.argv.slice(2);
  const json = async (path) => JSON.parse(await readFile(path, "utf8"));
  const directory = dirname(file);
  const result = await review({
    action,
    actor,
    directory,
    port: process.env.PGPORT,
    database: process.env.PGDATABASE,
    manifest: await json(file),
    decisions: action === "apply" ? await json(input) : [],
    batch: action === "undo" ? input : undefined,
  });
  if (action === "preview")
    await writeFile(join(directory, "preview.json"), JSON.stringify(result, null, 2), {
      mode: 0o600,
    });
  else console.log(result);
}
