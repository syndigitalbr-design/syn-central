import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, contatos, conversas, enviosIa, eventos } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { agendarLembrete } from "./agenda-contato";
import { apagarDaAgenda, conferirHorariosNoGoogle, criarNaAgenda, eventosDoCliente, mudarNaAgenda, type GoogleDoPainel } from "./agenda-cliente";
import type { EventoDaAgenda } from "./integracoes/google";

// quinta 03/12/2026, 10:00 em Brasília
const agora = new Date("2026-12-03T13:00:00Z");
const INICIO = new Date("2026-12-05T12:00:00Z"); // sábado 09:00

const ev = (id: string, inicio: Date, titulo = "Limpeza — Maria Souza"): EventoDaAgenda => ({
  id,
  titulo,
  descricao: "",
  inicio,
  fim: new Date(inicio.getTime() + 3600_000),
  diaInteiro: false,
  link: null,
});

/** Google de mentira em memória: guarda os eventos e anota as chamadas. */
function googleEmMemoria(iniciais: EventoDaAgenda[] = []) {
  const lista = new Map(iniciais.map((e) => [e.id, e]));
  const chamadas: string[] = [];
  let fora = false;
  const g: GoogleDoPainel = {
    listar: async () => [...lista.values()],
    ler: async (_db, _c, id) => {
      if (fora) throw new Error("Google fora do ar");
      return lista.get(id) ?? null;
    },
    criar: async (_db, _c, e) => {
      const id = `novo-${lista.size + 1}`;
      lista.set(id, { ...ev(id, e.inicio, e.titulo), fim: e.fim, descricao: e.descricao });
      chamadas.push(`criar ${e.titulo}`);
      return id;
    },
    mudar: async (_db, _c, id, e) => {
      const x = lista.get(id)!;
      lista.set(id, { ...x, inicio: e.inicio, fim: e.fim, titulo: e.titulo ?? x.titulo });
      chamadas.push(`mudar ${id}`);
    },
    apagar: async (_db, _c, id) => {
      lista.delete(id);
      chamadas.push(`apagar ${id}`);
    },
  };
  return { g, lista, chamadas, cair: () => (fora = true) };
}

async function montar() {
  const db = await criarDbTeste();
  const clinicaId = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
  await db.update(clinicaIa).set({ agendaCalendario: "agenda@x" }).where(eq(clinicaIa.clinicaId, clinicaId));
  const [contato] = await db.insert(contatos).values({ clinicaId, telefone: "5511999990000", nome: "Maria Souza" }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId, contatoId: contato.id }).returning();
  const lembreteId = await agendarLembrete(db, { clinicaId, conversaId: cv.id, inicio: INICIO, servico: "Limpeza", nome: "Maria Souza", empresa: "Sorriso", agora });
  const [registro] = await db
    .insert(eventos)
    .values({ clinicaId, conversaId: cv.id, tipo: "agendamento", dados: { servico: "Limpeza", inicio: INICIO.toISOString(), googleEvento: "g-1", lembreteId } })
    .returning();
  const dados = async () => (await db.select().from(eventos).where(eq(eventos.id, registro.id)))[0].dados as Record<string, unknown>;
  const statusLembrete = async (id: unknown) => (await db.select().from(enviosIa).where(eq(enviosIa.id, String(id))))[0]?.status;
  return { db, clinicaId, contato, lembreteId, dados, statusLembrete };
}

