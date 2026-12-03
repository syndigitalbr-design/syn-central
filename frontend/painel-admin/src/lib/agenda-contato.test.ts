import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { contatos, conversas, enviosIa, eventos } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { salvarConfigAgenda } from "./agenda-config";
import {
  agendarLembrete,
  blocoHorariosDoContato,
  cancelarHorario,
  horariosDoContato,
  remarcarHorario,
  textoDoLembrete,
  type GoogleAgenda,
} from "./agenda-contato";
import { conversaOcupada } from "./carteiro-ia";
import { extrairSinais } from "./sinais-ia";

// quinta 03/12/2026, 10:00 em Brasília
const agora = new Date("2026-12-03T13:00:00Z");

async function montar() {
  const db = await criarDbTeste();
  const clinicaId = await criarClinica(db, null, {
    nome: "Sorriso",
    nicho: "odonto",
  });
  const [contato] = await db
    .insert(contatos)
    .values({ clinicaId, telefone: "5511999990000", nome: "Maria Souza" })
    .returning();
  const [cv] = await db
    .insert(conversas)
    .values({ clinicaId, contatoId: contato.id })
    .returning();
  const inicio = new Date("2026-12-05T12:00:00Z"); // sábado 09:00
  const lembreteId = await agendarLembrete(db, {
    clinicaId,
    conversaId: cv.id,
    inicio,
    servico: "Limpeza",
    nome: "Maria Souza",
    empresa: "Sorriso",
    agora,
  });
  const [ev] = await db
    .insert(eventos)
    .values({
      clinicaId,
      conversaId: cv.id,
      tipo: "agendamento",
      dados: {
        quando: "x",
        servico: "Limpeza",
        inicio: inicio.toISOString(),
        googleEvento: "g-1",
        lembreteId,
      },
    })
    .returning();
  const chamadas: string[] = [];
  const google: GoogleAgenda = {
    mover: async (_db, conta, id, e) =>
      void chamadas.push(
        `mover ${conta.calendario} ${id} ${e.inicio.toISOString()} ${e.fim.toISOString()}`,
      ),
    apagar: async (_db, conta, id) => void chamadas.push(`apagar ${conta.calendario} ${id}`),
  };
  const ctx = {
    clinicaId,
    contatoId: contato.id,
    conversaId: cv.id,
    conta: { dono: "syn", calendario: "agenda@x" },
    duracaoPadrao: 60,
    nome: "Maria Souza",
    empresa: "Sorriso",
    agora,
  };
  return { db, clinicaId, contato, cv, ev, lembreteId, chamadas, google, ctx };
}

