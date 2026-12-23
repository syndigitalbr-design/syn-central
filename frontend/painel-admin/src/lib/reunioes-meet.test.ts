import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { admins, crmTarefas, googleContas } from "@/db/schema";
import { salvarChave } from "./integracoes/chaves";
import { _trocarFetchGoogle } from "./integracoes/google";
import { cifrar } from "./seguranca/cripto";
import { duracaoMin, mudarDuracaoReuniao, totaisDeHoras } from "./reunioes";
import { codigoMeet, comContagem, contarReunioesMeet, lerContagens } from "./reunioes-meet";

type Sessao = [string, string | null];
type Pessoa = { id?: string; nome: string; sessoes: Sessao[] };
let db: Db;
let socio: string;
/** O que o Google "sabe": chamadas da sala, com quem entrou. */
let chamadas: { fim: string | null; pessoas: Pessoa[] }[];
let outrasChamadas: boolean;
let quebrado: boolean;
const h = (hora: string) => `2026-12-23T${hora}:00Z`;

beforeEach(async () => {
  db = await criarDbTeste();
  chamadas = [];
  outrasChamadas = true;
  quebrado = false;
  const [a] = await db.insert(admins).values({ nome: "Matheus", email: "m@x.dev", senhaHash: "x", totpSegredoCifrado: "x" }).returning();
  const [b] = await db.insert(admins).values({ nome: "Breno", email: "b@x.dev", senhaHash: "x", totpSegredoCifrado: "x" }).returning();
  socio = a.id;
  await salvarChave(db, null, "GOOGLE_CLIENT_ID", "id.apps.googleusercontent.com");
  await salvarChave(db, null, "GOOGLE_CLIENT_SECRET", "segredo");
  for (const [dono, email] of [[a.id, "m@g.com"], [b.id, "b@g.com"]]) await db.insert(googleContas).values({ dono, email, nome: email, refreshTokenCifrado: cifrar(email) });
  _trocarFetchGoogle(async (entrada, init) => {
    const url = decodeURIComponent(String(entrada));
    const json = (j: unknown, status = 200) => new Response(JSON.stringify(j), { status, headers: { "content-type": "application/json" } });
    if (url.includes("oauth2.googleapis.com/token")) return json({ access_token: String(init?.body).includes("m%40g.com") ? "m" : "b", expires_in: 3600 });
    const quem = (init?.headers as Record<string, string>).authorization;
    if (url.includes("userinfo")) return json({ sub: quem === "Bearer m" ? "111" : "222" });
    if (quebrado) return json({ error: { message: "caiu" } }, 500);
    let m = /conferenceRecords\/c(\d+)\/participants\/p(\d+)\/participantSessions/.exec(url);
    if (m) return json({ participantSessions: chamadas[+m[1]].pessoas[+m[2]].sessoes.map(([startTime, endTime]) => ({ startTime, ...(endTime ? { endTime } : {}) })) });
    m = /conferenceRecords\/c(\d+)\/participants/.exec(url);
    if (m) return json({ participants: chamadas[+m[1]].pessoas.map((p, i) => ({ name: `conferenceRecords/c${m![1]}/participants/p${i}`, ...(p.id ? { signedinUser: { user: `users/${p.id}`, displayName: p.nome } } : { anonymousUser: { displayName: p.nome } }) })) });
    if (url.includes("filter=")) {
      expect(url).toContain('space.meeting_code = "abc-defg-hij"');
      return json({ conferenceRecords: chamadas.map((c, i) => ({ name: `conferenceRecords/c${i}`, ...(c.fim ? { endTime: c.fim } : {}) })) });
    }
    return json(outrasChamadas ? { conferenceRecords: [{ name: "conferenceRecords/x" }] } : {});
  });
});
afterEach(() => {
  _trocarFetchGoogle((...a) => fetch(...a));
  vi.restoreAllMocks();
});

const marcar = async (link: string | null = "https://meet.google.com/abc-defg-hij") =>
  (await db.insert(crmTarefas).values({ tipo: "reuniao", titulo: "Demo", inicio: new Date(h("14:00")), fim: new Date(h("14:30")), localOuLink: link, usuarioId: socio }).returning())[0].id;
const ler = async (id: string) => (await db.select().from(crmTarefas).where(eq(crmTarefas.id, id)))[0];
const situacao = async (id: string) => (await lerContagens(db, [id])).get(id);

