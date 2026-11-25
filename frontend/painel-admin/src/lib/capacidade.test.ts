import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaWhatsapp, contatos, conversas, mensagens } from "@/db/schema";
import { calcularCapacidade } from "./capacidade";
import { criarClinica } from "./clinicas";
import { criarLancamento } from "./financeiro";
import type { UsoServidor } from "./integracoes/easypanel";

const servico = (servico: string, memMb: number, cpuPct: number) => ({
  projeto: "agenciadeia", servico, nome: servico, explicacao: "", cpuPct, memMb, memPct: 0, discoMb: null, tipo: "Aplicativo", rodando: true, link: null,
});

describe("capacidade do servidor", () => {
  it("memória por cliente, quantos cabem, parte de cada um e custo por cliente", async () => {
    const db = await criarDbTeste();
    const a = await criarClinica(db, null, { nome: "Alfa", nicho: "estetica" });
    const b = await criarClinica(db, null, { nome: "Beta", nicho: "estetica" });
    for (const id of [a, b]) await db.update(clinicaWhatsapp).set({ instancia: `syn-${id.slice(0, 4)}`, status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, id));
    // Alfa recebeu 3 mensagens na última hora; Beta, 1
    for (const [id, n] of [[a, 3], [b, 1]] as const) {
      const [ct] = await db.insert(contatos).values({ clinicaId: id, telefone: `55119${n}0000000` }).returning();
      const [cv] = await db.insert(conversas).values({ clinicaId: id, contatoId: ct.id }).returning();
      for (let i = 0; i < n; i++) await db.insert(mensagens).values({ clinicaId: id, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi" });
    }
    await criarLancamento(db, null, { tipo: "despesa", categoria: "servidor", descricao: "Hostinger KVM 1", valorReais: "60", data: new Date().toISOString().slice(0, 10), recorrente: true });
    const uso: UsoServidor = {
      maquina: { nucleos: 1, cpuPct: 30, memTotalMb: 4096, memUsadaMb: 2000, memPct: 49, discoTotalGb: 50, discoUsadoGb: 10, discoPct: 20, ligadoHaSeg: 100 },
      servicos: [servico("evolution-api", 420, 10), servico("syn-central", 300, 10), servico("n8n", 400, 5)],
    };
    const c = await calcularCapacidade(db, uso);
    expect(c.mbPorCliente).toBe(100); // (420 − 220) ÷ 2
    expect(c.plano?.nome).toBe("KVM 1");
    expect(c.cabemMais).toBe(Math.floor((4096 * 0.85 - 2000) / 100)); // 14
    expect(c.custoPorCliente).toBe(3000);
    const alfa = c.clientes.find((x) => x.nome === "Alfa")!;
    expect(alfa.parcela).toBeCloseTo(0.75);
    expect(alfa.cpuPct).toBe(15); // 75% de (10 + 10)
    expect(c.porPlano.find((p) => p.nome === "KVM 2")!.cabem).toBeGreaterThan(c.cabemMais);
  });

  it("sem Easypanel: não inventa capacidade", async () => {
    const db = await criarDbTeste();
    const c = await calcularCapacidade(db, null);
    expect(c).toMatchObject({ medido: false, cabemMais: 0, plano: null });
  });
});
