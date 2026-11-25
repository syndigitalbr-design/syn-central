import type { NextRequest } from "next/server";

/**
 * Endereço do painel que o navegador está usando (ex.: https://admin.syngroup.online). O retorno
 * do Google tem que ser EXATAMENTE o cadastrado no Google Cloud: <este endereço>/api/google/retorno.
 */
export function basePublica(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host") || req.nextUrl.host;
  const protocolo = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || req.nextUrl.protocol.replace(":", "");
  return `${protocolo}://${host}`;
}

export const COOKIE_ESTADO = "syn_google_estado";
