import { digest, readSource, webpSize, type Line, type Images } from "@/lib/people";
function encode(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 16384)
    s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
}
export async function preparePhoto(bytes: Uint8Array, row?: Line): Promise<Images> {
  const [w, h] = webpSize(bytes);
  if (
    bytes.length > 4_000_000 ||
    w !== h ||
    w < 640 ||
    w > 4096 ||
    (row && (w !== (row.ref === "L05" ? 1254 : 1080) || (await digest(bytes)) !== row.foto.sha256))
  )
    throw Error("Confira formato, dimensões e origem do retrato.");
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/webp" }));
  try {
    if (bitmap.width !== w || bitmap.height !== h) throw Error("Falha ao decodificar.");
    const variant = async (size: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, size, size);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (x) =>
            x?.type === "image/webp"
              ? resolve(x)
              : reject(Error("Use um navegador com suporte a WebP.")),
          "image/webp",
          0.91,
        ),
      );
      return encode(new Uint8Array(await blob.arrayBuffer()));
    };
    return { original: encode(bytes), thumb: await variant(160), detail: await variant(640) };
  } finally {
    bitmap.close();
  }
}
export async function unpack(file: File) {
  if (file.size > 45_000_000) throw Error("Confira o tamanho do kit.");
  const { unzipSync } = await import("fflate");
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (f.name !== "conferencia.json" && !/^retratos\/[^/]+\.webp$/.test(f.name)) return false;
      if (f.originalSize > 4_000_000 || (total += f.originalSize) > 45_000_000)
        throw Error("Kit muito grande.");
      return true;
    },
  });
  const source = new TextDecoder().decode(files["conferencia.json"]);
  const rows = await readSource(source),
    pictures = new Map<string, Images>();
  for (const row of rows) {
    const file = row.foto.arquivo;
    if (!file || ["L20", "L27"].includes(row.ref)) continue;
    const name = Object.keys(files).find((k) => k.normalize("NFC") === file.normalize("NFC"));
    if (name)
      try {
        pictures.set(row.ref, await preparePhoto(files[name], row));
      } catch {
        /* A failed portrait never blocks another action. */
      }
  }
  return { source, rows, pictures };
}
