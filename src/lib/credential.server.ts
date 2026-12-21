// This module is only imported by server handlers. Never log command arguments or bodies.
const encoder = new TextEncoder();
const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const encoded = (data: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(data)));
const alphabet = [
  "ABCDEFGHJKLMNPQRSTUVWXYZ",
  "abcdefghijkmnopqrstuvwxyz",
  "23456789",
  "!@#$%&*+-_?",
];
export function generateCredential(min = 20) {
  if (!Number.isInteger(min) || min < 20 || min > 72) throw Error("Revise a política de senha.");
  const chars = alphabet.join("");
  for (;;) {
    let value = "";
    while (value.length < min) {
      const [n] = crypto.getRandomValues(new Uint8Array(1));
      if (n < 256 - (256 % chars.length)) value += chars[n % chars.length];
    }
    if (alphabet.every((group) => [...value].some((c) => group.includes(c)))) return value;
  }
}
export function deliveryConfigured() {
  try {
    const env = process.env;
    return (
      !!env.PEOPLE_REDIS_TOKEN &&
      !!env.PEOPLE_VAULT_KEY &&
      bytes(env.PEOPLE_VAULT_KEY).length === 32 &&
      /^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/.test(env.PEOPLE_REDIS_URL ?? "") &&
      !!env.SUPABASE_SERVICE_ROLE_KEY
    );
  } catch {
    return false;
  }
}
export function openVault() {
  if (!deliveryConfigured()) throw Error("Cofre privado indisponível. Nenhuma conta será criada.");
  const key = crypto.subtle.importKey(
    "raw",
    bytes(process.env.PEOPLE_VAULT_KEY!),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  async function send(...params: (string | number)[]) {
    const response = await fetch(process.env.PEOPLE_REDIS_URL!, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + process.env.PEOPLE_REDIS_TOKEN,
      },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw Error("Cofre indisponível.");
    const result = (await response.json()) as { result: string | number | null; error?: string };
    if (result.error) throw Error("Operação indisponível.");
    return result.result;
  }
  const object = (id: string) => "central:" + id;
  return {
    async check() {
      if ((await send("PING")) !== "PONG") throw Error("Cofre indisponível.");
    },
    async save(id: string, value: string) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(id) },
        await key,
        encoder.encode(value),
      );
      if (
        (await send("SET", object(id), encoded(iv) + "." + encoded(data), "NX", "EX", 900)) !== "OK"
      )
        throw Error("Entrega já solicitada.");
    },
    async take(id: string) {
      const rate = object(id) + ":tries";
      const count = Number(await send("INCR", rate));
      if (count === 1) await send("EXPIRE", rate, 900);
      if (!count || count > 4) throw Error("Limite de tentativas.");
      const value = await send("GETDEL", object(id));
      if (typeof value !== "string") throw Error("Retirada indisponível.");
      const [iv, data] = value.split(".");
      return new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: bytes(iv), additionalData: encoder.encode(id) },
          await key,
          bytes(data),
        ),
      );
    },
    async revoke(id: string) {
      await send("DEL", object(id));
    },
  };
}
