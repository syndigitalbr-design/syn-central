import type { Db } from "@/db";
import { avisarTelaMudou } from "./ao-vivo";
import type { Evolution } from "./integracoes/evolution";
import { atualizarPerfilWhatsapp, sincronizarWhatsapp } from "./whatsapp";

/**
 * Pareamento do WhatsApp (QR Code ou código de 8 letras), SEM depender do login de sócio
 * (reaproveitável no futuro painel do cliente). Quem chama decide quem pode.
 *
 * UM pareamento por cliente, guardado no servidor (revisão de 23/11/2026):
 *  - quem clica gera; todo mundo que está na tela vê o MESMO QR/código (a tela pergunta o estado
 *    a cada 2 s) e quem gerou; ninguém gera por cima do outro;
 *  - só o servidor renova a imagem do QR (a cada 20 s) e confere se o celular já escaneou;
 *  - o QR é pedido SEM o número: com o número a Evolution entra no modo "código" e o QR não
 *    escaneia (era o bug). O número só vai quando alguém pede o código.
 * Tela: `components/whatsapp/qr-whatsapp.tsx`.
 */
export type Modo = "qr" | "codigo";

export type EstadoPareamento = {
  /** "conectado" | "desconectado" | "conectando" | "sem_instancia" | "erro" */
  status: string;
  /** Há um pareamento aberto agora (para todos verem). */
  ativo: boolean;
  modo?: Modo;
  qr?: string;
  codigo?: string;
  /** Número que deve ser conectado (para mostrar ao lado do código). */
  numero?: string;
  /** Quem gerou e até quando vale (ms). */
  quem?: string;
  expiraEm?: number;
  /** Quanto falta para expirar (ms), calculado no servidor (não depende do relógio de cada PC). */
  restanteMs?: number;
  /** O cliente tem número da empresa cadastrado (dá para usar o código). */
  temNumero: boolean;
  /** Acabou de expirar (ninguém escaneou a tempo). */
  expirou?: boolean;
  erro?: string;
};

/** Compatível com quem já usava o nome antigo. */
export type EstadoQr = EstadoPareamento;

const VALIDADE_MS: Record<Modo, number> = { qr: 60_000, codigo: 120_000 };
/** O WhatsApp troca o QR a cada ~20 s: o servidor renova nesse ritmo. */
const RENOVAR_QR_MS = 20_000;
/** Pergunta à Evolution se já conectou no máximo a cada 3 s, não importa quantas telas estão abertas. */
const CONFERIR_MS = 3_000;

type Sessao = {
  modo: Modo;
  qr?: string;
  codigo?: string;
  numero?: string;
  quem: string;
  expiraEm: number;
  ultimaImagem: number;
  ultimaConferencia: number;
  status: string;
  /** Uma ida à Evolution por vez para este cliente. */
  trabalhando?: Promise<unknown>;
};

const global_ = globalThis as unknown as { __synPareamento?: Map<string, Sessao>; __synExpirados?: Map<string, number> };
const sessoes = (global_.__synPareamento ??= new Map());
/** Guarda por um instante que expirou, para todas as telas mostrarem o aviso. */
const expirados = (global_.__synExpirados ??= new Map());

const mensagem = (e: unknown) => (e instanceof Error ? e.message : "Erro desconhecido.");

async function lerWhatsapp(db: Db, clinicaId: string) {
  const { obterClinica } = await import("./clinicas");
  const c = await obterClinica(db, clinicaId);
  if (!c) throw new Error("Cliente não encontrado.");
  return c.whatsapp;
}

function publico(s: Sessao | undefined, status: string, temNumero: boolean, clinicaId: string): EstadoPareamento {
  if (!s) {
    const exp = expirados.get(clinicaId);
    return { status, ativo: false, temNumero, ...(exp && Date.now() - exp < 15_000 ? { expirou: true } : {}) };
  }
  return {
    status, ativo: true, modo: s.modo, qr: s.qr, codigo: s.codigo, numero: s.numero, quem: s.quem,
    expiraEm: s.expiraEm, restanteMs: Math.max(0, s.expiraEm - Date.now()), temNumero,
  };
}

/** Uma coisa por vez por cliente (duas telas pedindo juntas não geram duas vezes). */
async function emFila<T>(s: Sessao, trabalho: () => Promise<T>): Promise<T> {
  while (s.trabalhando) await s.trabalhando.catch(() => undefined);
  const p = trabalho();
  s.trabalhando = p;
  try {
    return await p;
  } finally {
    s.trabalhando = undefined;
  }
}

const travasInicio = new Map<string, Promise<EstadoPareamento>>();

/**
 * Começa (ou devolve o que já está aberto) o pareamento. Se já tem um aberto no MESMO modo, só
 * devolve: ninguém gera por cima do outro. Trocar de modo (QR ↔ código) recomeça para todos.
 */
