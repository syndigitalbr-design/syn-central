import { after } from "next/server";
import { db } from "@/db";
import {
  conferirAssinatura,
  conferirEndereco,
  registrarAviso,
} from "@/lib/meta-webhook";

/**
 * Webhook da API oficial do WhatsApp (Meta), etapa 2 (03/12/2026). Sem login (liberado no proxy):
 * quem protege é o verify token (GET) e a assinatura do App Secret (POST). Ver src/lib/meta-webhook.ts.
 */
export async function GET(req: Request) {
  const r = await conferirEndereco(await db(), new URL(req.url).searchParams);
  return new Response(r.corpo, {
    status: r.status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function POST(req: Request) {
  const corpoCru = await req.text();
  const banco = await db();
  if (
    !(await conferirAssinatura(
      banco,
      corpoCru,
      req.headers.get("x-hub-signature-256"),
    ))
  ) {
    return new Response("assinatura inválida", { status: 401 });
  }
  // responde na hora (a Meta reenvia se demorar); o registro roda depois
  after(async () => {
    try {
      await registrarAviso(await db(), corpoCru);
    } catch (e) {
      console.error("[webhook meta]", e instanceof Error ? e.message : e);
    }
  });
  return new Response("ok", { status: 200 });
}
