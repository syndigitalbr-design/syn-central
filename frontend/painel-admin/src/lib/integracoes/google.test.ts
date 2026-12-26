import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { admins, googleContas } from "@/db/schema";
import { salvarChave } from "./chaves";
import {
  _trocarFetchGoogle,
  conectarCliente,
  conectarComCodigo,
  conexaoCliente,
  contaGoogle,
  criarEventoNaAgenda,
  criarEventoSyn,
  criarSalaMeet,
  desconectar,
  desconectarCliente,
  donoCliente,
  enderecoRetorno,
  ErroGoogle,
  escolherAgendaCliente,
  eventosDaAgenda,
  lerEventoDaAgenda,
  listarAgendas,
  ocupadosDaAgenda,
  urlAutorizacao,
} from "./google";

let db: Db;
let adminId: string;
let pedidos: { url: string; metodo: string; corpo: string }[];

/** Google de mentira: responde token, perfil, foto, agenda e meet. */
let _escopoDoToken = "";
function googleFalso(
  opcoes: { meetDesligado?: boolean; semRefresh?: boolean; escopoCliente?: boolean; revogado?: boolean; revogarFalha?: boolean; cota?: boolean } = {},
) {
  pedidos = [];
  _escopoDoToken = opcoes.escopoCliente
    ? "openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly"
    : "openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/meetings.space.created";
  _trocarFetchGoogle(async (entrada, init) => {
    const url = String(entrada);
    const corpo = typeof init?.body === "string" ? init.body : init?.body ? String(init.body) : "";
    pedidos.push({ url, metodo: init?.method ?? "GET", corpo });
    const json = (j: unknown, status = 200) => new Response(JSON.stringify(j), { status, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      if (corpo.includes("grant_type=authorization_code")) {
        return json({
          access_token: "acesso-1",
          expires_in: 3600,
          ...(opcoes.semRefresh ? {} : { refresh_token: "permanente-1" }),
          scope: _escopoDoToken,
        });
      }
      if (opcoes.revogado) return json({ error: "invalid_grant" }, 400);
      return json({ access_token: "acesso-2", expires_in: 3600 });
    }
    if (url.startsWith("https://oauth2.googleapis.com/revoke") && opcoes.revogarFalha) throw new Error("rede caiu");
    if (opcoes.cota && url.startsWith("https://www.googleapis.com/calendar")) return json({ error: { message: "Rate Limit Exceeded" } }, 429);
    if (url.startsWith("https://www.googleapis.com/calendar/v3/users/me/calendarList")) {
      return json({
        items: [
          { id: "ana@gmail.com", summary: "Ana", primary: true },
          { id: "barbearia@group.calendar.google.com", summary: "Barbearia" },
        ],
      });
    }
    if (url.startsWith("https://openidconnect.googleapis.com")) return json({ email: "ana@gmail.com", name: "Ana", picture: "https://lh3.googleusercontent.com/a/foto=s96-c" });
    if (url.startsWith("https://lh3.googleusercontent.com")) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
    if (url.startsWith("https://meet.googleapis.com")) {
      return opcoes.meetDesligado
        ? json({ error: { message: "Google Meet API has not been used in project 123 before or it is disabled." } }, 403)
        : json({ meetingUri: "https://meet.google.com/abc-defg-hij", meetingCode: "abc-defg-hij" });
    }
    if (url.startsWith("https://www.googleapis.com/calendar")) return json({ id: "evento-1" });
    if (url.startsWith("https://oauth2.googleapis.com/revoke")) return json({});
    return json({}, 404);
  });
}

beforeEach(async () => {
  db = await criarDbTeste();
  const [a] = await db.insert(admins).values({ nome: "Ana", email: "ana@gmail.com", senhaHash: "x", totpSegredoCifrado: "x" }).returning();
  adminId = a.id;
  await salvarChave(db, null, "GOOGLE_CLIENT_ID", "id-123.apps.googleusercontent.com");
  await salvarChave(db, null, "GOOGLE_CLIENT_SECRET", "GOCSPX-segredo");
});
afterEach(() => _trocarFetchGoogle((...a) => fetch(...a)));

describe("Google (etapa 9)", () => {
  it("monta o endereço de autorização com os escopos certos e o retorno cadastrado", async () => {
    const u = new URL(await urlAutorizacao(db, "syn", "https://admin.syngroup.online", "syn.abc"));
    expect(u.searchParams.get("redirect_uri")).toBe("https://admin.syngroup.online/api/google/retorno");
    expect(u.searchParams.get("scope")).toContain("calendar.events");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("state")).toBe("syn.abc");
    const p = new URL(await urlAutorizacao(db, "pessoa", "https://admin.syngroup.online", "pessoa.x", "ana@gmail.com"));
    expect(p.searchParams.get("scope")).toContain("meetings.space.created");
    expect(p.searchParams.get("login_hint")).toBe("ana@gmail.com");
  });

  it("conectar a conta pessoal guarda o token cifrado e traz a foto do Google (sem foto no perfil)", async () => {
    googleFalso();
    const r = await conectarComCodigo(db, adminId, "pessoa", "codigo", "https://admin.syngroup.online");
    expect(r).toEqual({ email: "ana@gmail.com", fotoNova: true });
    const [c] = await db.select().from(googleContas).where(eq(googleContas.dono, adminId));
    expect(c.refreshTokenCifrado).not.toContain("permanente-1");
    const [a] = await db.select().from(admins).where(eq(admins.id, adminId));
    expect(a.fotoUrl).toMatch(/^data:image\/jpeg;base64,/);
    // quem já tem foto não perde a dela
    await conectarComCodigo(db, adminId, "pessoa", "codigo", "https://admin.syngroup.online");
    expect((await conectarComCodigo(db, adminId, "pessoa", "codigo", "https://admin.syngroup.online")).fotoNova).toBe(false);
  });

  it("Meet no nome da pessoa e evento sempre no Google da SYN", async () => {
    googleFalso();
    await conectarComCodigo(db, adminId, "pessoa", "c1", "https://admin.syngroup.online");
    await conectarComCodigo(db, adminId, "syn", "c2", "https://admin.syngroup.online");
    expect(await contaGoogle(db, "syn")).toMatchObject({ email: "ana@gmail.com" });
    expect((await criarSalaMeet(db, adminId)).link).toBe("https://meet.google.com/abc-defg-hij");
    const id = await criarEventoSyn(db, { titulo: "Reunião Alfa", inicio: new Date("2026-12-01T13:00:00Z"), fim: new Date("2026-12-01T13:30:00Z"), convidados: ["dono@alfa.com"], tarefaId: "t1" });
    expect(id).toBe("evento-1");
    const evento = pedidos.find((p) => p.url.includes("/calendar/v3/calendars/primary/events"))!;
    expect(evento.url).toContain("sendUpdates=all");
    expect(JSON.parse(evento.corpo)).toMatchObject({ summary: "Reunião Alfa", attendees: [{ email: "dono@alfa.com" }], extendedProperties: { private: { synTarefa: "t1" } } });
  });

  it("avisa com clareza: API do Meet desligada, Google não conectado, sem permissão permanente", async () => {
    googleFalso({ meetDesligado: true });
    await conectarComCodigo(db, adminId, "pessoa", "c1", "https://admin.syngroup.online");
    await expect(criarSalaMeet(db, adminId)).rejects.toThrow(/Google Meet API/);
    await expect(criarEventoSyn(db, { titulo: "x", inicio: new Date(), fim: new Date() })).rejects.toThrow(ErroGoogle);
    googleFalso({ semRefresh: true });
    await expect(conectarComCodigo(db, adminId, "syn", "c", "https://admin.syngroup.online")).rejects.toThrow(/permissão permanente/);
  });

  it("429 vira mensagem de limite de uso", async () => {
    googleFalso({ cota: true });
    await conectarComCodigo(db, adminId, "syn", "c", "https://admin.syngroup.online");
    await expect(criarEventoSyn(db, { titulo: "x", inicio: new Date(), fim: new Date() })).rejects.toThrow(/limite de uso/);
  });

  it("desconectar apaga a conexão", async () => {
    googleFalso();
    await conectarComCodigo(db, adminId, "syn", "c", "https://admin.syngroup.online");
    await desconectar(db, adminId, "syn");
    expect(await contaGoogle(db, "syn")).toBeNull();
    expect(pedidos.some((p) => p.url.includes("/revoke"))).toBe(true);
  });
});