export async function iniciarPareamento(db: Db, evo: Evolution, clinicaId: string, modo: Modo, quem: string): Promise<EstadoPareamento> {
  const emAndamento = travasInicio.get(clinicaId);
  if (emAndamento) return emAndamento;
  const trabalho = (async (): Promise<EstadoPareamento> => {
    try {
      const w = await lerWhatsapp(db, clinicaId);
      const temNumero = !!w.numeroEsperado;
      const atual = sessoes.get(clinicaId);
      if (atual && atual.modo === modo && atual.expiraEm > Date.now()) return publico(atual, atual.status, temNumero, clinicaId);
      if (!w.instancia) return { status: "sem_instancia", ativo: false, temNumero };
      if (modo === "codigo" && !w.numeroEsperado) {
        return { status: "erro", ativo: false, temNumero, erro: "Para conectar por código, cadastre antes o número da empresa (abaixo)." };
      }
      // o painel desconectou: a Evolution pode estar travada em "conectado" (sessão morta). Reinicia;
      // a marca só sai depois que vier um QR novo (14/12/2026: antes saía aqui e o "conectado" velho
      // da Evolution virava um falso conectado, sem foto, nome nem mensagens)
      const travadaTalvez = !!w.desconectadoEm;
      if (travadaTalvez) await evo.reiniciar(w.instancia).catch(() => false);
      // enquanto a marca existe, sincronizar ignora o "conectado" da Evolution
      const status = await sincronizarWhatsapp(db, evo, clinicaId);
      if (status === "conectado") return { status, ativo: false, temNumero };
      // começa sempre limpo: fecha a tentativa anterior (um código pedido antes deixa a conexão no
      // modo "código" e aí o QR não escaneia). Só chega aqui quando NÃO está conectado.
      await evo.desconectar(w.instancia).catch(() => undefined);
      const r = await evo.qrCode(w.instancia, modo === "codigo" ? w.numeroEsperado! : undefined);
      if (!r) {
        // sem QR depois de desconectado pelo painel = Evolution travada, não "conectado"
        if (travadaTalvez)
          return { status: "erro", ativo: false, temNumero, erro: "A Evolution não gerou o QR Code (a conexão antiga travou). Clique em Reconectar ou tente de novo em instantes." };
        return { status: "conectado", ativo: false, temNumero };
      }
      if (travadaTalvez) {
        // QR novo = a sessão velha caiu de verdade: a partir de agora o "conectado" da Evolution vale
        const { clinicaWhatsapp } = await import("@/db/schema");
        const { eq } = await import("drizzle-orm");
        await db.update(clinicaWhatsapp).set({ desconectadoEm: null }).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
      }
      if (modo === "codigo" && !r.codigo) throw new Error("A Evolution não devolveu o código. Tente de novo ou use o QR Code.");
      const agora = Date.now();
      const s: Sessao = {
        modo,
        qr: modo === "qr" ? r.base64 : undefined,
        codigo: modo === "codigo" ? (r.codigo ?? undefined) : undefined,
        numero: w.numeroEsperado ?? undefined,
        quem,
        expiraEm: agora + VALIDADE_MS[modo],
        ultimaImagem: agora,
        ultimaConferencia: agora,
        status,
      };
      sessoes.set(clinicaId, s);
      expirados.delete(clinicaId);
      avisarTelaMudou();
      return publico(s, status, temNumero, clinicaId);
    } catch (e) {
      return { status: "erro", ativo: false, temNumero: false, erro: mensagem(e) };
    }
  })();
  travasInicio.set(clinicaId, trabalho);
  try {
    return await trabalho;
  } finally {
    travasInicio.delete(clinicaId);
  }
}

/**
 * O que está acontecendo agora (todas as telas perguntam a cada 2 s). Com pareamento aberto, o
 * servidor confere se conectou (no máximo a cada 3 s) e renova o QR (a cada 20 s), uma vez só
 * para todo mundo.
 */
export async function estadoPareamento(db: Db, evo: Evolution | null, clinicaId: string): Promise<EstadoPareamento> {
  const w = await lerWhatsapp(db, clinicaId);
  const temNumero = !!w.numeroEsperado;
  const s = sessoes.get(clinicaId);
  if (!s) return publico(undefined, w.status, temNumero, clinicaId);
  if (!evo) return publico(s, s.status, temNumero, clinicaId);
  const agora = Date.now();
  if (s.expiraEm <= agora) {
    sessoes.delete(clinicaId);
    expirados.set(clinicaId, agora);
    avisarTelaMudou();
    return publico(undefined, w.status, temNumero, clinicaId);
  }
  try {
    await emFila(s, async () => {
      if (Date.now() - s.ultimaConferencia >= CONFERIR_MS) {
        s.ultimaConferencia = Date.now();
        s.status = await sincronizarWhatsapp(db, evo, clinicaId);
        if (s.status === "conectado") {
          sessoes.delete(clinicaId);
          // QR/código lido: WhatsApp novo. O painel do cliente passa a mostrar só daqui para a frente
          await (await import("@/lib/cliente/conexao")).marcarNovaConexao(db, clinicaId).catch(() => undefined);
          await atualizarPerfilWhatsapp(db, evo, clinicaId).catch(() => undefined);
          avisarTelaMudou();
          return;
        }
      }
      if (s.modo === "qr" && w.instancia && Date.now() - s.ultimaImagem >= RENOVAR_QR_MS && s.expiraEm - Date.now() > 5_000) {
        s.ultimaImagem = Date.now();
        const r = await evo.qrCode(w.instancia);
        if (r) s.qr = r.base64;
      }
    });
  } catch {
    // Evolution fora do ar por um instante: a tela continua mostrando o que tem
  }
  const atual = sessoes.get(clinicaId);
  return publico(atual, atual ? atual.status : "conectado", temNumero, clinicaId);
}

/** Fecha o pareamento para todos (Cancelar, ou ao desconectar o WhatsApp). */
export function encerrarPareamento(clinicaId: string) {
  if (sessoes.delete(clinicaId)) avisarTelaMudou();
}

/** Só para os testes: zera tudo. */
export function _limparPareamentos() {
  sessoes.clear();
  expirados.clear();
  travasInicio.clear();
}