describe("agenda do cliente no painel (03/12/2026)", () => {
  it("eventosDoCliente marca os horários da IA com o contato", async () => {
    const m = await montar();
    const { g } = googleEmMemoria([ev("g-1", INICIO), ev("g-2", INICIO, "Dentista do dono")]);
    const r = await eventosDoCliente(m.db, m.clinicaId, agora, new Date("2026-12-10T00:00:00Z"), g);
    expect(r.conta).toEqual({ dono: "syn", calendario: "agenda@x" });
    expect(r.eventos.find((e) => e.id === "g-1")?.ia).toEqual({ contato: "Maria Souza", servico: "Limpeza" });
    expect(r.eventos.find((e) => e.id === "g-2")?.ia).toBeNull();
  });

  it("sem agenda ligada: sem conta e sem eventos", async () => {
    const m = await montar();
    await m.db.update(clinicaIa).set({ agendaCalendario: "" }).where(eq(clinicaIa.clinicaId, m.clinicaId));
    const r = await eventosDoCliente(m.db, m.clinicaId, agora, agora, googleEmMemoria().g);
    expect(r).toEqual({ conta: null, eventos: [] });
    await expect(criarNaAgenda(m.db, m.clinicaId, { titulo: "x", descricao: "", inicio: agora, fim: new Date(agora.getTime() + 60_000) }, googleEmMemoria().g)).rejects.toThrow(/não está conectado/);
  });

  it("apagado direto no Google → horário cancelado e lembrete fora da fila", async () => {
    const m = await montar();
    const { g } = googleEmMemoria([]);
    await conferirHorariosNoGoogle(m.db, m.clinicaId, m.contato.id, agora, g);
    const d = await m.dados();
    expect(d.cancelado).toBe(true);
    expect(d.motivoCancelamento).toMatch(/apagado direto na agenda/);
    expect(await m.statusLembrete(m.lembreteId)).toBe("cancelada");
  });

  it("movido direto no Google → registro e lembrete no horário novo", async () => {
    const m = await montar();
    const novo = new Date("2026-12-07T17:00:00Z"); // segunda 14:00
    const { g } = googleEmMemoria([ev("g-1", novo)]);
    await conferirHorariosNoGoogle(m.db, m.clinicaId, m.contato.id, agora, g);
    const d = await m.dados();
    expect(d.inicio).toBe(novo.toISOString());
    expect(d.remarcadoDe).toBe(INICIO.toISOString());
    expect(await m.statusLembrete(m.lembreteId)).toBe("cancelada");
    expect(d.lembreteId).not.toBe(m.lembreteId);
    expect(await m.statusLembrete(d.lembreteId)).toBe("pendente");
  });

  it("Google fora do ar → nada muda", async () => {
    const m = await montar();
    const x = googleEmMemoria([]);
    x.cair();
    await conferirHorariosNoGoogle(m.db, m.clinicaId, m.contato.id, agora, x.g);
    const d = await m.dados();
    expect(d.cancelado).toBeUndefined();
    expect(await m.statusLembrete(m.lembreteId)).toBe("pendente");
  });

  it("pelo calendário do painel: mover e apagar um horário da IA acompanham no registro", async () => {
    const m = await montar();
    const x = googleEmMemoria([ev("g-1", INICIO)]);
    const novo = new Date("2026-12-08T13:00:00Z");
    await mudarNaAgenda(m.db, m.clinicaId, "g-1", { inicio: novo, fim: new Date(novo.getTime() + 3600_000) }, agora, x.g);
    expect((await m.dados()).inicio).toBe(novo.toISOString());
    await apagarDaAgenda(m.db, m.clinicaId, "g-1", agora, x.g);
    expect((await m.dados()).cancelado).toBe(true);
    expect(x.chamadas).toEqual(["mudar g-1", "apagar g-1"]);
  });

  it("criar valida título e horário", async () => {
    const m = await montar();
    const { g, chamadas } = googleEmMemoria();
    const fim = new Date(agora.getTime() + 3600_000);
    await expect(criarNaAgenda(m.db, m.clinicaId, { titulo: " ", descricao: "", inicio: agora, fim }, g)).rejects.toThrow(/título/);
    await expect(criarNaAgenda(m.db, m.clinicaId, { titulo: "Bloqueio", descricao: "", inicio: fim, fim: agora }, g)).rejects.toThrow(/termina/);
    expect(await criarNaAgenda(m.db, m.clinicaId, { titulo: "Bloqueio", descricao: "", inicio: agora, fim }, g)).toBe("novo-1");
    expect(chamadas).toEqual(["criar Bloqueio"]);
  });
});
