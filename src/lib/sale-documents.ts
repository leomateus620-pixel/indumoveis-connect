// Regras puras dos anexos de venda no menu Contratos (espelham o banco; o limite real é imposto lá).
export type SaleDocKind = "contrato" | "nota_fiscal";
export const SALE_DOC_LIMIT = 10;
export const SALE_DOC_MAX_BYTES = 25 * 1024 * 1024;
export const SALE_DOC_LABEL: Record<SaleDocKind, string> = {
  contrato: "Contrato",
  nota_fiscal: "Notas fiscais",
};
export const SALE_DOC_ACCEPT: Record<SaleDocKind, string> = {
  contrato: ".pdf,application/pdf",
  nota_fiscal:
    ".pdf,.jpg,.jpeg,.png,.xml,application/pdf,image/jpeg,image/png,application/xml,text/xml",
};
export const SALE_DOC_FORMATS: Record<SaleDocKind, string> = {
  contrato: "PDF",
  nota_fiscal: "PDF, JPG, PNG ou XML de NF-e",
};
export const MULTI_HINT = `Você pode selecionar mais de um documento (até ${SALE_DOC_LIMIT})`;

const EXT_MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  xml: "application/xml",
};
const ALLOWED: Record<SaleDocKind, string[]> = {
  contrato: ["pdf"],
  nota_fiscal: ["pdf", "jpg", "jpeg", "png", "xml"],
};

export function saleDocExt(name: string) {
  const m = /\.([^.]+)$/.exec(name);
  return m?.[1]?.toLowerCase() ?? "";
}
export function saleDocMime(name: string) {
  return EXT_MIME[saleDocExt(name)] ?? "application/octet-stream";
}

function startsWith(bytes: Uint8Array, sig: number[]) {
  return sig.every((b, i) => bytes[i] === b);
}

/** Confere se um XML parece uma NF-e bem formada, sem DTD/entidades (nunca expande nada). */
export function checkNfeXml(text: string): string | null {
  const t = text.replace(/^\uFEFF/, "").trim();
  if (!t.startsWith("<")) return "O XML não começa com uma marcação válida.";
  if (/<!DOCTYPE|<!ENTITY/i.test(t)) return "XML com declarações de entidade não é aceito.";
  if (!/<(\w+:)?infNFe[\s>]/.test(t)) return "O XML não é de uma NF-e (sem infNFe).";
  // Verificação estrutural: tags abertas e fechadas em ordem.
  const stack: string[] = [];
  const re =
    /<(\/?)([A-Za-z_][\w.:-]*)([^>]*?)(\/?)>|<\?[^>]*\?>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const name = m[2];
    if (!name) continue;
    if (m[1]) {
      if (stack.pop() !== name) return "O XML está malformado.";
    } else if (!m[4]) stack.push(name);
  }
  return stack.length ? "O XML está malformado." : null;
}

function readBytes(b: Blob): Promise<ArrayBuffer> {
  if (typeof b.arrayBuffer === "function") return b.arrayBuffer();
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as ArrayBuffer);
    r.onerror = () => fail(r.error);
    r.readAsArrayBuffer(b);
  });
}

/** Valida tipo, tamanho e o conteúdo real (assinatura do arquivo). */
export async function validateSaleFile(file: File, kind: SaleDocKind): Promise<string | null> {
  const ext = saleDocExt(file.name);
  if (!file.name.trim()) return "Arquivo sem nome.";
  if (!ALLOWED[kind].includes(ext)) return `Formato não aceito. Use ${SALE_DOC_FORMATS[kind]}.`;
  if (file.size <= 0) return "Arquivo vazio.";
  if (file.size > SALE_DOC_MAX_BYTES) return "Arquivo acima de 25 MB.";
  const head = new Uint8Array(await readBytes(file.slice(0, 8)));
  if (ext === "pdf" && !startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d]))
    return "O conteúdo não é um PDF válido.";
  if ((ext === "jpg" || ext === "jpeg") && !startsWith(head, [0xff, 0xd8, 0xff]))
    return "O conteúdo não é um JPG válido.";
  if (ext === "png" && !startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "O conteúdo não é um PNG válido.";
  if (ext === "xml") return checkNfeXml(new TextDecoder().decode(await readBytes(file)));
  return null;
}

/** Separa os arquivos que cabem nas vagas restantes dos excedentes. */
export function planBatch<T>(existing: number, files: T[], limit = SALE_DOC_LIMIT) {
  const free = Math.max(0, limit - existing);
  return { accepted: files.slice(0, free), overflow: files.slice(free), free };
}
export function overflowMessage(free: number, overflow: number) {
  return free === 0
    ? `Limite de ${SALE_DOC_LIMIT} documentos atingido. Nenhum arquivo foi adicionado.`
    : `Só cabem mais ${free} ${free === 1 ? "documento" : "documentos"}; ${overflow} ${overflow === 1 ? "arquivo ficou" : "arquivos ficaram"} de fora.`;
}

export type BatchResult<T> = { ok: T[]; failed: { item: T; error: string }[] };
/** Envia um a um; os que derem certo ficam, os que falharem são listados para nova tentativa. */
export async function runBatch<T>(
  items: T[],
  send: (item: T, index: number) => Promise<unknown>,
): Promise<BatchResult<T>> {
  const out: BatchResult<T> = { ok: [], failed: [] };
  for (const [i, item] of items.entries()) {
    try {
      await send(item, i);
      out.ok.push(item);
    } catch (e) {
      out.failed.push({
        item,
        error:
          e instanceof Error
            ? e.message
            : typeof e === "object" && e && "message" in e
              ? String((e as { message: unknown }).message)
              : String(e),
      });
    }
  }
  return out;
}
