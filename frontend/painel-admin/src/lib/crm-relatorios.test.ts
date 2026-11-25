import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { admins } from "@/db/schema";
import { criarContato, moverEtapa } from "./crm";
import { registrarInteracao } from "./crm-interacoes";
import { periodoPronto, relatorio } from "./crm-relatorios";
import { dataParaDia } from "./agenda-datas";

describe("Operação etapa 7 (Relatórios)", () => {
  it("períodos prontos", () => {
    expect(periodoPronto("semana", "2026-11-25")).toMatchObject({ de: "2026-11-23", ate: "2026-11-25" });
    expect(periodoPronto("mes", "2026-11-25")).toMatchObject({ de: "2026-11-01", ate: "2026-11-25" });
    expect(periodoPronto("30dias", "2026-11-25")).toMatchObject({ de: "2026-10-27" });
    expect(periodoPronto("personalizado", "2026-11-25", "2026-11-20", "2026-11-10")).toMatchObject({ de: "2026-11-10", ate: "2026-11-20" });
    expect(periodoPronto("lixo", "2026-11-25").nome).toBe("semana");
  });

  it("conta contatos, respostas, reuniões, fechados e perdidos, no geral e por pessoa", async () => {
    const db = await criarDbTeste();
    const base = { senhaHash: "x", totpSegredoCifrado: "x" };
    const [m] = await db.insert(admins).values({ ...base, nome: "Matheus", email: "m@x.dev" }).returning();
    const [b] = await db.insert(admins).values({ ...base, nome: "Breno", email: "b@x.dev" }).returning();
    const a = await criarContato(db, m.id, { empresa: "Alfa", valorMensal: "497" });
    const c = await criarContato(db, b.id, { empresa: "Beta", motivoPerda: "Achou caro" });
    const passo = "2030-01-01T09:00";
    await registrarInteracao(db, m.id, a, { tipo: "whatsapp", resultado: "sem_resposta", proximoPasso: passo });
    await registrarInteracao(db, m.id, a, { tipo: "ligacao", resultado: "agendou", proximoPasso: passo });
    await registrarInteracao(db, b.id, c, { tipo: "dm_instagram", resultado: "respondeu", proximoPasso: passo });
    await moverEtapa(db, m.id, a, "fechado");
    await moverEtapa(db, b.id, c, "perdido");

    const hoje = dataParaDia(new Date());
    const p = periodoPronto("semana", hoje);
    const r = await relatorio(db, p);
    expect(r.totais).toMatchObject({ contatos: 3, respostas: 2, taxaResposta: 67, reunioes: 1, novos: 2, fechados: 1, perdidos: 1, valorFechadoCentavos: 49700 });
    expect(r.porCanal.map((x) => x.tipo).sort()).toEqual(["dm_instagram", "ligacao", "whatsapp"]);
    expect(r.porPessoa.find((x) => x.nome === "Matheus")).toMatchObject({ contatos: 2, reunioes: 1, fechados: 1 });
    expect(r.porDia.at(-1)!.n).toBe(3);
    expect(r.motivosPerda).toEqual([{ motivo: "Achou caro", n: 1 }]);
    expect(r.funil.find((f) => f.etapa === "fechado")!.n).toBe(1);

    const soBreno = await relatorio(db, p, b.id);
    expect(soBreno.totais).toMatchObject({ contatos: 1, respostas: 1, novos: 1, fechados: 0, perdidos: 1 });

    // lead que fechou e voltou não conta como fechado
    await moverEtapa(db, m.id, a, "negociacao");
    expect((await relatorio(db, p)).totais.fechados).toBe(0);
  });
});
