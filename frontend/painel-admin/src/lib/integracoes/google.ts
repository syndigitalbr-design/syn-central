import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, googleContas } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { cifrar, decifrar } from "@/lib/seguranca/cripto";
import { lerChave } from "./chaves";

/**
 * GOOGLE (etapa 9 da Operação, 25/11/2026). O painel fala direto com o Google (sem n8n):
 *  - "Google da SYN" (dono = "syn"): a AGENDA. Toda tarefa e reunião da Operação vai para o Google
 *    Agenda dessa conta (escopo calendar.events). O Google manda convite e lembrete por e-mail.
 *  - "Google de cada sócio" (dono = id do acesso): cria a SALA DO MEET no nome de quem criou
 *    (escopo meetings.space.created) e traz a foto do perfil quando o acesso ainda não tem foto.
 * Login com OAuth 2.0 (código + refresh token cifrado no banco). Endereço de retorno:
 * <painel>/api/google/retorno (cadastrado no Google Cloud).
 */
const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const REVOGAR = "https://oauth2.googleapis.com/revoke";
const USUARIO = "https://openidconnect.googleapis.com/v1/userinfo";
const AGENDA =
  "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const MEET = "https://meet.googleapis.com/v2/spaces";

/**
 * "cliente" (03/12/2026): o Google Agenda do próprio cliente, conectado por ele no painel do cliente.
 * Fica em google_contas com dono = "clinica:<id>"; a IA lê e marca horários nessa conta.
 */
export type ParaQuem = "syn" | "pessoa" | "cliente";
export const donoCliente = (clinicaId: string) => `clinica:${clinicaId}`;
const ehCliente = (dono: string) => dono.startsWith("clinica:");
/** De qual conta e de qual agenda (ID) estamos falando: a do cliente ou uma compartilhada com a SYN. */
export type ContaAgenda = { dono: string; calendario: string };
export const ESCOPOS: Record<ParaQuem, string[]> = {
  cliente: [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  ],
  syn: [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/calendar.events",
  ],
  pessoa: [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/meetings.space.created",
  ],
};
const TEMPO_MS = 15_000;

export class ErroGoogle extends Error {
  constructor(
    mensagem: string,
    readonly status = 0,
  ) {
    super(mensagem);
    this.name = "ErroGoogle";
  }
}

type Buscar = typeof fetch;
let buscarPadrao: Buscar = (...a) => fetch(...a);
/** Só para os testes: troca o fetch do Google. */
export function _trocarFetchGoogle(f: Buscar) {
  buscarPadrao = f;
  tokens.clear();
  idsGoogle.clear();
}

async function credenciais(db: Db) {
  const [id, segredo] = await Promise.all([
    lerChave(db, "GOOGLE_CLIENT_ID"),
    lerChave(db, "GOOGLE_CLIENT_SECRET"),
  ]);
  if (!id || !segredo)
    throw new ErroGoogle(
      "Falta o ID e a chave secreta do Google em Configurações → APIs.",
    );
  return { id, segredo };
}

/** O do painel do cliente é outro endereço (clientes.syngroup.online), também cadastrado no Google Cloud. */
export const enderecoRetorno = (base: string, para: ParaQuem = "syn") =>
  `${base.replace(/\/+$/, "")}/api/${para === "cliente" ? "portal/google" : "google"}/retorno`;

/** Endereço do Google para a pessoa autorizar. `estado` volta no retorno (protege contra golpe). */
export async function urlAutorizacao(
  db: Db,
  para: ParaQuem,
  base: string,
  estado: string,
  email?: string,
) {
  const { id } = await credenciais(db);
  const q = new URLSearchParams({
    client_id: id,
    redirect_uri: enderecoRetorno(base, para),
    response_type: "code",
    scope: ESCOPOS[para].join(" "),
    access_type: "offline",
    // sempre pede o consentimento: garante o refresh token
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state: estado,
    ...(email ? { login_hint: email } : {}),
  });
  return `${AUTH}?${q}`;
}

