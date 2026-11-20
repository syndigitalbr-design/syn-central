import type { Db } from "@/db";
import type { Evolution } from "./integracoes/evolution";
import { atualizarPerfilWhatsapp, sincronizarWhatsapp } from "./whatsapp";

/**
 * QR Code do WhatsApp, SEM depender do login de sócio (item K da lista A–L: reaproveitável no
 * futuro painel do cliente, app.syngroup.online). Quem chama decide quem pode: o admin chama
 * por `clinicas/[id]/whatsapp/acoes.ts`; o painel do cliente chamará com o login da clínica.
 * A tela fica em `components/whatsapp/qr-whatsapp.tsx`.
 */
export type EstadoQr = {
  status: string;
  qr?: string;
  /** Código de 8 letras para "Conectar com número de telefone" (quando a clínica tem número cadastrado). */
  codigo?: string;
  /** Número que deve ser conectado (para mostrar na tela). */
  numero?: string;
  erro?: string;
};

const mensagem = (e: unknown) => (e instanceof Error ? e.message : "Erro desconhecido.");

/** Pede à Evolution o QR Code de pareamento (GET /instance/connect). Se já conectou, avisa. */
export async function pedirQr(db: Db, evo: Evolution, clinicaId: string): Promise<EstadoQr> {
  try {
    const status = await sincronizarWhatsapp(db, evo, clinicaId);
    if (status === "conectado" || status === "sem_instancia") return { status };
    const { obterClinica } = await import("./clinicas");
    const w = (await obterClinica(db, clinicaId))?.whatsapp;
    if (!w?.instancia) return { status: "sem_instancia" };
    const qr = await evo.qrCode(w.instancia, w.numeroEsperado ?? undefined);
    if (!qr) return { status: "conectado" };
    return { status, qr: qr.base64, ...(qr.codigo ? { codigo: qr.codigo } : {}), ...(w.numeroEsperado ? { numero: w.numeroEsperado } : {}) };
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