describe("Google Agenda do próprio cliente (03/12/2026)", () => {
  const BASE = "https://clientes.syngroup.online";
  const clinica = "11111111-1111-1111-1111-111111111111";
  const conta = { dono: donoCliente(clinica), calendario: "primary" };
  const linha = async () => (await db.select().from(googleContas).where(eq(googleContas.dono, donoCliente(clinica))))[0];

  it("cliente: endereço de autorização com escopos de agenda e retorno do portal", async () => {
    const u = new URL(await urlAutorizacao(db, "cliente", BASE, "x"));
    expect(u.searchParams.get("redirect_uri")).toBe("https://clientes.syngroup.online/api/portal/google/retorno");
    expect(u.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/calendar.events");
    expect(u.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/calendar.calendarlist.readonly");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(enderecoRetorno("https://admin.syngroup.online")).toBe("https://admin.syngroup.online/api/google/retorno");
  });

  it("cliente: conectar grava a conta da clínica, cifrada, com primary e conectado", async () => {
    googleFalso({ escopoCliente: true });
    expect(await conectarCliente(db, clinica, "codigo", BASE)).toEqual({ email: "ana@gmail.com" });
    const c = await linha();
    expect(c).toMatchObject({ status: "conectado", calendario: "primary", email: "ana@gmail.com" });
    expect(c.refreshTokenCifrado).not.toContain("permanente-1");
    expect(await conexaoCliente(db, clinica)).toMatchObject({ email: "ana@gmail.com", status: "conectado", calendario: "primary" });
    const troca = pedidos.find((p) => p.corpo.includes("authorization_code"))!;
    expect(troca.corpo).toContain(encodeURIComponent("https://clientes.syngroup.online/api/portal/google/retorno"));
  });

  it("cliente: sem a permissão de agenda marcada, recusa e não grava", async () => {
    googleFalso();
    _escopoDoToken = "openid email profile";
    await expect(conectarCliente(db, clinica, "codigo", BASE)).rejects.toThrow(/Faltou marcar/);
    expect(await linha()).toBeUndefined();
  });

  it("cliente: invalid_grant marca revogado e a próxima chamada nem vai ao Google", async () => {
    googleFalso({ escopoCliente: true });
    await conectarCliente(db, clinica, "codigo", BASE);
    googleFalso({ revogado: true });
    await expect(ocupadosDaAgenda(db, conta, new Date(), new Date())).rejects.toThrow(/cancelada/);
    expect((await linha()).status).toBe("revogado");
    const antes = pedidos.length;
    await expect(ocupadosDaAgenda(db, conta, new Date(), new Date())).rejects.toThrow(/foi cancelada/);
    expect(pedidos.length).toBe(antes);
    expect(await conexaoCliente(db, clinica)).toMatchObject({ status: "revogado" });
  });

  it("cliente: sem conexão avisa que não está conectado", async () => {
    await expect(ocupadosDaAgenda(db, conta, new Date(), new Date())).rejects.toThrow(/não está conectado/);
    expect(await conexaoCliente(db, clinica)).toBeNull();
  });

  it("cliente: desconectar apaga mesmo se a revogação falhar", async () => {
    googleFalso({ escopoCliente: true });
    await conectarCliente(db, clinica, "codigo", BASE);
    googleFalso({ revogarFalha: true });
    await desconectarCliente(db, clinica, null);
    expect(await linha()).toBeUndefined();
  });

  it("cliente: desconectar funciona mesmo com o token guardado ilegível", async () => {
    googleFalso({ escopoCliente: true });
    await db.insert(googleContas).values({ dono: donoCliente(clinica), email: "b@gmail.com", refreshTokenCifrado: "estragado" });
    await desconectarCliente(db, clinica, null);
    expect(await linha()).toBeUndefined();
    expect(pedidos.some((p) => p.url.includes("/revoke"))).toBe(false);
  });

  it("cliente: eventos e leitura vão para a agenda escolhida, na conta do cliente", async () => {
    googleFalso({ escopoCliente: true });
    await conectarCliente(db, clinica, "codigo", BASE);
    await escolherAgendaCliente(db, adminId, clinica, "barbearia@group.calendar.google.com");
    expect((await linha()).calendario).toBe("barbearia@group.calendar.google.com");
    await expect(escolherAgendaCliente(db, adminId, clinica, "com espaço")).rejects.toThrow(/espaços/);
    const c2 = { dono: donoCliente(clinica), calendario: "barbearia@group.calendar.google.com" };
    expect(await criarEventoNaAgenda(db, c2, { titulo: "Corte", inicio: new Date("2026-12-10T13:00:00Z"), fim: new Date("2026-12-10T13:30:00Z"), descricao: "" }, "America/Manaus")).toBe("evento-1");
    const ev = pedidos.find((p) => p.metodo === "POST" && p.url.includes("/calendars/barbearia%40group.calendar.google.com/events"))!;
    expect(JSON.parse(ev.corpo).start.timeZone).toBe("America/Manaus");
    // reserva de mesa (26/12/2026): o dia inteiro, sem hora e sem ocupar a agenda; vira o ano certo
    const doze = new Date("2026-12-31T15:00:00Z");
    await criarEventoNaAgenda(db, c2, { titulo: "Mesa", inicio: doze, fim: doze, diaInteiro: "2026-12-31", descricao: "" });
    const mesa = JSON.parse(pedidos.filter((p) => p.metodo === "POST" && p.url.includes("/events")).at(-1)!.corpo);
    expect(mesa).toMatchObject({ start: { date: "2026-12-31", dateTime: null }, end: { date: "2027-01-01", dateTime: null }, transparency: "transparent" });
  });

  it("cliente: reconectar a mesma conta mantém a agenda escolhida; outra conta volta para a principal", async () => {
    googleFalso({ escopoCliente: true });
    await conectarCliente(db, clinica, "codigo", BASE);
    await escolherAgendaCliente(db, adminId, clinica, "barbearia@group.calendar.google.com");
    await db.update(googleContas).set({ status: "revogado" }).where(eq(googleContas.dono, donoCliente(clinica)));
    await conectarCliente(db, clinica, "codigo", BASE);
    expect(await linha()).toMatchObject({ status: "conectado", calendario: "barbearia@group.calendar.google.com" });
    await db.update(googleContas).set({ email: "outro@gmail.com" }).where(eq(googleContas.dono, donoCliente(clinica)));
    await conectarCliente(db, clinica, "codigo", BASE);
    expect(await linha()).toMatchObject({ email: "ana@gmail.com", calendario: "primary" });
  });

  it("listarAgendas devolve id, nome e principal", async () => {
    googleFalso({ escopoCliente: true });
    await conectarCliente(db, clinica, "codigo", BASE);
    expect(await listarAgendas(db, donoCliente(clinica))).toEqual([
      { id: "ana@gmail.com", nome: "Ana", principal: true },
      { id: "barbearia@group.calendar.google.com", nome: "Barbearia", principal: false },
    ]);
    expect(pedidos.some((p) => p.url.includes("/users/me/calendarList") && p.url.includes("minAccessRole=writer"))).toBe(true);
  });
});

describe("Agenda do cliente no painel: ler eventos (03/12/2026)", () => {
  const clinica = "22222222-2222-2222-2222-222222222222";
  const conta = { dono: donoCliente(clinica), calendario: "primary" };
  /** Google de mentira só com token e eventos. */
  const googleComEventos = (resposta: (url: string) => Response) =>
    _trocarFetchGoogle(async (entrada) => {
      const url = String(entrada);
      if (url.startsWith("https://oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "a", expires_in: 3600 }), { headers: { "content-type": "application/json" } });
      return resposta(url);
    });
  const json = (j: unknown, status = 200) => new Response(JSON.stringify(j), { status, headers: { "content-type": "application/json" } });
  beforeEach(async () => {
    googleFalso({ escopoCliente: true });
    await conectarCliente(db, clinica, "codigo", "https://clientes.syngroup.online");
  });

  it("eventosDaAgenda lê título, descrição, dia inteiro e ignora cancelados", async () => {
    googleComEventos(() =>
      json({
        items: [
          { id: "e1", summary: "Corte — Ana", description: "Marcado pela IA", htmlLink: "https://g/e1", start: { dateTime: "2026-12-10T13:00:00Z" }, end: { dateTime: "2026-12-10T13:30:00Z" } },
          { id: "e2", start: { date: "2026-12-11" }, end: { date: "2026-12-12" } },
          { id: "e3", status: "cancelled", summary: "x", start: { dateTime: "2026-12-10T15:00:00Z" }, end: { dateTime: "2026-12-10T16:00:00Z" } },
        ],
      }),
    );
    const r = await eventosDaAgenda(db, conta, new Date("2026-12-07T03:00:00Z"), new Date("2026-12-14T03:00:00Z"));
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ id: "e1", titulo: "Corte — Ana", descricao: "Marcado pela IA", diaInteiro: false, link: "https://g/e1" });
    expect(r[0].fim.toISOString()).toBe("2026-12-10T13:30:00.000Z");
    expect(r[1]).toMatchObject({ id: "e2", titulo: "(sem título)", diaInteiro: true });
    expect(r[1].inicio.toISOString()).toBe("2026-12-11T03:00:00.000Z");
    expect(r[1].fim.toISOString()).toBe("2026-12-12T03:00:00.000Z");
  });

  it("lerEventoDaAgenda: existe → evento; 404 → null; cancelado → null", async () => {
    googleComEventos((url) =>
      url.endsWith("/e1")
        ? json({ id: "e1", summary: "Corte", start: { dateTime: "2026-12-10T13:00:00Z" }, end: { dateTime: "2026-12-10T13:30:00Z" } })
        : url.endsWith("/e2")
          ? json({ id: "e2", status: "cancelled" })
          : json({ error: { message: "Not Found" } }, 404),
    );
    expect((await lerEventoDaAgenda(db, conta, "e1"))?.inicio.toISOString()).toBe("2026-12-10T13:00:00.000Z");
    expect(await lerEventoDaAgenda(db, conta, "e2")).toBeNull();
    expect(await lerEventoDaAgenda(db, conta, "nao-existe")).toBeNull();
  });
});
