import type { Db } from "@/db";
import { criarPassarPeloN8n, type DepsAvisos } from "./avisos-grupo";
import { lerChave } from "./integracoes/chaves";
import { evolution } from "./integracoes/evolution";

/** Evolution e n8n de verdade para os avisos. O webhook usa o endereço de webhooks cadastrado (ou o do n8n). */
export async function depsAvisos(db: Db): Promise<DepsAvisos> {
  const [hook, n8n] = await Promise.all([lerChave(db, "N8N_WEBHOOK_WHATSAPP"), lerChave(db, "N8N_URL")]);
  const base = hook || n8n;
  return {
    enviar: async (instancia, para, texto, marcados) => (await evolution()).enviarTexto(instancia, para, texto, 0, marcados),
    pessoas: async (instancia, grupo) => (await evolution()).pessoasDoGrupo(instancia, grupo),
    n8n: base ? criarPassarPeloN8n(base) : null,
    agora: () => new Date(),
  };
}
