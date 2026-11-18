import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

/** Formato: v1:<iv base64>:<tag base64>:<dados base64> (AES-256-GCM). */
const VERSAO = "v1";

function chavePadrao(): Buffer {
  return Buffer.from(env().APP_SECRET_KEY, "base64");
}

export function cifrar(texto: string, chave: Buffer = chavePadrao()): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [VERSAO, iv, c.getAuthTag(), dados]
    .map((p) => (typeof p === "string" ? p : p.toString("base64")))
    .join(":");
}

export function decifrar(cifra: string, chave: Buffer = chavePadrao()): string {
  const [versao, iv, tag, dados] = cifra.split(":");
  if (versao !== VERSAO || !iv || !tag || !dados) {
    throw new Error("Cifra em formato inválido");
  }
  const d = createDecipheriv("aes-256-gcm", chave, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    d.update(Buffer.from(dados, "base64")),
    d.final(),
  ]).toString("utf8");
}
