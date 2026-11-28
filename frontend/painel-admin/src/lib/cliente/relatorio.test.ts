import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { contatos, conversas, followupsIa, mensagens, respostasIa } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import { relatorioCompleto } from "./relatorio";

let db: Db;
let alfa: string;
let beta: string;
const P = { nome: "personalizado", de: "2026-11-10", ate: "2026-11-10", rotulo: "10/11" };
// 10/11/2026 (terça) às 10h de Brasília = 13h UTC
const as = (min: number, seg = 0) => new Date(Date.UTC(2026, 10, 10, 13, min, seg));

async function conversaCom(clinicaId: string, msgs: { origem: "paciente" | "ia" | "humano"; em: Date; respondeA?: number }[]) {
  const [c] = await db.insert(contatos).values({ clinicaId, telefone: `55119${Math.floor(Math.random() * 1e8)}`, nome: "X", criadoEm: as(0) }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId, contatoId: c.id }).returning();
  const ids: string[] = [];
  for (const m of msgs) {
    const [x] = await db
      .insert(mensagens)
      .values({ clinicaId, conversaId: cv.id, direcao: m.origem === "paciente" ? "entrada" : "saida", origem: m.origem, texto: "oi", criadaEm: m.em })
      .returning();
    ids.push(x.id);
    if (m.respondeA !== undefined) {
      await db.insert(respostasIa).values({ mensagemId: ids[m.respondeA], clinicaId, conversaId: cv.id, status: "respondida", respostaMensagemId: x.id, criadoEm: m.em });
    }
  }
  return cv.id;
}

beforeEach(async () => {
  db = await criarDbTeste();
  alfa = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  beta = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
});

describe("relatório completo do cliente", () => {
  it("conta o que a IA e a equipe fizeram, compara os tempos e não mistura clínicas", async () => {
    // a IA responde em 10, 20 e 30 s (mediana 20 s)
    for (const s of [10, 20, 30]) {
      await conversaCom(alfa, [
        { origem: "paciente", em: as(0) },
        { origem: "ia", em: as(0, s), respondeA: 0 },
      ]);
    }
    // a equipe responde em 5, 10 e 15 min (mediana 10 min = 600 s); duas mensagens seguidas contam da 1ª
    for (const min of [5, 10, 15]) {
      await conversaCom(alfa, [
        { origem: "paciente", em: as(20) },
        { origem: "paciente", em: as(21) },
        { origem: "humano", em: as(20 + min) },
      ]);
    }
    const cv = await conversaCom(alfa, [{ origem: "paciente", em: as(40) }, { origem: "ia", em: as(40, 5), respondeA: 0 }, { origem: "paciente", em: as(50) }]);
    await db.insert(followupsIa).values({ conversaId: cv, clinicaId: alfa, status: "enviado", criadoEm: as(45) });
    await conversaCom(beta, [{ origem: "paciente", em: as(1) }]);

    const r = await relatorioCompleto(db, alfa, P);
    expect(r).toMatchObject({ recebidas: 11, daIa: 4, daEquipe: 3, conversas: 7, conversasComEquipe: 3, soIa: 4, followups: { enviados: 1, responderam: 1 } });
    expect(r.tempoIa).toEqual({ mediana: 15, n: 4 });
    expect(r.tempoEquipe).toEqual({ mediana: 600, n: 3 });
    expect(r.vezesMaisRapida).toBe(40);
    expect(r.porHora[10]).toBe(11);
    expect(r.porSemana[2]).toBe(11);
    // sem horário cadastrado, terça às 10h não é "fora do horário"
    expect(r.foraDoHorario).toBe(0);
  });

  it("com poucos casos não compara (nada de número inventado)", async () => {
    await conversaCom(alfa, [{ origem: "paciente", em: as(0) }, { origem: "ia", em: as(0, 8), respondeA: 0 }]);
    const r = await relatorioCompleto(db, alfa, P);
    expect(r.vezesMaisRapida).toBeNull();
    expect(r.variacaoTempoIa).toBeNull();
    expect(r.tempoIa).toEqual({ mediana: 8, n: 1 });
  });
});
