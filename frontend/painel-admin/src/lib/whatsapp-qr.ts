import type { Db } from "@/db";
import type { Evolution } from "./integracoes/evolution";
import { atualizarPerfilWhatsapp, sincronizarWhatsapp } from "./whatsapp";

/**
 * QR Code do WhatsApp, SEM depender do login de sócio (item K da lista A–L: reaproveitável no
 * futuro painel do cliente, app.syngroup.online). Quem chama decide quem pode: o admin chama
 * por `clinicas/[id]/whatsapp/acoes.ts`; o painel do cliente chamará com o login da clínica.
 * A tela fica em `components/whatsapp/qr-whatsapp.tsx`.
 */
export type EstadoQr = { status: string; qr?: string; erro?: string };

const mensagem = (e: unknown) => (e instanceof Error ? e.message : "Erro desconhecido.");

/** Pede à Evolution o QR Code de pareamento (GET /instance/connect). Se já conectou, avisa. */
export async function pedirQr(db: Db, evo: Evolution, clinicaId: string): Promise<EstadoQr> {
  try {
    const status = await sincronizarWhatsapp(db, evo, clinicaId);
    if (status === "conectado" || status === "sem_instancia") return { status };
    const { obterClinica } = await import("./clinicas");
    const instancia = (await obterClinica(db, clinicaId))?.whatsapp.instancia;
    if (!instancia) return { status: "sem_instancia" };
    const qr = await evo.qrCode(instancia);
    if (!qr) return { status: "conectado" };
    return { status, qr: qr.base64 };
  } catch (e) {
    return { status: "erro", erro: mensagem(e) };
  }
}

/** Só confere se o celular já escaneou (não gera QR novo); conectou → puxa foto e número. */
export async function conferirConexao(db: Db, evo: Evolution, clinicaId: string): Promise<EstadoQr> {
  try {
    const status = await sincronizarWhatsapp(db, evo, clinicaId);
    if (status === "conectado") await atualizarPerfilWhatsapp(db, evo, clinicaId).catch(() => undefined);
    return { status };
  } catch (e) {
    return { status: "erro", erro: mensagem(e) };
  }
}