describe("horários do contato: remarcar, cancelar e lembrete", () => {
  it("o lembrete entra na fila 24 h antes, com o texto certo, e não ocupa a conversa", async () => {
    const { db, lembreteId, cv } = await montar();
    const [l] = await db
      .select()
      .from(enviosIa)
      .where(eq(enviosIa.id, lembreteId!));
    expect(l.iniciarEm.toISOString()).toBe("2026-12-04T12:00:00.000Z");
    expect(l.texto).toBe(
      "Oi, Maria! Passando para lembrar do seu horário de Limpeza sáb 05/12 às 09:00 na Sorriso. Se precisar remarcar, é só responder aqui. 😊",
    );
    expect(l.mensagemId).toBeNull();
    // a IA continua respondendo normalmente: o lembrete de amanhã não "ocupa" a conversa
    expect(await conversaOcupada(db, cv.id)).toBe(false);
  });

  it("sem lembrete (0 h) ou em cima da hora: não agenda", async () => {
    const { db, clinicaId, cv } = await montar();
    expect(
      await agendarLembrete(db, {
        clinicaId,
        conversaId: cv.id,
        inicio: new Date(agora.getTime() + 3600_000 * 24.2),
        servico: "",
        nome: "",
        empresa: "",
        agora,
      }),
    ).toBeNull();
    await salvarConfigAgenda(db, null, clinicaId, { lembreteHoras: 0 });
    expect(
      await agendarLembrete(db, {
        clinicaId,
        conversaId: cv.id,
        inicio: new Date("2026-12-10T12:00:00Z"),
        servico: "",
        nome: "",
        empresa: "",
        agora,
      }),
    ).toBeNull();
  });

  it("a IA recebe a lista dos horários do contato", async () => {
    const { db, clinicaId, contato } = await montar();
    const lista = await horariosDoContato(db, clinicaId, contato.id, agora);
    expect(lista).toHaveLength(1);
    expect(blocoHorariosDoContato(lista)).toContain(
      "- sáb 05/12 às 09:00 · Limpeza",
    );
    expect(blocoHorariosDoContato([])).toBe("");
  });

  it("remarcar muda o Google (com a duração do serviço), troca o lembrete e guarda o histórico", async () => {
    const { db, clinicaId, ev, lembreteId, chamadas, google, ctx } =
      await montar();
    await salvarConfigAgenda(db, null, clinicaId, {
      servicos: [{ nome: "Limpeza", duracaoMin: 30 }],
    });
    const r = await remarcarHorario(
      db,
      ctx,
      { quando: "2026-12-07 14:00", servico: "" },
      google,
    );
    expect(r.ok).toBe(true);
    expect(chamadas).toEqual([
      "mover agenda@x g-1 2026-12-07T17:00:00.000Z 2026-12-07T17:30:00.000Z",
    ]);
    const [velho] = await db
      .select()
      .from(enviosIa)
      .where(eq(enviosIa.id, lembreteId!));
    expect(velho.status).toBe("cancelada");
    const [e] = await db.select().from(eventos).where(eq(eventos.id, ev.id));
    const d = e.dados as Record<string, string>;
    expect(d.inicio).toBe("2026-12-07T17:00:00.000Z");
    expect(d.remarcadoDe).toBe("2026-12-05T12:00:00.000Z");
    const [novo] = await db
      .select()
      .from(enviosIa)
      .where(eq(enviosIa.id, d.lembreteId));
    expect(novo.iniciarEm.toISOString()).toBe("2026-12-06T17:00:00.000Z");
    expect(novo.status).toBe("pendente");
  });

  it("cancelar apaga do Google, tira o lembrete e o horário some da lista", async () => {
    const { db, clinicaId, contato, lembreteId, chamadas, google, ctx } =
      await montar();
    const r = await cancelarHorario(db, ctx, "viagem", google);
    expect(r.ok).toBe(true);
    expect(chamadas).toEqual(["apagar agenda@x g-1"]);
    const [l] = await db
      .select()
      .from(enviosIa)
      .where(eq(enviosIa.id, lembreteId!));
    expect(l.status).toBe("cancelada");
    expect(await horariosDoContato(db, clinicaId, contato.id, agora)).toEqual(
      [],
    );
    // sem horário marcado, não há o que cancelar
    expect((await cancelarHorario(db, ctx, "", google)).ok).toBe(false);
  });

  it("as marcas REMARCADO e CANCELADO saem do texto e viram sinais", () => {
    const a = extrairSinais(
      "Prontinho, mudei para segunda!\n[[SYN:REMARCADO|2026-12-07 14:00|Limpeza]]",
    );
    expect(a.texto).toBe("Prontinho, mudei para segunda!");
    expect(a.remarcado).toEqual({
      quando: "2026-12-07 14:00",
      servico: "Limpeza",
    });
    const b = extrairSinais("Tudo bem, cancelei.\n[[SYN:CANCELADO|viagem]]");
    expect(b.texto).toBe("Tudo bem, cancelei.");
    expect(b.cancelado).toBe("viagem");
  });

  it("texto do lembrete: modelo próprio e contato sem nome", () => {
    const inicio = new Date("2026-12-05T12:00:00Z");
    expect(
      textoDoLembrete("Lembrete: {servico} {quando}", {
        nome: "Ana",
        servico: "Canal",
        inicio,
        empresa: "X",
      }),
    ).toBe("Lembrete: Canal sáb 05/12 às 09:00");
    expect(
      textoDoLembrete("", {
        nome: "5511999990000",
        servico: "",
        inicio,
        empresa: "Sorriso",
      }),
    ).toBe(
      "Oi! Passando para lembrar do seu horário sáb 05/12 às 09:00 na Sorriso. Se precisar remarcar, é só responder aqui. 😊",
    );
  });
});
