import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { admins, crmContatos, crmTarefas } from "@/db/schema";
import { criarContato } from "./crm";
import { criarTarefa, excluirTarefa, moverTarefa, salvarModoAgenda } from "./crm-agenda";
import { apagarLeads, cancelarReuniao, criarReuniao, listarReunioes, sincronizarAgendaGoogle } from "./crm-google";
import { registrarInteracao } from "./crm-interacoes";
import { chamadosPendentes, chamarParaReuniao, marcarChamadoVisto } from "./ao-vivo";
import { salvarChave } from "./integracoes/chaves";
import { _trocarFetchGoogle, conectarComCodigo } from "./integracoes/google";

let db: Db;
let adminId: string;
let pedidos: { url: string; metodo: string; corpo: string }[];
let nEvento = 0;

function googleFalso() {
  pedidos = [];
  _trocarFetchGoogle(async (entrada, init) => {
    const url = String(entrada);
    const corpo = typeof init?.body === "string" ? init.body : init?.body ? String(init.body) : "";
    const metodo = init?.method ?? "GET";
    pedidos.push({ url, metodo, corpo });
    const json = (j: unknown, status = 200) => new Response(JSON.stringify(j), { status, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return json({ access_token: "a", refresh_token: "r", expires_in: 3600, scope: "openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/meetings.space.created" });
    }
    if (url.startsWith("https://openidconnect.googleapis.com")) return json({ email: "syn@gmail.com" });
    if (url.startsWith("https://meet.googleapis.com")) return json({ meetingUri: "https://meet.google.com/aaa-bbbb-ccc" });
    if (url.includes("/calendar/v3/") && metodo === "POST") return json({ id: `ev-${++nEvento}` });
    if (url.includes("/calendar/v3/") && metodo === "DELETE") return new Response(null, { status: 204 });
    return json({});
  });
}

const base = "https://admin.syngroup.online";

beforeEach(async () => {
  db = await criarDbTeste();
  const [a] = await db.insert(admins).values({ nome: "Matheus", email: "m@x.dev", senhaHash: "x", totpSegredoCifrado: "x", fotoUrl: "data:x" }).returning();
  adminId = a.id;
  await salvarChave(db, null, "GOOGLE_CLIENT_ID", "id.apps.googleusercontent.com");
  await salvarChave(db, null, "GOOGLE_CLIENT_SECRET", "segredo");
  googleFalso();
});
afterEach(() => _trocarFetchGoogle((...a) => fetch(...a)));

describe("Operação + Google (etapas 10 e 11)", () => {
  it("reunião: sala do Meet no Google de quem criou, evento com convidados no Google da SYN", async () => {
    await conectarComCodigo(db, adminId, "pessoa", "c", base);
    await conectarComCodigo(db, adminId, "syn", "c", base);
    const lead = await criarContato(db, null, { empresa: "Alfa" });
    const r = await criarReuniao(db, adminId, { titulo: "Demo Alfa", contatoId: lead, quando: "2030-01-10T14:00", duracaoMin: 45, convidados: "dono@alfa.com, Breno@SYN.com" });
    expect(r).toMatchObject({ link: "https://meet.google.com/aaa-bbbb-ccc", noGoogle: true, avisoGoogle: null });
    const ev = pedidos.find((p) => p.url.includes("/calendar/v3/") && p.metodo === "POST")!;
    expect(ev.url).toContain("sendUpdates=all");
    expect(JSON.parse(ev.corpo)).toMatchObject({ summary: "Demo Alfa", location: "https://meet.google.com/aaa-bbbb-ccc", attendees: [{ email: "dono@alfa.com" }, { email: "breno@syn.com" }] });
    const [t] = await db.select().from(crmTarefas).where(eq(crmTarefas.id, r.tarefaId));
    expect(t).toMatchObject({ tipo: "reuniao", localOuLink: "https://meet.google.com/aaa-bbbb-ccc" });
    expect(t.fim!.getTime() - t.inicio.getTime()).toBe(45 * 60_000);
    const [l] = await db.select().from(crmContatos).where(eq(crmContatos.id, lead));
    expect(l.etapa).toBe("reuniao");
    expect((await listarReunioes(db, new Date("2030-01-09T00:00:00Z"))).proximas).toHaveLength(1);
  });

  it("reunião sem o seu Google conectado: pede para conectar; sem o da SYN: cria, mas avisa", async () => {
    await expect(criarReuniao(db, adminId, { titulo: "X", quando: null, duracaoMin: 30, convidados: "" })).rejects.toThrow(/Conecte o seu Google/);
    await conectarComCodigo(db, adminId, "pessoa", "c", base);
    const r = await criarReuniao(db, adminId, { titulo: "X", quando: null, duracaoMin: 30, convidados: "" });
    expect(r.noGoogle).toBe(false);
    expect(r.avisoGoogle).toMatch(/não está conectado/);
    await expect(criarReuniao(db, adminId, { titulo: "X", quando: null, duracaoMin: 30, convidados: "isso-nao-e-email" })).rejects.toThrow(/inválido/);
  });

  it("agenda integrada: cria, atualiza quando muda e apaga no Google; no modo só do painel não manda nada", async () => {
    await conectarComCodigo(db, adminId, "syn", "c", base);
    const inicio = new Date(Date.now() + 86_400_000);
    const id = await criarTarefa(db, adminId, { tipo: "ligacao", titulo: "Ligar Alfa", inicio, fim: null });
    expect((await sincronizarAgendaGoogle(db)).enviadas).toBe(0); // modo "só do painel" (padrão)

    await salvarModoAgenda(db, null, "google");
    expect((await sincronizarAgendaGoogle(db)).enviadas).toBe(1);
    expect((await sincronizarAgendaGoogle(db)).enviadas).toBe(0); // nada mudou
    const [t] = await db.select().from(crmTarefas).where(eq(crmTarefas.id, id));
    expect(t.googleEventoId).toMatch(/^ev-/);

    await moverTarefa(db, null, id, new Date(inicio.getTime() + 3_600_000), null);
    expect((await sincronizarAgendaGoogle(db)).enviadas).toBe(1);
    expect(pedidos.some((p) => p.metodo === "PATCH" && p.url.includes(t.googleEventoId!))).toBe(true);

    await excluirTarefa(db, null, id);
    expect(pedidos.some((p) => p.metodo === "DELETE" && p.url.includes(t.googleEventoId!))).toBe(true);
  });

  it("cancelar reunião: sai do painel e do Google (com aviso aos convidados)", async () => {
    await conectarComCodigo(db, adminId, "pessoa", "c", base);
    await conectarComCodigo(db, adminId, "syn", "c", base);
    const r = await criarReuniao(db, adminId, { titulo: "Demo", quando: "2030-01-10T14:00", duracaoMin: 30, convidados: "a@b.com" });
    const c = await cancelarReuniao(db, adminId, r.tarefaId);
    expect(c.avisoGoogle).toBeNull();
    expect(pedidos.some((p) => p.metodo === "DELETE" && p.url.includes("sendUpdates=all"))).toBe(true);
    expect(await db.select().from(crmTarefas).where(eq(crmTarefas.id, r.tarefaId))).toHaveLength(0);
  });

  it("apagar leads: some o lead, a linha do tempo e as tarefas (e o evento no Google)", async () => {
    await conectarComCodigo(db, adminId, "syn", "c", base);
    await salvarModoAgenda(db, null, "google");
    const a = await criarContato(db, null, { empresa: "Alfa" });
    const b = await criarContato(db, null, { empresa: "Beta" });
    await registrarInteracao(db, null, a, { tipo: "ligacao", resultado: "nao_atendeu", proximoPasso: "2030-01-01T09:00" });
    await sincronizarAgendaGoogle(db, new Date("2029-12-31T12:00:00Z"));
    expect(await apagarLeads(db, adminId, [a])).toBe(1);
    expect(await db.select().from(crmContatos).where(eq(crmContatos.id, a))).toHaveLength(0);
    expect(await db.select().from(crmTarefas).where(eq(crmTarefas.contatoId, a))).toHaveLength(0);
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(true);
    expect(await db.select().from(crmContatos).where(eq(crmContatos.id, b))).toHaveLength(1);
    await expect(apagarLeads(db, adminId, [a])).rejects.toThrow(/não existem/);
  });

  it("chamar sócio: só quem foi chamado vê, e some depois de visto", () => {
    chamarParaReuniao({ id: "ch1", deId: "m", deNome: "Matheus", para: ["breno"], titulo: "Demo", link: "https://meet.google.com/x", quando: new Date().toISOString() });
    expect(chamadosPendentes("breno").map((c) => c.id)).toContain("ch1");
    expect(chamadosPendentes("outro").map((c) => c.id)).not.toContain("ch1");
    marcarChamadoVisto("ch1", "breno");
    expect(chamadosPendentes("breno").map((c) => c.id)).not.toContain("ch1");
  });
});