describe("horas de reunião contadas pelo Google Meet", () => {
  it("começa quando a equipe entra e para quando a equipe sai (o cliente esperar sozinho não conta)", async () => {
    const id = await marcar();
    const avisar = vi.fn();
    const cliente: Pessoa = { id: "999", nome: "Cliente", sessoes: [[h("13:55"), null]] };
    chamadas = [{ fim: null, pessoas: [cliente, { id: "111", nome: "Matheus", sessoes: [[h("14:04"), null]] }] }];
    await contarReunioesMeet(db, new Date(h("14:10")), avisar);
    const c = await situacao(id);
    expect(c).toMatchObject({ entrou: new Date(h("14:04")).toISOString(), andamento: true, minutos: 6 });
    expect(avisar).toHaveBeenCalledTimes(1);
    // na tela o relógio continua entre uma leitura e outra; a tarefa ainda não mudou
    expect(duracaoMin(comContagem(await ler(id), c, new Date(h("14:12"))))).toBe(8);
    expect((await ler(id)).concluida).toBe(false);

    // Matheus sai 14:50 (Breno ficou das 14:20 às 15:02: não conta em dobro); o cliente continua na sala
    chamadas[0].pessoas[1].sessoes = [[h("14:04"), h("14:50")]];
    chamadas[0].pessoas.push({ id: "222", nome: "Breno", sessoes: [[h("14:20"), h("15:02")]] });
    await contarReunioesMeet(db, new Date(h("15:03")), avisar);
    expect(await ler(id)).toMatchObject({ inicio: new Date(h("14:04")), fim: new Date(h("15:02")), concluida: true });
    expect(await situacao(id)).toMatchObject({ andamento: false, saiu: new Date(h("15:02")).toISOString(), minutos: 58 });
    // ler de novo não muda nada
    await contarReunioesMeet(db, new Date(h("15:04")), avisar);
    expect(avisar).toHaveBeenCalledTimes(2);

    // voltaram para a sala: soma só o tempo dentro
    chamadas[0].fim = h("15:05");
    chamadas.push({ fim: h("15:40"), pessoas: [{ id: "111", nome: "Matheus", sessoes: [[h("15:30"), h("15:40")]] }] });
    await contarReunioesMeet(db, new Date(h("15:41")), avisar);
    expect(duracaoMin(await ler(id))).toBe(68);
    expect(await situacao(id)).toMatchObject({ saiu: new Date(h("15:40")).toISOString(), marcado: new Date(h("14:00")).toISOString() });
  });

  it("equipe sem login no Google: vale o tempo de quem esteve na sala", async () => {
    const id = await marcar();
    chamadas = [{ fim: h("14:40"), pessoas: [{ nome: "Math", sessoes: [[h("14:00"), h("14:40")]] }] }];
    await contarReunioesMeet(db, new Date(h("14:41")));
    expect(duracaoMin(await ler(id))).toBe(40);
  });

  it("ninguém entrou: conta zero; se o Google não mostra chamadas da conta, fica o previsto", async () => {
    const id = await marcar();
    outrasChamadas = false;
    await contarReunioesMeet(db, new Date(h("16:00")));
    expect((await situacao(id))!.ninguem).toBe(false);
    outrasChamadas = true;
    await contarReunioesMeet(db, new Date(h("16:11")));
    const c = await situacao(id);
    expect(c!.ninguem).toBe(true);
    expect(duracaoMin(comContagem(await ler(id), c))).toBe(0);
    expect(totaisDeHoras([comContagem(await ler(id), c)], new Date(h("17:00"))).mes).toBe(0);
  });

  it("duração mudada à mão manda, e o Google fora do ar não estraga nada", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await marcar();
    quebrado = true;
    expect((await contarReunioesMeet(db, new Date(h("14:10")))).mudaram).toBe(0);
    expect(duracaoMin(await ler(id))).toBe(30);
    quebrado = false;
    await mudarDuracaoReuniao(db, null, id, 90);
    chamadas = [{ fim: h("14:20"), pessoas: [{ id: "111", nome: "M", sessoes: [[h("14:00"), h("14:20")]] }] }];
    await contarReunioesMeet(db, new Date(h("14:21")));
    expect(duracaoMin(await ler(id))).toBe(90);
  });

  it("só olha salas do Meet; entrada muito antes do horário é teste de sala, não a reunião", async () => {
    expect([codigoMeet("https://meet.google.com/abc-defg-hij?authuser=0"), codigoMeet("na clínica"), codigoMeet(null)]).toEqual(["abc-defg-hij", null, null]);
    const semMeet = await marcar("na clínica");
    const id = await marcar();
    chamadas = [{ fim: h("10:05"), pessoas: [{ id: "111", nome: "M", sessoes: [[h("10:00"), h("10:05")]] }] }];
    await contarReunioesMeet(db, new Date(h("14:05")));
    expect((await situacao(id))!.entrou).toBeNull();
    expect(await situacao(semMeet)).toBeUndefined();
    expect((await ler(id)).inicio).toEqual(new Date(h("14:00")));
  });
});
