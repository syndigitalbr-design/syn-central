import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import type { Evolution, StatusEvolution } from "./integracoes/evolution";
import { cifrar } from "./seguranca/cripto";

type StatusBanco =
  "sem_instancia" | "desconectado" | "conectando" | "conectado";

const paraBanco = (s: StatusEvolution): StatusBanco =>
  s === "inexistente" ? "sem_instancia" : s;

async function lerWhatsapp(db: Db, clinicaId: string) {
  const [l] = await db
    .select({
      slug: clinicas.slug,
      instancia: clinicaWhatsapp.instancia,
      status: clinicaWhatsapp.status,
      desconectadoEm: clinicaWhatsapp.desconectadoEm,
    })
    .from(clinicas)
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  if (!l) throw new Error("Cliente não encontrado");
  return l;
}

async function gravar(
  db: Db,
  clinicaId: string,
  instancia: string | null,
  status: StatusBanco,
) {
  const [antes] = await db
    .select({
      instancia: clinicaWhatsapp.instancia,
      status: clinicaWhatsapp.status,
    })
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  await db
    .update(clinicaWhatsapp)
    .set({ instancia, status, atualizadoEm: new Date() })
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  // só avisa se mudou de verdade: a tela confere o status ao abrir e não pode entrar em ciclo
  if (antes?.status !== status || antes?.instancia !== instancia)
    avisarTelaMudou();
}

/** Roda a ação e registra na auditoria, com sucesso ou falha. */
async function auditado<T>(
  db: Db,
  adminId: string | null,
  acao: string,
  clinicaId: string,
  depois: unknown,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const r = await fn();
    await registrarAuditoria(db, {
      adminId,
      acao,
      alvo: clinicaId,
      depois,
      sucesso: true,
    });
    return r;
  } catch (e) {
    await registrarAuditoria(db, {
      adminId,
      acao,
      alvo: clinicaId,
      depois: { erro: e instanceof Error ? e.message : String(e) },
      sucesso: false,
    });
    throw e;
  }
}

/** Cria a instância syn-<slug> na Evolution (o QR Code vem depois). */
export async function conectarWhatsapp(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  clinicaId: string,
) {
  const w = await lerWhatsapp(db, clinicaId);
  const instancia = w.instancia ?? `syn-${w.slug}`;
  await auditado(
    db,
    adminId,
    "whatsapp.conectar",
    clinicaId,
    { instancia },
    async () => {
      if (!w.instancia) {
        const chave = await evo.criarInstancia(instancia);
        if (chave)
          await db
            .update(clinicaWhatsapp)
            .set({ instanciaChaveCifrada: cifrar(chave) })
            .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
      }
      // 14/12/2026 (bug: "conecta depois de desconectar e dá falso conectado"): a marca de
      // "desconectado" NÃO sai aqui. Ela só sai quando a Evolution entrega um QR novo (iniciarPareamento),
      // a prova de que a sessão velha caiu; antes disso, o "conectado" da Evolution é velho (travada).
      await gravar(db, clinicaId, instancia, "conectando");
    },
  );
  return instancia;
}

/** Liga a clínica a uma instância que já existe na Evolution (ex.: syn-teste). */
export async function vincularInstancia(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  clinicaId: string,
  nome: string,
) {
  const instancia = nome.trim();
  await auditado(
    db,
    adminId,
    "whatsapp.vincular",
    clinicaId,
    { instancia },
    async () => {
      if (!/^[\w.-]{1,60}$/.test(instancia))
        throw new Error("Nome de instância inválido.");
      const s = await evo.status(instancia);
      if (s === "inexistente")
        throw new Error(`A instância "${instancia}" não existe na Evolution.`);
      await db
        .update(clinicaWhatsapp)
        .set({ desconectadoEm: null })
        .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
      await gravar(db, clinicaId, instancia, paraBanco(s));
    },
  );
}

