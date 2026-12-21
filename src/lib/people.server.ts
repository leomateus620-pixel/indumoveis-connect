import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  digest,
  readSource,
  webpSize,
  type Command,
  type Images,
  type Result,
  type Review,
} from "./people";
import { generateCredential, openVault } from "./credential.server";

const service: SupabaseClient = supabaseAdmin;
type Scope = { op: string; ed: string };
async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  const { data, error } = await service.rpc(name, params);
  if (error) throw Error("Operação em revisão. Confira a edição, os dados e as permissões atuais.");
  return data as T;
}
const decode = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
export async function storePortrait(
  scope: Scope,
  subject: string,
  expected: number,
  images: Images,
  evidence: string,
  proof?: { hash: string; size: number },
) {
  const original = decode(images.original),
    hash = await digest(original);
  const [w, h] = webpSize(original);
  if (w !== h || w < 640 || w > 4096 || (proof && (hash !== proof.hash || proof.size !== w)))
    throw Error("Retrato divergente.");
  const portrait = crypto.randomUUID(),
    bucket = service.storage.from("eco-portraits"),
    uploaded: string[] = [];
  try {
    for (const [key, size] of [
      ["thumb", 160],
      ["detail", 640],
    ] as const) {
      const bytes = decode(images[key]),
        path = portrait + "/" + key + ".webp";
      if (webpSize(bytes).some((x) => x !== size) || bytes.length > 1_400_000)
        throw Error("Variante inválida.");
      const { error } = await bucket.upload(path, bytes, {
        contentType: "image/webp",
        upsert: false,
        cacheControl: "0",
      });
      if (error) throw Error("Envio incompleto.");
      uploaded.push(path);
      const { data } = await bucket.download(path);
      if (
        !data ||
        (await digest(new Uint8Array(await data.arrayBuffer()))) !== (await digest(bytes))
      )
        throw Error("Verificação incompleta.");
    }
    await rpc("person_change", {
      ...scope,
      subject,
      expected,
      action_key: "portrait",
      info: { portrait, sha256: hash, evidence },
    });
  } catch {
    // Preserve referenced assets, including on an ambiguous commit response.
    const { data, error } = await service
      .from("eco_portraits")
      .select("id")
      .eq("id", portrait)
      .maybeSingle();
    if (data) return;
    if (!error && uploaded.length) await bucket.remove(uploaded);
    throw Error("Foto pendente. A referência anterior foi preservada.");
  }
}
const transition = (ticket: string, actor_id: string, next_state: string) =>
  rpc("delivery_transition", { ticket, actor_id, next_state });
