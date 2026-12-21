import { z } from "zod";

export type PersonId = string & { readonly __person: unique symbol };
export type ProfileId = string & { readonly __profile: unique symbol };
export type Context =
  | "admin"
  | "agenda"
  | "documentos"
  | "comercial"
  | "contratos"
  | "empresas"
  | "financeiro"
  | "vistorias";
export type Identity = {
  id: ProfileId;
  personId: PersonId | null;
  full_name: string | null;
  portrait: string | null;
  avatar_url: string | null;
  email?: string;
  eligible: boolean;
  confirmed?: boolean;
  suspended?: boolean;
  memberships?: string[];
  contact?: string;
  pickup?: boolean;
};
export type Area = { id: string; name: string };
export type Member = {
  id: PersonId;
  name: string;
  email: string | null;
  revision: number;
  profile: ProfileId | null;
  portrait: string | null;
  ref: string | null;
  review: boolean;
  invitation: string | null;
  delivery: string | null;
  links: { id: string; title: string; kind: string; area: string | null; since: string }[];
};
export type Roster = { people: Member[]; areas: Area[] };
export type Line = {
  ref: string;
  nome: string | null;
  email: string | null;
  cargo_ou_comissao: string | null;
  tipo: string;
  comparacao_catalogo: string | null;
  rotulo_catalogo_para_conferir: string | null;
  foto: { arquivo: string | null; sha256?: string; largura?: number };
  observacoes: string[];
};
export type Review = {
  ref: string;
  version: string;
  person: PersonId | null;
  revision: number | null;
  account: ProfileId | null;
  linked: boolean;
  known: boolean;
  block: string | null;
  areas: (Area & { active: boolean })[];
  similar?: boolean;
  external: boolean;
  roles: string[];
  photo: string | null;
  assigned: boolean;
};
export const evidence = z.string().trim().min(6).max(320);
const id = z.string().uuid();
const base = z.object({ ed: id, destination: z.string().max(180) });
const binary = z.string().min(30).max(6_000_000);
export const imageInput = z.object({ original: binary, thumb: binary, detail: binary });
export const command = z.discriminatedUnion("action", [
  base.extend({ action: z.literal("preview"), source: z.string().max(80000) }),
  base.extend({
    action: z.literal("apply"),
    source: z.string().max(80000),
    ref: z.string().regex(/^L\d\d$/),
    version: z.string().length(64),
    unit: id.or(z.enum(["new", "entity"])).nullable(),
    evidence,
    photo: imageInput.optional(),
  }),
  base.extend({
    action: z.literal("change"),
    subject: id.nullable(),
    expected: z.number().int(),
    kind: z.enum(["edit", "new", "add", "end", "portrait"]),
    info: z.object({
      name: z.string().trim().max(180).optional(),
      email: z.string().email().max(254).nullable().optional(),
      area: id.nullable().optional(),
      kind: z.enum(["entity", "commission", "office"]).optional(),
      title: z.string().trim().min(1).max(180).optional(),
      link: id.optional(),
      evidence,
    }),
    photo: imageInput.optional(),
  }),
  base.extend({
    action: z.literal("grant"),
    subject: id,
    expected: z.number().int(),
    scope: z.enum(["consulta", "comercial", "operacao", "financeiro"]),
    approved: z.record(z.string(), z.tuple([z.boolean(), z.boolean()])),
    evidence,
  }),
  base.extend({ action: z.literal("revoke"), subject: id }),
]);
export type Command = z.infer<typeof command>;
export type Result = { rows?: Review[]; id?: string | null; notice?: string };
export const target = () => new URL(import.meta.env.VITE_SUPABASE_URL).host;
export async function digest(bytes: Uint8Array) {
  const data = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(data), (x) => x.toString(16).padStart(2, "0")).join("");
}
// One digest for the entire reviewed, private source. No row data or portrait in Git.
export async function readSource(source: string): Promise<Line[]> {
  if (
    (await digest(new TextEncoder().encode(source))) !==
    "0a84f3964c11eb5db7758d2f92068f6cf6f16d08a591972d4066784f4b3b21ce"
  )
    throw Error("O manifesto diverge da relação conferida. Use o kit original.");
  const { linhas: rows } = JSON.parse(source) as { linhas: Line[] };
  if (
    rows.length !== 33 ||
    rows.filter((x) => x.nome).length !== 31 ||
    new Set(rows.filter((x) => x.email).map((x) => x.email!.toLowerCase())).size !== 28 ||
    rows.filter((x) => x.foto.arquivo).length !== 18
  )
    throw Error("Fonte incompleta.");
  return rows;
}
export function suggestedUnit(row: Line, check: Review) {
  if (check.assigned || check.block) return null;
  if (row.tipo === "cargo_externo") return "entity";
  if (row.comparacao_catalogo === "revisar" || row.ref === "L31") return null;
  const exact = check.areas.filter((x) => x.active);
  if (exact.length === 1 && check.areas.length === 1) return exact[0].id;
  return null;
}
export const status: Record<string, string> = {
  creating: "Aguardando entrega",
  linked: "Aguardando entrega",
  sent: "Entregue",
  collected: "Retirada confirmada",
  expired: "Expirada",
  review: "Revisar falha",
  revoked: "Retirada revogada",
};
export type Images = z.infer<typeof imageInput>;
export function webpSize(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (i: number) => String.fromCharCode(...bytes.slice(i, i + 4));
  if (
    bytes.length < 30 ||
    tag(0) !== "RIFF" ||
    tag(8) !== "WEBP" ||
    v.getUint32(4, true) + 8 !== bytes.length
  )
    throw Error("Arquivo WebP inválido.");
  if (tag(12) === "VP8 " && bytes[23] === 157 && bytes[24] === 1 && bytes[25] === 42)
    return [v.getUint16(26, true) & 16383, v.getUint16(28, true) & 16383];
  if (tag(12) === "VP8L" && bytes[20] === 47) {
    const b = v.getUint32(21, true);
    return [(b & 16383) + 1, ((b >>> 14) & 16383) + 1];
  }
  if (tag(12) === "VP8X" && !(bytes[20] & 2))
    return [(v.getUint32(24, true) & 0xffffff) + 1, v.getUint16(27, true) + bytes[29] * 65536 + 1];
  throw Error("Use uma imagem WebP estática.");
}
