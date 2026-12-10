import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicas, contatos, conversas, mensagens, respostasIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { conferirLimite, lerConfigLimites, limitesDoCliente, PADRAO_LIMITES, preencher, registrarLimite, salvarConfigLimites, salvarLimitesDoCliente, usoDeHoje } from "./limites-plano";

// sexta, 04/12/2026, 10:00 em Brasília
const AGORA = new Date("2026-12-04T13:00:00Z");
let db: Db;
let cli: string;

async function pessoa(respostas: number, em = AGORA) {
  const [ct] = await db.insert(contatos).values({ clinicaId: cli, telefone: `55119${Math.floor(1e7 + Math.random() * 8e7)}` }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId: cli, contatoId: ct.id }).returning();
  for (let i = 0; i < respostas; i++) {
    const [m] = await db.insert(mensagens).values({ clinicaId: cli, conversaId: cv.id, direcao: "entrada", origem: "paciente", texto: "oi", criadaEm: em }).returning();
    await db.insert(respostasIa).values({ mensagemId: m.id, clinicaId: cli, conversaId: cv.id, status: "respondida", criadoEm: em });
  }
  return { contato: ct.id, conversa: cv.id };
}
const plano = (p: string | null) => db.update(clinicas).set({ plano: p }).where(eq(clinicas.id, cli));

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
});

describe("limites dos planos", () => {
  it("padrão: START 10 pessoas × 20 respostas, PRO 25 × 30, ELITE e sem plano sem limite", async () => {
    await plano("SYN START");
    expect(await limitesDoCliente(db, cli)).toMatchObject({ contatosDia: 10, respostasPorContato: 20, semLimite: false });
    await plano("SYN PRO");
    expect(await limitesDoCliente(db, cli)).toMatchObject({ contatosDia: 25, respostasPorContato: 30 });
    await plano("SYN ELITE");
    expect((await limitesDoCliente(db, cli)).semLimite).toBe(true);
    await plano(null);
    expect((await limitesDoCliente(db, cli)).semLimite).toBe(true);
  });

  it("quem já foi atendido hoje continua até o limite de respostas dele", async () => {
    await plano("SYN START");
    const a = await pessoa(19);
    expect(await conferirLimite(db, cli, a.contato, AGORA)).toBeNull();
    const b = await pessoa(20);
    expect(await conferirLimite(db, cli, b.contato, AGORA)).toMatchObject({ motivo: "respostas", usados: 20, limite: 20, recadoJaFoi: false });
  });

  it("pessoa nova só entra se houver vaga; a de ontem não conta", async () => {
    await plano("SYN START");
    for (let i = 0; i < 9; i++) await pessoa(1);
    await pessoa(3, new Date("2026-12-04T02:00:00Z")); // 23:00 de ontem em Brasília
    const nova = await pessoa(0);
    expect(await conferirLimite(db, cli, nova.contato, AGORA)).toBeNull();
    await pessoa(1);
    expect(await conferirLimite(db, cli, nova.contato, AGORA)).toMatchObject({ motivo: "pessoas", usados: 10, limite: 10 });
    expect((await usoDeHoje(db, cli, AGORA)).pessoas).toBe(10);
  });

  it("o recado sai uma vez por pessoa por dia", async () => {
    await plano("SYN START");
    const b = await pessoa(20);
    const l = (await conferirLimite(db, cli, b.contato, AGORA))!;
    await registrarLimite(db, { clinicaId: cli, conversaId: b.conversa }, l);
    expect((await conferirLimite(db, cli, b.contato, AGORA))?.recadoJaFoi).toBe(true);
    expect((await usoDeHoje(db, cli, AGORA)).barradas).toBe(1);
  });

  it("edita os números do plano e o ajuste de um cliente vale por cima", async () => {
    await plano("SYN START");
    const c = await lerConfigLimites(db);
    await salvarConfigLimites(db, null, { ...c, planos: { ...c.planos, start: { contatosDia: 2, respostasPorContato: 5 } }, recado: "Já já a equipe responde." });
    expect(await limitesDoCliente(db, cli)).toMatchObject({ contatosDia: 2, respostasPorContato: 5, recado: "Já já a equipe responde.", ajustado: false });
    await salvarLimitesDoCliente(db, null, cli, { contatosDia: 50, respostasPorContato: null, recado: "Recado da Alfa" });
    expect(await limitesDoCliente(db, cli)).toMatchObject({ contatosDia: 50, respostasPorContato: 5, recado: "Recado da Alfa", ajustado: true });
    await salvarLimitesDoCliente(db, null, cli, {});
    expect((await limitesDoCliente(db, cli)).ajustado).toBe(false);
  });

  it("teste grátis tem limite próprio, separado do ELITE", async () => {
    await plano("SYN TESTE GRÁTIS");
    expect((await limitesDoCliente(db, cli)).semLimite).toBe(true);
    const c = await lerConfigLimites(db);
    await salvarConfigLimites(db, null, { ...c, teste: { contatosDia: 5, respostasPorContato: 10 } });
    expect(await limitesDoCliente(db, cli)).toMatchObject({ contatosDia: 5, respostasPorContato: 10 });
    await plano("SYN ELITE");
    expect((await limitesDoCliente(db, cli)).semLimite).toBe(true);
  });

  it("recusa número inválido e texto vazio", async () => {
    const c = await lerConfigLimites(db);
    await expect(salvarConfigLimites(db, null, { ...c, planos: { ...c.planos, pro: { contatosDia: -1, respostasPorContato: 1 } } })).rejects.toThrow(/SYN PRO/);
    await expect(salvarConfigLimites(db, null, { ...c, recado: " " })).rejects.toThrow(/recado/);
    await expect(salvarConfigLimites(db, null, { ...c, avisarEm: 100 })).rejects.toThrow(/99%/);
    expect(await lerConfigLimites(db)).toEqual(PADRAO_LIMITES);
  });

  it("preenche os campos do texto", () => {
    expect(preencher("{cliente}: {usados} de {limite} {x}", { cliente: "Alfa", usados: 8, limite: 10 })).toBe("Alfa: 8 de 10 {x}");
  });
});