async function postarForm(url: string, corpo: Record<string, string>) {
  const r = await buscarPadrao(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(corpo),
    signal: AbortSignal.timeout(TEMPO_MS),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as Record<
    string,
    string | number | undefined
  >;
  return { status: r.status, j };
}

/** Converte a foto do Google (endereço) em imagem guardada no banco, do mesmo jeito da foto enviada no perfil. */
async function baixarFoto(url: string): Promise<string | null> {
  try {
    const grande = url.replace(/=s\d+(-c)?$/, "=s256-c");
    const r = await buscarPadrao(grande, {
      signal: AbortSignal.timeout(TEMPO_MS),
    });
    if (!r.ok) return null;
    const tipo = r.headers.get("content-type") ?? "image/jpeg";
    if (!tipo.startsWith("image/")) return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length > 400_000) return null;
    return `data:${tipo};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Troca o código que o Google mandou de volta pelo refresh token, confere se todas as permissões
 * foram marcadas e descobre o e-mail da conta. Não grava nada.
 */
async function trocarCodigo(db: Db, para: ParaQuem, codigo: string, base: string) {
  const { id, segredo } = await credenciais(db);
  const { status, j } = await postarForm(TOKEN, {
    code: codigo,
    client_id: id,
    client_secret: segredo,
    redirect_uri: enderecoRetorno(base, para),
    grant_type: "authorization_code",
  });
  if (status !== 200 || !j.access_token)
    throw new ErroGoogle(
      `O Google não aceitou a conexão (${j.error_description ?? j.error ?? status}).`,
      status,
    );
  if (!j.refresh_token)
    throw new ErroGoogle(
      "O Google não mandou a permissão permanente. Tente conectar de novo.",
    );
  const escopos = String(j.scope ?? "");
  const faltam = ESCOPOS[para].filter(
    (e) => e.startsWith("https://") && !escopos.includes(e),
  );
  if (faltam.length)
    throw new ErroGoogle(
      "Faltou marcar uma das permissões na tela do Google. Conecte de novo e deixe tudo marcado.",
    );

  const u = await buscarPadrao(USUARIO, {
    headers: { authorization: `Bearer ${j.access_token}` },
    signal: AbortSignal.timeout(TEMPO_MS),
  });
  const perfil = (await u.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
    picture?: string;
  };
  if (!perfil.email)
    throw new ErroGoogle("Não deu para saber o e-mail da conta Google.");
  return { refresh: String(j.refresh_token), escopos, perfil: { ...perfil, email: perfil.email } };
}

/**
 * Volta do Google: troca o código pelo refresh token, descobre o e-mail e guarda (cifrado).
 * Conta pessoal: se o acesso ainda não tem foto, usa a do Google.
 */
export async function conectarComCodigo(
  db: Db,
  adminId: string,
  para: ParaQuem,
  codigo: string,
  base: string,
) {
  const { refresh, escopos, perfil } = await trocarCodigo(db, para, codigo, base);
  const dono = para === "syn" ? "syn" : adminId;
  const valores = {
    email: perfil.email,
    nome: perfil.name ?? null,
    foto: perfil.picture ?? null,
    refreshTokenCifrado: cifrar(refresh),
    escopos,
    conectadoEm: new Date(),
  };
  await db
    .insert(googleContas)
    .values({ dono, ...valores })
    .onConflictDoUpdate({ target: googleContas.dono, set: valores });
  tokens.delete(dono);

  let fotoNova = false;
  if (para === "pessoa" && perfil.picture) {
    const [a] = await db
      .select({ foto: admins.fotoUrl })
      .from(admins)
      .where(eq(admins.id, adminId));
    if (a && !a.foto) {
      const foto = await baixarFoto(perfil.picture);
      if (foto) {
        await db
          .update(admins)
          .set({ fotoUrl: foto })
          .where(eq(admins.id, adminId));
        fotoNova = true;
      }
    }
  }
  await registrarAuditoria(db, {
    adminId,
    acao: "google.conectar",
    alvo:
      para === "syn"
        ? `Google da SYN (${perfil.email})`
        : `Google de ${perfil.email}`,
    sucesso: true,
  });
  return { email: perfil.email, fotoNova };
}

export async function desconectar(db: Db, adminId: string, dono: string) {
  const [c] = await db
    .select()
    .from(googleContas)
    .where(eq(googleContas.dono, dono));
  if (!c) return;
  // avisa o Google para cancelar a permissão (se falhar, apaga do painel mesmo assim)
  await postarForm(REVOGAR, { token: decifrar(c.refreshTokenCifrado) }).catch(
    () => null,
  );
  await db.delete(googleContas).where(eq(googleContas.dono, dono));
  tokens.delete(dono);
  await registrarAuditoria(db, {
    adminId,
    acao: "google.desconectar",
    alvo:
      dono === "syn" ? `Google da SYN (${c.email})` : `Google de ${c.email}`,
    sucesso: true,
  });
}

export async function contaGoogle(db: Db, dono: string) {
  const [c] = await db
    .select({
      email: googleContas.email,
      nome: googleContas.nome,
      foto: googleContas.foto,
      conectadoEm: googleContas.conectadoEm,
    })
    .from(googleContas)
    .where(eq(googleContas.dono, dono));
  return c ?? null;
}

// ── Google Agenda do próprio cliente (03/12/2026) ──

/** Volta do Google no painel do cliente: guarda a conta da clínica (agenda principal, conectada). */
export async function conectarCliente(
  db: Db,
  clinicaId: string,
  codigo: string,
  base: string,
): Promise<{ email: string }> {
  const { refresh, escopos, perfil } = await trocarCodigo(db, "cliente", codigo, base);
  const dono = donoCliente(clinicaId);
  // reconectou a MESMA conta (ex.: depois de cancelar a permissão): mantém a agenda escolhida no admin
  const [antes] = await db
    .select({ email: googleContas.email, calendario: googleContas.calendario })
    .from(googleContas)
    .where(eq(googleContas.dono, dono));
  const valores = {
    email: perfil.email,
    nome: perfil.name ?? null,
    foto: perfil.picture ?? null,
    refreshTokenCifrado: cifrar(refresh),
    escopos,
    conectadoEm: new Date(),
    status: "conectado",
    calendario: antes && antes.email === perfil.email ? antes.calendario : "primary",
  };
  await db
    .insert(googleContas)
    .values({ dono, ...valores })
    .onConflictDoUpdate({ target: googleContas.dono, set: valores });
  tokens.delete(dono);
  await registrarAuditoria(db, {
    adminId: null,
    acao: "google.conectar.cliente",
    alvo: clinicaId,
    depois: { email: perfil.email },
    sucesso: true,
  });
  return { email: perfil.email };
}

export type ConexaoCliente = {
  email: string;
  status: "conectado" | "revogado";
  calendario: string;
  conectadoEm: Date;
};

/** Como está o Google Agenda do cliente (null = nunca conectou ou desconectou). */
export async function conexaoCliente(db: Db, clinicaId: string): Promise<ConexaoCliente | null> {
  const [c] = await db
    .select({
      email: googleContas.email,
      status: googleContas.status,
      calendario: googleContas.calendario,
      conectadoEm: googleContas.conectadoEm,
    })
    .from(googleContas)
    .where(eq(googleContas.dono, donoCliente(clinicaId)));
  if (!c) return null;
  return { ...c, status: c.status === "revogado" ? "revogado" : "conectado" };
}

/** Desconecta o Google do cliente: cancela a permissão no Google (se der) e apaga do painel. */
export async function desconectarCliente(db: Db, clinicaId: string, adminId: string | null) {
  const dono = donoCliente(clinicaId);
  const [c] = await db.select().from(googleContas).where(eq(googleContas.dono, dono));
  if (!c) return;
  // cancela no Google se der; token ilegível ou Google fora do ar não impedem apagar daqui
  let token: string | null = null;
  try {
    token = decifrar(c.refreshTokenCifrado);
  } catch {
    token = null;
  }
  if (token) await postarForm(REVOGAR, { token }).catch(() => null);
  await db.delete(googleContas).where(eq(googleContas.dono, dono));
  tokens.delete(dono);
  await registrarAuditoria(db, {
    adminId,
    acao: "google.desconectar.cliente",
    alvo: clinicaId,
    antes: { email: c.email },
    sucesso: true,
  });
}

/** O admin escolhe qual agenda da conta do cliente a IA usa. */
export async function escolherAgendaCliente(db: Db, adminId: string, clinicaId: string, calendario: string) {
  const cal = calendario.trim();
  if (!cal || cal.length > 300 || /\s/.test(cal))
    throw new Error("O ID da agenda não pode ter espaços nem ficar vazio.");
  const r = await db
    .update(googleContas)
    .set({ calendario: cal })
    .where(eq(googleContas.dono, donoCliente(clinicaId)))
    .returning({ id: googleContas.id });
  if (!r.length) throw new Error("O cliente ainda não conectou o Google Agenda.");
  await registrarAuditoria(db, { adminId, acao: "google.agenda.cliente", alvo: clinicaId, depois: { calendario: cal }, sucesso: true });
}

/** Agendas em que a conta pode marcar horários (para o admin escolher). */
export async function listarAgendas(
  db: Db,
  dono: string,
): Promise<{ id: string; nome: string; principal: boolean }[]> {
  const r = await chamar<{ items?: { id: string; summary?: string; summaryOverride?: string; primary?: boolean }[] }>(
    db,
    dono,
    "GET",
    "https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer",
  );
  return (r.items ?? []).map((i) => ({
    id: i.id,
    nome: i.summaryOverride ?? i.summary ?? i.id,
    principal: !!i.primary,
  }));
}

// ── token de acesso (dura ~1 h; renovado com o refresh token) ──
const tokens = new Map<string, { token: string; expira: number }>();

async function tokenDeAcesso(db: Db, dono: string) {
  const guardado = tokens.get(dono);
  if (guardado && guardado.expira > Date.now() + 60_000) return guardado.token;
  const [c] = await db
    .select()
    .from(googleContas)
    .where(eq(googleContas.dono, dono));
  if (!c)
    throw new ErroGoogle(
      dono === "syn"
        ? "O Google da SYN não está conectado (Configurações → APIs)."
        : ehCliente(dono)
          ? "O Google Agenda deste cliente não está conectado."
          : "Seu Google não está conectado (Configurações → Perfil).",
    );
  if (c.status === "revogado")
    throw new ErroGoogle("A permissão do Google Agenda foi cancelada. Conecte de novo.", 401);
  const { id, segredo } = await credenciais(db);
  const { status, j } = await postarForm(TOKEN, {
    client_id: id,
    client_secret: segredo,
    refresh_token: decifrar(c.refreshTokenCifrado),
    grant_type: "refresh_token",
  });
  if (status !== 200 || !j.access_token) {
    // o cliente tirou a permissão no Google: marca, para as telas mostrarem "conecte de novo"
    if (j.error === "invalid_grant" && ehCliente(dono))
      await db.update(googleContas).set({ status: "revogado" }).where(eq(googleContas.dono, dono));
    throw new ErroGoogle(
      j.error === "invalid_grant"
        ? "A conexão com o Google expirou ou foi cancelada. Conecte de novo."
        : `O Google recusou (${j.error ?? status}).`,
      status,
    );
  }
  tokens.set(dono, {
    token: String(j.access_token),
    expira: Date.now() + Number(j.expires_in ?? 3000) * 1000,
  });
  return String(j.access_token);
}

async function chamar<T>(
  db: Db,
  dono: string,
  metodo: string,
  url: string,
  corpo?: unknown,
): Promise<T> {
  const token = await tokenDeAcesso(db, dono);
  const r = await buscarPadrao(url, {
    method: metodo,
    headers: {
      authorization: `Bearer ${token}`,
      ...(corpo ? { "content-type": "application/json" } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(TEMPO_MS),
    cache: "no-store",
  });
  if (
    r.status === 204 ||
    (metodo === "DELETE" && (r.status === 200 || r.status === 410))
  )
    return {} as T;
  const j = (await r.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!r.ok) {
    // limite de uso: 429, ou 403 com "rate limit"/"quota" na mensagem
    if (r.status === 429 || (r.status === 403 && /rate ?limit|quota/i.test(j.error?.message ?? "")))
      throw new ErroGoogle(
        "O Google pediu para esperar um pouco (limite de uso). Tente de novo em alguns minutos.",
        429,
      );
    if (
      r.status === 403 &&
      /has not been used|is disabled/i.test(j.error?.message ?? "")
    ) {
      throw new ErroGoogle(
        `Falta ativar a API no Google Cloud: ${url.includes("meet.") ? "Google Meet API" : "Google Calendar API"} (APIs e serviços → Biblioteca → Ativar).`,
        403,
      );
    }
    throw new ErroGoogle(
      `Google: ${j.error?.message ?? `erro ${r.status}`}`,
      r.status,
    );
  }
  return j;
}

// ── Meet: sala no nome de quem criou ──
export async function criarSalaMeet(db: Db, adminId: string) {
  const s = await chamar<{ meetingUri?: string; meetingCode?: string }>(
    db,
    adminId,
    "POST",
    MEET,
    {},
  );
  if (!s.meetingUri)
    throw new ErroGoogle("O Google não devolveu o link da reunião.");
  return { link: s.meetingUri, codigo: s.meetingCode ?? "" };
}

// ── Meet: quem entrou e saiu, e a que horas (23/12/2026). Mesma permissão de criar a sala. ──
const CHAMADAS = "https://meet.googleapis.com/v2/conferenceRecords";
export type PresencaMeet = {
  /** Número da conta Google de quem entrou logado (null = sem login ou por telefone). */
  usuario: string | null;
  logado: boolean;
  nome: string;
  /** fim null = ainda está na sala */
  sessoes: { inicio: Date; fim: Date | null }[];
};

/** Lista todas as páginas de uma consulta do Meet. */
async function todasAsPaginas<T>(db: Db, dono: string, url: string, campo: string): Promise<T[]> {
  const itens: T[] = [];
  let pagina = "";
  do {
    const r = await chamar<Record<string, unknown>>(db, dono, "GET", `${url}${url.includes("?") ? "&" : "?"}pageSize=100${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ""}`);
    itens.push(...((r[campo] as T[] | undefined) ?? []));
    pagina = String(r.nextPageToken ?? "");
  } while (pagina && itens.length < 1000);
  return itens;
}

/** Entradas e saídas de uma sala criada por `dono`, das chamadas que terminaram depois de `de` ou estão abertas. */
export async function presencasNaSala(db: Db, dono: string, codigo: string, de: Date): Promise<PresencaMeet[]> {
  const filtro = encodeURIComponent(`space.meeting_code = "${codigo}"`);
  const chamadas = await todasAsPaginas<{ name: string; endTime?: string }>(db, dono, `${CHAMADAS}?filter=${filtro}`, "conferenceRecords");
  const presencas: PresencaMeet[] = [];
  for (const c of chamadas.filter((c) => !c.endTime || new Date(c.endTime) >= de)) {
    const pessoas = await todasAsPaginas<{
      name: string;
      signedinUser?: { user?: string; displayName?: string };
      anonymousUser?: { displayName?: string };
      phoneUser?: { displayName?: string };
    }>(db, dono, `https://meet.googleapis.com/v2/${c.name}/participants`, "participants");
    for (const p of pessoas) {
      const sessoes = await todasAsPaginas<{ startTime?: string; endTime?: string }>(db, dono, `https://meet.googleapis.com/v2/${p.name}/participantSessions`, "participantSessions");
      presencas.push({
        usuario: p.signedinUser?.user?.replace(/^users\//, "") ?? null,
        logado: !!p.signedinUser,
        nome: (p.signedinUser ?? p.anonymousUser ?? p.phoneUser)?.displayName ?? "",
        // a chamada acabou: ninguém continua dentro, mesmo se o Google não disse a hora da saída da pessoa
        sessoes: sessoes.flatMap((s) => (s.startTime ? [{ inicio: new Date(s.startTime), fim: s.endTime ? new Date(s.endTime) : c.endTime ? new Date(c.endTime) : null }] : [])),
      });
    }
  }
  return presencas;
}

/** O Google mostra as chamadas dessa conta? (para não dizer "ninguém entrou" sem certeza) */
export async function temAlgumaChamada(db: Db, dono: string) {
  const r = await chamar<{ conferenceRecords?: unknown[] }>(db, dono, "GET", `${CHAMADAS}?pageSize=1`);
  return !!r.conferenceRecords?.length;
}

const idsGoogle = new Map<string, string>();
/** O número da conta Google conectada (é ele que o Meet mostra em quem entrou). */
export async function idDaConta(db: Db, dono: string): Promise<string | null> {
  const [c] = await db.select({ email: googleContas.email }).from(googleContas).where(eq(googleContas.dono, dono));
  if (!c) return null;
  const chave = `${dono}|${c.email}`;
  const guardado = idsGoogle.get(chave);
  if (guardado) return guardado;
  const { sub } = await chamar<{ sub?: string }>(db, dono, "GET", USUARIO);
  if (sub) idsGoogle.set(chave, sub);
  return sub ?? null;
}

// ── Agenda: sempre no Google da SYN ──
export type EventoSyn = {
  titulo: string;
  inicio: Date;
  fim: Date;
  descricao?: string;
  local?: string | null;
  convidados?: string[];
  /** id da tarefa da Operação (para não confundir com eventos criados direto no Google) */
  tarefaId?: string;
};

const corpoEvento = (e: EventoSyn) => ({
  summary: e.titulo,
  description: e.descricao ?? "",
  location: e.local ?? "",
  start: { dateTime: e.inicio.toISOString(), timeZone: "America/Sao_Paulo" },
  end: { dateTime: e.fim.toISOString(), timeZone: "America/Sao_Paulo" },
  ...(e.convidados?.length
    ? { attendees: e.convidados.map((email) => ({ email })) }
    : {}),
  ...(e.tarefaId
    ? { extendedProperties: { private: { synTarefa: e.tarefaId } } }
    : {}),
});

export async function criarEventoSyn(db: Db, e: EventoSyn) {
  const avisar = e.convidados?.length ? "?sendUpdates=all" : "";
  const r = await chamar<{ id: string; htmlLink?: string }>(
    db,
    "syn",
    "POST",
    `${AGENDA}${avisar}`,
    corpoEvento(e),
  );
  return r.id;
}

export async function atualizarEventoSyn(
  db: Db,
  eventoId: string,
  e: EventoSyn,
) {
  await chamar(
    db,
    "syn",
    "PATCH",
    `${AGENDA}/${encodeURIComponent(eventoId)}`,
    corpoEvento(e),
  );
}

/** Apaga o evento do Google da SYN. Os convidados recebem o aviso de cancelamento. */
export async function apagarEventoSyn(db: Db, eventoId: string) {
  await chamar(
    db,
    "syn",
    "DELETE",
    `${AGENDA}/${encodeURIComponent(eventoId)}?sendUpdates=all`,
  );
}

// ── Agenda de um CLIENTE: a conta do próprio cliente (03/12/2026) ou uma agenda compartilhada com a SYN (02/12/2026) ──
const agendaDe = (calendario: string) =>
  `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendario)}/events`;

/** 403/404 na agenda do cliente: mensagem que diz o que fazer. */
function semAcessoAgenda(conta: ContaAgenda) {
  return (e: unknown) => {
    if (e instanceof ErroGoogle && (e.status === 404 || e.status === 403) && !/Falta ativar|limite de uso/.test(e.message)) {
      throw new ErroGoogle(
        ehCliente(conta.dono)
          ? "O Google do cliente não deixa usar essa agenda. Escolha outra agenda no admin ou conecte de novo."
          : "O Google da SYN não enxerga essa agenda. Confira o ID e se a agenda foi compartilhada com o e-mail Google da SYN.",
        e.status,
      );
    }
    throw e;
  };
}

const quandoEvento = (d: Date, fuso: string) => ({ dateTime: d.toISOString(), timeZone: fuso });
/**
 * Início e fim do evento. `diaInteiro` (AAAA-MM-DD, reservas de mesa): o dia todo, sem hora e sem ocupar a
 * agenda. Os `null` tiram a hora de um evento que antes tinha uma (o Google não aceita os dois juntos).
 */
function periodoEvento(e: { inicio: Date; fim: Date; diaInteiro?: string }, fuso: string) {
  if (!e.diaInteiro) return { start: quandoEvento(e.inicio, fuso), end: quandoEvento(e.fim, fuso) };
  const seguinte = new Date(Date.parse(`${e.diaInteiro}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const semHora = { dateTime: null, timeZone: null };
  return { start: { date: e.diaInteiro, ...semHora }, end: { date: seguinte, ...semHora }, transparency: "transparent" };
}

/** Horários ocupados da agenda (eventos que bloqueiam; dia inteiro bloqueia o dia). */
export async function ocupadosDaAgenda(
  db: Db,
  conta: ContaAgenda,
  de: Date,
  ate: Date,
): Promise<{ inicio: Date; fim: Date }[]> {
  const q = new URLSearchParams({
    timeMin: de.toISOString(),
    timeMax: ate.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
  });
  const r = await chamar<{
    items?: {
      status?: string;
      transparency?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }[];
  }>(db, conta.dono, "GET", `${agendaDe(conta.calendario)}?${q}`).catch(semAcessoAgenda(conta));
  const quando = (x?: { dateTime?: string; date?: string }) =>
    x?.dateTime
      ? new Date(x.dateTime)
      : x?.date
        ? new Date(`${x.date}T03:00:00Z`)
        : null;
  return (r.items ?? []).flatMap((i) => {
    const inicio = quando(i.start);
    const fim = quando(i.end);
    return i.status !== "cancelled" &&
      i.transparency !== "transparent" &&
      inicio &&
      fim
      ? [{ inicio, fim }]
      : [];
  });
}

/** Cria o atendimento combinado pela IA na agenda do cliente. Devolve o id do evento. */
export async function criarEventoNaAgenda(
  db: Db,
  conta: ContaAgenda,
  e: { titulo: string; inicio: Date; fim: Date; descricao: string; convidados?: string[]; local?: string; diaInteiro?: string },
  fuso = "America/Sao_Paulo",
) {
  // com convidado (o e-mail da pessoa, 04/12/2026), o Google manda o convite para ela
  const avisar = e.convidados?.length ? "?sendUpdates=all" : "";
  const r = await chamar<{ id: string }>(db, conta.dono, "POST", `${agendaDe(conta.calendario)}${avisar}`, {
    summary: e.titulo,
    description: e.descricao,
    ...periodoEvento(e, fuso),
    ...(e.local ? { location: e.local } : {}),
    ...(e.convidados?.length ? { attendees: e.convidados.map((email) => ({ email })) } : {}),
  }).catch(semAcessoAgenda(conta));
  return r.id;
}

/** Remarca o atendimento na agenda do cliente (03/12/2026: a IA remarcou com o contato). */
export async function moverEventoNaAgenda(
  db: Db,
  conta: ContaAgenda,
  eventoId: string,
  e: { inicio: Date; fim: Date; titulo?: string; descricao?: string; diaInteiro?: string },
  fuso = "America/Sao_Paulo",
) {
  await chamar(db, conta.dono, "PATCH", `${agendaDe(conta.calendario)}/${encodeURIComponent(eventoId)}`, {
    ...(e.titulo ? { summary: e.titulo } : {}),
    ...(e.descricao !== undefined ? { description: e.descricao } : {}),
    ...periodoEvento(e, fuso),
  });
}

/** Cancela (apaga) o atendimento na agenda do cliente (03/12/2026: o contato cancelou com a IA). */
export async function apagarEventoNaAgenda(
  db: Db,
  conta: ContaAgenda,
  eventoId: string,
) {
  await chamar(db, conta.dono, "DELETE", `${agendaDe(conta.calendario)}/${encodeURIComponent(eventoId)}`).catch((e) => {
    // já não existia (apagaram à mão no Google): tudo bem
    if (e instanceof ErroGoogle && (e.status === 404 || e.status === 410))
      return;
    throw e;
  });
}

// ── Agenda do cliente no painel (03/12/2026): o calendário do admin e do portal ──
export type EventoDaAgenda = {
  id: string;
  titulo: string;
  descricao: string;
  inicio: Date;
  fim: Date;
  diaInteiro: boolean;
  link: string | null;
};
type ItemDaAgenda = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};
/** Item do Google → evento (dia inteiro começa às 0h de Brasília). null = cancelado ou sem data. */
function paraEvento(i: ItemDaAgenda): EventoDaAgenda | null {
  const data = (x?: { dateTime?: string; date?: string }) =>
    x?.dateTime ? new Date(x.dateTime) : x?.date ? new Date(`${x.date}T03:00:00Z`) : null;
  const inicio = data(i.start);
  if (i.status === "cancelled" || !inicio) return null;
  return {
    id: i.id,
    titulo: i.summary?.trim() || "(sem título)",
    descricao: i.description ?? "",
    inicio,
    fim: data(i.end) ?? new Date(inicio.getTime() + 30 * 60_000),
    diaInteiro: !i.start?.dateTime,
    link: i.htmlLink ?? null,
  };
}

/** Todos os eventos da agenda do cliente no período (com título e descrição), para o calendário do painel. */
export async function eventosDaAgenda(db: Db, conta: ContaAgenda, de: Date, ate: Date): Promise<EventoDaAgenda[]> {
  const q = new URLSearchParams({ timeMin: de.toISOString(), timeMax: ate.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "500" });
  const r = await chamar<{ items?: ItemDaAgenda[] }>(db, conta.dono, "GET", `${agendaDe(conta.calendario)}?${q}`).catch(semAcessoAgenda(conta));
  return (r.items ?? []).flatMap((i) => paraEvento(i) ?? []);
}

/** Um evento da agenda do cliente como está no Google agora (null = apagado ou cancelado lá). */
export async function lerEventoDaAgenda(db: Db, conta: ContaAgenda, eventoId: string): Promise<EventoDaAgenda | null> {
  try {
    return paraEvento(await chamar<ItemDaAgenda>(db, conta.dono, "GET", `${agendaDe(conta.calendario)}/${encodeURIComponent(eventoId)}`));
  } catch (e) {
    if (e instanceof ErroGoogle && (e.status === 404 || e.status === 410)) return null;
    throw e;
  }
}

export type EventoGoogle = {
  id: string;
  titulo: string;
  inicio: Date;
  fim: Date | null;
  link: string | null;
  meet: string | null;
};

/** Eventos do Google da SYN no período (sem os que vieram das tarefas da Operação). */
export async function eventosDoGoogleSyn(
  db: Db,
  de: Date,
  ate: Date,
): Promise<EventoGoogle[]> {
  const q = new URLSearchParams({
    timeMin: de.toISOString(),
    timeMax: ate.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
  });
  const r = await chamar<{
    items?: {
      id: string;
      summary?: string;
      status?: string;
      htmlLink?: string;
      hangoutLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      extendedProperties?: { private?: Record<string, string> };
    }[];
  }>(db, "syn", "GET", `${AGENDA}?${q}`);
  return (r.items ?? [])
    .filter(
      (i) =>
        i.status !== "cancelled" &&
        !i.extendedProperties?.private?.synTarefa &&
        (i.start?.dateTime || i.start?.date),
    )
    .map((i) => ({
      id: i.id,
      titulo: i.summary ?? "(sem título)",
      // dia inteiro: começa às 0h de Brasília
      inicio: new Date(i.start?.dateTime ?? `${i.start?.date}T00:00:00-03:00`),
      fim: i.end?.dateTime ? new Date(i.end.dateTime) : null,
      link: i.htmlLink ?? null,
      meet: i.hangoutLink ?? null,
    }));
}
