import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicas, custosIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { criarLancamento } from "./financeiro";
import { iaPorCliente } from "./financeiro-clinica";
import { lancamentosDoPeriodo, previsaoFinanceira } from "./previsao";

describe("previsão do mês e lançamentos do período", () => {
  it("receita = mensalidades dos ativos; custos fixos = despesas que repetem (valor mais recente)", async () => {
    const db = await criarDbTeste();
    const a = await criarClinica(db, null, { nome: "Alfa", nicho: "estetica" });
    await db.update(clinicas).set({ status: "ativa", mensalidadeCentavos: 50_000 }).where(eq(clinicas.id, a));
    const agora = new Date("2026-11-20T15:00:00Z");
    await criarLancamento(db, null, { tipo: "despesa", categoria: "servidor", descricao: "Hostinger", valorReais: "40", data: "2026-10-05", recorrente: true });
    await criarLancamento(db, null, { tipo: "despesa", categoria: "servidor", descricao: "Hostinger", valorReais: "49,90", data: "2026-11-05", recorrente: true });
    await criarLancamento(db, null, { tipo: "despesa", categoria: "servidor", descricao: "Uma vez só", valorReais: "100", data: "2026-11-06" });
    const p = await previsaoFinanceira(db, agora);
    expect(p).toMatchObject({ receitaMes: 50_000, fixasMes: 4_990, iaMes: 0, lucroMes: 45_010 });
    expect(p.itensFixos).toHaveLength(1);

    await db.insert(custosIa).values({ clinicaId: a, centavos: 7, criadoEm: new Date("2026-11-20T13:00:00Z") });
    const itens = await lancamentosDoPeriodo(db, { de: "2026-11-01", ate: "2026-11-30" });
    expect(itens.map((i) => i.descricao)).toEqual(["IA (automático, todas as respostas do dia)", "Uma vez só", "Hostinger"]);
    expect((await iaPorCliente(db, agora)).get(a)).toEqual({ hoje: 7, mes: 7, ano: 7, total: 7 });
  });
});
