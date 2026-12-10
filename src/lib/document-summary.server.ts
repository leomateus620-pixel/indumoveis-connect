// Leitura do documento para o "Resumo do documento". Baixa o arquivo com o token do usuário
// (respeita can_read_document) e grava o resultado só com o cliente de servidor.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  aiJsonSchema,
  aiOutputSchema,
  crossCheck,
  fieldsFor,
  normalizeFields,
  shouldSkipRead,
  type SummaryKind,
} from "./document-summary";
import { parseNfeXml } from "./nfe-xml";

const MODEL = "openai/gpt-6-astra" as const;

function toBase64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function sha256(bytes: Uint8Array) {
  const h = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function prompt(kind: SummaryKind) {
  const list = fieldsFor(kind)
    .map(([k, label]) => `- ${k}: ${label}`)
    .join("\n");
  return [
    `Você lê ${kind === "contrato" ? "um contrato de locação de espaço em feira" : "uma nota fiscal brasileira"} e extrai campos.`,
    'Regras: nunca invente nem deduza. Se um campo não aparece literalmente, use value=null, source=null, page=null, confidence="baixa".',
    "Para cada valor encontrado, copie em source o trecho exato (até 200 caracteres) e informe a página (1 = primeira).",
    "Valores em reais com R$, datas em dd/mm/aaaa, CNPJ/CPF como aparecem.",
    "Em 'unidades', liste os códigos de módulos/lotes/espaços contratados como aparecem.",
    "Se o arquivo estiver ilegível, em branco ou não for desse tipo, legivel=false e explique em motivo.",
    "Campos:",
    list,
  ].join("\n");
}

type Row = Database["public"]["Tables"]["document_summaries"]["Insert"];

export async function readDocumentSummary(args: {
  supabase: SupabaseClient<Database>;
  userId: string;
  rootId: string;
  force: boolean;
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: docs, error } = await args.supabase
    .from("documents")
    .select("id, root_id, name, mime_type, category, storage_path, status, is_current")
    .eq("root_id", args.rootId)
    .eq("status", "ativo")
    .eq("is_current", true)
    .limit(1);
  if (error) throw new Error("Documento indisponível.");
  const doc = docs?.[0];
  if (!doc) throw new Error("Documento não encontrado ou sem permissão de leitura.");
  if (doc.category !== "contrato" && doc.category !== "nota_fiscal")
    throw new Error("O resumo está disponível para contratos e notas fiscais.");
  const kind: SummaryKind = doc.category;

  const save = async (row: Partial<Row>) => {
    const { error: e } = await supabaseAdmin
      .from("document_summaries")
      .upsert({ root_id: args.rootId, kind, updated_at: new Date().toISOString(), ...row });
    if (e) throw new Error("Não foi possível salvar o resumo.");
  };

  const file = await args.supabase.storage.from("documents").download(doc.storage_path);
  if (file.error || !file.data) {
    await save({
      status: "falhou",
      error: "Não foi possível baixar o arquivo.",
      generated_by: args.userId,
    });
    return { status: "falhou" as const };
  }
  const bytes: Uint8Array<ArrayBuffer> = new Uint8Array(await file.data.arrayBuffer());
  const hash = await sha256(bytes);
  const { data: prev } = await supabaseAdmin
    .from("document_summaries")
    .select("status, source_hash, updated_at")
    .eq("root_id", args.rootId)
    .maybeSingle();
  if (prev && shouldSkipRead(prev as Parameters<typeof shouldSkipRead>[0], hash, args.force))
    return { status: prev.status };
  await save({ status: "lendo", source_hash: hash, error: null, generated_by: args.userId });

  // Referência do cadastro para a conferência (só avisos).
  const { data: link } = await supabaseAdmin
    .from("document_links")
    .select("entity_id")
    .eq("document_id", args.rootId)
    .eq("entity_type", "contract")
    .maybeSingle();
  let ref: {
    companyName?: string | null;
    companyTaxId?: string | null;
    totalCents?: number | null;
  } = {};
  if (link) {
    const { data: c } = await supabaseAdmin
      .from("contracts")
      .select("total_cents, companies(legal_name, trade_name, tax_id)")
      .eq("id", link.entity_id)
      .maybeSingle();
    const co = c?.companies as {
      legal_name: string;
      trade_name: string | null;
      tax_id: string | null;
    } | null;
    ref = {
      totalCents: c?.total_cents ?? null,
      companyName: co?.legal_name ?? null,
      companyTaxId: co?.tax_id ?? null,
    };
  }

  const ext = doc.name.toLowerCase().split(".").pop();
  if (ext === "xml") {
    const parsed = parseNfeXml(new TextDecoder().decode(bytes));
    if (parsed.error) {
      await save({
        status: "ilegivel",
        error: parsed.error,
        model: "xml-nfe",
        fields: {},
        warnings: [],
        generated_at: new Date().toISOString(),
      });
      return { status: "ilegivel" as const };
    }
    const fields = normalizeFields(kind, parsed.fields);
    await save({
      status: "pronto",
      model: "xml-nfe",
      fields,
      warnings: crossCheck(kind, fields, ref),
      generated_at: new Date().toISOString(),
    });
    return { status: "pronto" as const };
  }

  const { streamResponse, GatewayError, RateLimitError, PaymentRequiredError } =
    await import("@lovable.dev/ai-gateway");
  const mime = doc.mime_type ?? "application/pdf";
  const data = `data:${mime};base64,${toBase64(bytes)}`;
  const call = () =>
    streamResponse({
      model: MODEL,
      instructions: prompt(kind),
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "Extraia os campos deste documento em JSON." },
            mime === "application/pdf"
              ? { type: "input_file", filename: doc.name, file_data: data }
              : { type: "input_image", image_url: data, detail: "high" },
          ],
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "resumo_documento",
          schema: aiJsonSchema(kind),
          strict: true,
        },
      },
    });
  try {
    let stream;
    try {
      stream = await call();
    } catch (e) {
      // Uma única nova tentativa após pequena espera quando o gateway limita a taxa.
      if (!(e instanceof RateLimitError)) throw e;
      const wait = Math.min(Math.max((e.retryAfter ?? 5) * 1000, 2000), 15000);
      await new Promise((r) => setTimeout(r, wait));
      stream = await call();
    }
    let out = "";
    for await (const ev of stream) {
      if (ev.type === "response.output_text.delta") out += ev.delta;
    }
    const parsed = aiOutputSchema(kind).safeParse(JSON.parse(out));
    if (!parsed.success) throw new Error("Resposta fora do formato esperado.");
    if (!parsed.data.legivel) {
      await save({
        status: "ilegivel",
        model: MODEL,
        fields: {},
        warnings: [],
        error: parsed.data.motivo ?? "O documento não pôde ser lido.",
        generated_at: new Date().toISOString(),
      });
      return { status: "ilegivel" as const };
    }
    const fields = normalizeFields(kind, parsed.data.fields);
    await save({
      status: "pronto",
      model: MODEL,
      fields,
      warnings: crossCheck(kind, fields, ref),
      error: null,
      generated_at: new Date().toISOString(),
    });
    return { status: "pronto" as const };
  } catch (e) {
    let msg = "Não foi possível gerar o resumo agora. Tente “Gerar de novo”.";
    if (e instanceof RateLimitError)
      msg = "Muitas leituras ao mesmo tempo. Tente de novo em alguns minutos.";
    else if (e instanceof PaymentRequiredError)
      msg = "Os créditos de IA do espaço de trabalho acabaram. Recarregue para gerar resumos.";
    else if (e instanceof GatewayError) console.error("[document-summary] gateway", e.code, e.ids);
    else console.error("[document-summary]", e);
    await save({ status: "falhou", model: MODEL, error: msg });
    return { status: "falhou" as const };
  }
}