/** Pergunta à Evolution o status real e atualiza o banco (que o n8n e a lista usam). */
export async function sincronizarWhatsapp(
  db: Db,
  evo: Evolution,
  clinicaId: string,
): Promise<StatusBanco> {
  const w = await lerWhatsapp(db, clinicaId);
  // cliente na API oficial (03/12/2026): quem diz se está conectado é a Meta, não a Evolution
  const [{ conexao }] = await db
    .select({ conexao: clinicaWhatsapp.conexao })
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  if (conexao === "meta") return w.status as StatusBanco;
  if (!w.instancia) return "sem_instancia";
  let s = paraBanco(await evo.status(w.instancia));
  // o painel desconectou: "conectado" da Evolution aqui é informação velha (ela trava em "open")
  if (w.desconectadoEm && s === "conectado") s = "desconectado";
  if (s === "sem_instancia") await gravar(db, clinicaId, null, s);
  else if (s !== w.status) await gravar(db, clinicaId, w.instancia, s);
  return s;
}

export type FimDesconectar =
  "desconectado" | "conexao_apagada" | "so_no_painel" | "sem_conexao";

/**
 * Desconecta (revisado em 23/11/2026, 3ª vez). O PAINEL SEMPRE FICA DESCONECTADO no fim, mesmo
 * se a Evolution der erro: nunca volta a mostrar "conectado" por causa dela.
 *  1. fecha o QR/código aberto (para todos);
 *  2. logout na Evolution. 4xx "não está conectada" (sessão caída por dentro, celular ainda
 *     vinculado) → reabre a sessão salva e faz o logout de novo;
 *  3. confere por alguns segundos se ela saiu de "conectado" (erro 500 ao desconectar logo depois
 *     de conectar é comum, e o aparelho sai do celular mesmo assim);
 *  4. continua "conectado"? REINICIA a sessão dela (ela percebe que o aparelho saiu) e confere;
 *  5. ainda travada e a conexão é a syn-<nome> do cliente → APAGA a conexão dela;
 *  6. se nada disso deu: o painel fica desconectado assim mesmo (marca `desconectado_em`, e a
 *     sincronização passa a ignorar o "conectado" velho da Evolution) e avisa para conferir o
 *     celular. Conexões vinculadas à mão (ex.: syn-teste) nunca são apagadas.
 * Foto, nome e número somem da tela em todos os casos. Tudo vai para a Auditoria.
 */
export async function desconectarWhatsapp(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  clinicaId: string,
  opcoes: { esperar?: (ms: number) => Promise<void>; tentativas?: number } = {},
): Promise<FimDesconectar> {
  const esperar =
    opcoes.esperar ??
    ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  const tentativas = opcoes.tentativas ?? 8;
  const w = await lerWhatsapp(db, clinicaId);
  const { encerrarPareamento } = await import("./whatsapp-qr");
  encerrarPareamento(clinicaId);
  if (!w.instancia) return "sem_conexao";
  const inst = w.instancia;
  const propria = inst === `syn-${w.slug}`;
  const passos: string[] = [];
  const anotar = (r: { status: number; motivo: string }) =>
    passos.push(`logout ${r.status}${r.motivo ? ` (${r.motivo})` : ""}`);

  const limparTela = async (instancia: string | null, status: StatusBanco) => {
    await db
      .update(clinicaWhatsapp)
      .set({
        foto: null,
        fotoAtualizadaEm: null,
        numero: null,
        nomePerfil: null,
        desconectadoEm: new Date(),
      })
      .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
    await gravar(db, clinicaId, instancia, status);
    avisarTelaMudou();
  };
  /** Espera a Evolution sair de "conectado" (true) ou desiste (false). */
  const saiu = async () => {
    for (let i = 0; i < tentativas; i++) {
      if ((await evo.status(inst).catch(() => "conectado")) !== "conectado")
        return true;
      await esperar(1_000);
    }
    return false;
  };

  let fim: FimDesconectar = "desconectado";
  await auditado(
    db,
    adminId,
    "whatsapp.desconectar",
    clinicaId,
    { instancia: inst, passos },
    async () => {
      const r = await evo.logout(inst);
      anotar(r);

      if (!r.ok && r.status >= 400 && r.status < 500) {
        // a sessão caiu por dentro: reabre com a sessão salva e tenta o logout de novo
        await evo.reabrir(inst);
        let aberta = false;
        for (let i = 0; i < Math.max(tentativas, 10) && !aberta; i++) {
          await esperar(1_000);
          aberta =
            (await evo.status(inst).catch(() => "desconectado")) ===
            "conectado";
        }
        passos.push(aberta ? "sessão reaberta" : "sessão não reabriu");
        if (!aberta) {
          // nem reabriu: a Evolution já não fala com este celular
          fim = "so_no_painel";
          await limparTela(inst, "desconectado");
          return;
        }
        anotar(await evo.logout(inst));
      }

      if (await saiu()) {
        passos.push("evolution: desconectado");
        await limparTela(inst, "desconectado");
        return;
      }
      passos.push("evolution continua dizendo conectado: reiniciando a sessão");
      passos.push(
        (await evo.reiniciar(inst)) ? "reiniciada" : "reiniciar falhou",
      );
      await evo.desconectar(inst); // se reabriu com o celular ainda vinculado, tenta tirar de novo
      if (await saiu()) {
        passos.push("evolution: desconectado depois de reiniciar");
        await limparTela(inst, "desconectado");
        return;
      }

      if (propria) {
        const apagou = await evo.apagar(inst).then(
          () => true,
          (e) => (
            passos.push(`apagar falhou: ${e instanceof Error ? e.message : e}`),
            false
          ),
        );
        if (apagou) {
          passos.push("conexão apagada na Evolution");
          fim = "conexao_apagada";
          await db
            .update(clinicaWhatsapp)
            .set({ instanciaChaveCifrada: null })
            .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
          await limparTela(null, "sem_instancia");
          return;
        }
      }
      // a Evolution travou de vez: o painel fica desconectado assim mesmo e ignora o "conectado" dela
      fim = "so_no_painel";
      passos.push("desconectado só no painel");
      await limparTela(inst, "desconectado");
    },
  );
  return fim;
}

