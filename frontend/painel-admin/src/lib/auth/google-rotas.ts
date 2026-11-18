import "server-only";
import { env, googleLigado } from "@/lib/env";

export const COOKIE_GOOGLE = "syn_google";

/** Endereço para onde o Google devolve a pessoa (precisa estar cadastrado no Google Cloud). */
export function enderecoRetorno(req: Request): string {
  const base = env().APP_URL || new URL(req.url).origin;
  return `${base.replace(/\/+$/, "")}/api/auth/google/retorno`;
}

export function configGoogle() {
  const e = env();
  return googleLigado(e) ? { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET } : null;
}