function publicAuth() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
async function provision(
  db: SupabaseClient,
  ctx: Scope,
  input: Extract<Command, { action: "grant" }>,
) {
  const vault = openVault();
  await vault.check();
  const password = generateCredential(Number(process.env.PEOPLE_PASSWORD_LENGTH ?? 20));
  const { subject, expected, scope, approved, evidence } = input;
  const { name, email, ticket } = await rpc<{ name: string; email: string; ticket: string }>(
    "person_claim",
    { ...ctx, subject, expected, scope, approved, evidence },
  );
  try {
    await vault.save(ticket, password);
    const { data, error } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
      user_metadata: { full_name: name },
      app_metadata: { central_operation: ticket },
    });
    if (error || !data.user) throw Error();
    const finish = await db.rpc("person_finish", { ticket, account: data.user.id });
    if (finish.error) throw Error();
    // GoTrue removes an unconfirmed password when processing a magic-link OTP.
    // Resend the signup confirmation instead so the generated password survives verification.
    const notice = await publicAuth().auth.resend({ email, type: "signup" });
    if (notice.error) throw Error();
    await transition(ticket, ctx.op, "sent");
    return { notice: "Instruções de retirada enviadas. Aguardando o titular." };
  } catch {
    // A timed-out create is never retried or treated as proof of non-existence.
    await transition(ticket, ctx.op, "review").catch(() => undefined);
    throw Error("Etapa interrompida. Confira a conta antes da recuperação individual.");
  }
}
async function recover(ctx: Scope, subject: string, db: SupabaseClient) {
  const vault = openVault();
  const { data: a } = await service
    .from("person_access")
    .select("*")
    .eq("person_id", subject)
    .eq("edition_id", ctx.ed)
    .single();
  if (!a || a.state === "collected" || a.state === "revoked") throw Error("Entrega indisponível.");
  let account = a.profile_id as string | null;
  if (!account) {
    // Reconcile a lost provider response by a server-controlled operation, never by name.
    for (let page = 1; ; page++) {
      const { data, error } = await service.auth.admin.listUsers({ page, perPage: 100 });
      if (error) throw Error("Provedor indisponível.");
      const found = data.users.find((u) => u.app_metadata.central_operation === a.operation);
      if (found) {
        account = found.id;
        break;
      }
      if (data.users.length < 100) break;
    }
    if (!account) throw Error("Conta não localizada. Revise a operação no provedor.");
    const result = await db.rpc("person_finish", { ticket: a.operation, account });
    if (result.error) throw Error("Vínculo em revisão.");
  }
  const {
    data: { user },
  } = await service.auth.admin.getUserById(account!);
  if (!user?.email || user.app_metadata.central_operation !== a.operation)
    throw Error("Conta divergente.");
  await vault.revoke(a.operation);
  await transition(a.operation, ctx.op, "revoked");
  const { error } = await publicAuth().auth.signInWithOtp({
    email: user.email,
    options: { shouldCreateUser: false },
  });
  if (error) throw Error("Retirada revogada. Solicite o acesso individual na tela de entrada.");
  return {
    notice: "Retirada revogada. Acesso individual enviado para alteração voluntária em Meu perfil.",
  };
}
export async function execute(op: string, db: SupabaseClient, input: Command): Promise<Result> {
  const ctx = { op, ed: input.ed };
  const { data, error: isError } = await db.rpc("has_role", { _user_id: op, _role: "admin" });
  if (isError || !data || input.destination !== new URL(process.env.SUPABASE_URL!).host)
    throw Error("Confira ambiente e permissão administrativa.");
  const { data: edition } = await db
    .from("editions")
    .select("year")
    .eq("id", ctx.ed)
    .eq("is_active", true)
    .single();
  if (!edition) throw Error("Edição alterada.");
  if (input.action === "grant") return provision(db, ctx, input);
  if (input.action === "revoke") return recover(ctx, input.subject, db);
  if (input.action === "change") {
    const { subject, expected, info, kind } = input;
    if (kind === "portrait") {
      if (!subject || !input.photo) throw Error("Confira o retrato.");
      await storePortrait(ctx, subject, expected, input.photo, info.evidence);
      return { id: subject };
    }
    return {
      id: await rpc<string>("person_change", { ...ctx, subject, expected, action_key: kind, info }),
    };
  }
  if (edition.year !== 2027) throw Error("O kit não corresponde à edição ativa.");
  const items = await readSource(input.source);
  if (input.action === "preview")
    return { rows: await rpc<Review[]>("person_review", { ...ctx, items }) };
  const item = items.find((x) => x.ref === input.ref);
  if (
    !item ||
    ["L03", "L10"].includes(item.ref) ||
    (input.unit && ["L20", "L26"].includes(item.ref))
  )
    throw Error("Decisão não permitida para a linha.");
  const { unit, evidence } = input;
  const { id, revision } = await rpc<{ id: string | null; revision: number }>("person_apply", {
    ...ctx,
    item,
    expected: input.version,
    unit,
    evidence,
  });
  if (id && input.photo && item.foto.sha256 && !["L20", "L27"].includes(item.ref)) {
    try {
      await storePortrait(ctx, id, revision, input.photo, evidence, {
        hash: item.foto.sha256,
        size: item.ref === "L05" ? 1254 : 1080,
      });
    } catch {
      return { id, notice: "Cadastro salvo. Foto pendente." };
    }
  }
  return { id, notice: "Conferido" };
}
export async function collect(request: Request) {
  const headers = {
    "Cache-Control": "private, no-store, max-age=0",
    Pragma: "no-cache",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Type": "text/plain; charset=utf-8",
  };
  try {
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
    if (!token || request.headers.get("x-confirm-pickup") !== "1") throw Error();
    const {
      data: { user },
      error,
    } = await service.auth.getUser(token);
    const ticket = user?.app_metadata.central_operation;
    if (error || !user?.email_confirmed_at || !ticket) throw Error();
    const vault = openVault();
    const { data: row } = await service
      .from("person_access")
      .select("profile_id")
      .eq("operation", ticket)
      .eq("profile_id", user.id)
      .eq("state", "sent")
      .gt("expires_at", new Date().toISOString())
      .single();
    if (!row) throw Error();
    const value = await vault.take(ticket);
    await transition(ticket, user.id, "collected");
    return new Response(value, { headers });
  } catch {
    return new Response("Retirada indisponível.", { status: 403, headers });
  }
}