const FOTO_MAX_BYTES = 400_000;
/** Depois de quanto tempo a foto é buscada de novo. */
export const FOTO_VALIDADE_MS = 6 * 3600_000;

/** Baixa a imagem e devolve como data URL (ou null se não for imagem ou for grande demais). */
export async function baixarImagem(
  url: string,
  buscar: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const r = await buscar(url, {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const tipo = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(jpeg|png|webp)/.test(tipo)) return null;
    const dados = Buffer.from(await r.arrayBuffer());
    if (dados.length === 0 || dados.length > FOTO_MAX_BYTES) return null;
    return `data:${tipo.split(";")[0]};base64,${dados.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Atualiza foto, nome e número do WhatsApp da clínica a partir da Evolution.
 * Sem foto no WhatsApp → fica sem foto (a tela mostra a sigla). Com `seVencida`, só busca
 * se a última atualização passou de 6 h.
 */
export async function atualizarPerfilWhatsapp(
  db: Db,
  evo: Evolution,
  clinicaId: string,
  opcoes: {
    seVencida?: boolean;
    agora?: Date;
    baixar?: (url: string) => Promise<string | null>;
  } = {},
): Promise<"atualizado" | "em_dia" | "sem_conexao"> {
  const agora = opcoes.agora ?? new Date();
  const [w] = await db
    .select()
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  if (!w?.instancia || w.status !== "conectado") return "sem_conexao";
  if (
    opcoes.seVencida &&
    w.fotoAtualizadaEm &&
    agora.getTime() - w.fotoAtualizadaEm.getTime() < FOTO_VALIDADE_MS
  ) {
    return "em_dia";
  }
  const perfil = await evo.perfil(w.instancia);
  if (!perfil) return "sem_conexao";
  const foto = perfil.fotoUrl
    ? await (opcoes.baixar ?? baixarImagem)(perfil.fotoUrl)
    : null;
  const mudou =
    foto !== w.foto ||
    perfil.numero !== w.numero ||
    perfil.nome !== w.nomePerfil;
  await db
    .update(clinicaWhatsapp)
    .set({
      foto,
      fotoAtualizadaEm: agora,
      numero: perfil.numero,
      nomePerfil: perfil.nome,
      // trocou de número (04/12/2026): o painel do cliente começa do zero (o antigo fica guardado)
      ...(w.numero && perfil.numero && perfil.numero !== w.numero ? { conectadoEm: agora } : {}),
    })
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  if (mudou) avisarTelaMudou();
  return "atualizado";
}
