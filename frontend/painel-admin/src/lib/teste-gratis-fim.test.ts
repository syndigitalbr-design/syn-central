import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, contatos, conversas, mensagens, recursosControle } from "@/db/schema";
import { criarDbTeste } from "@/db/teste";
import { criarClinica } from "./clinicas";
import { ehDoSistema } from "./reservas-grupo-ia";
import { salvarTeste } from "./teste-gratis";
import { lerFimDoTeste, ligarFimDoTeste, rodarFimDosTestes, textoFimDoTeste } from "./teste-gratis-fim";

// o teste acaba em 31/12/2026 00:00 de Brasília
const FIM = new Date("2026-12-31T03:00:00Z").getTime();
const antes = (min: number) => new Date(FIM - min * 60_000);
let db: Db;
const enviar = vi.fn(async (_i: string, _p: string, _t: string): Promise<unknown> => "ok");
const modo = async (id: string) => (await db.select({ m: clinicaIa.modoResposta }).from(clinicaIa).where(eq(clinicaIa.clinicaId, id)))[0].m;

async function cliente(nome: string, jid: string) {
  const id = await criarClinica(db, null, { nome, nicho: "outro" });
  await db.update(clinicas).set({ plano: "SYN TESTE GRÁTIS" }).where(eq(clinicas.id, id));
  await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true }).where(eq(clinicaIa.clinicaId, id));
  await salvarTeste(db, null, id, 1, "00:00", new Date("2026-12-30T15:00:00Z"));
  for (const modelo of ["anotar", "reservas", "avisos"]) await db.insert(recursosControle).values({ tipo: "grupo_whatsapp", nome: `${modelo} ${jid}`, slug: `${jid}-${modelo}`, whatsappGrupoId: `${jid}-${modelo}@g.us`, config: { clinicaId: id, modelo, instancia: "syn-x" } });
  return id;
}
beforeEach(async () => {
  db = await criarDbTeste();
  enviar.mockReset().mockResolvedValue("ok");
});

describe("fim do teste grátis (30/12/2026)", () => {
  it("avisa nos dois grupos faltando 4, 3, 2 e 1 hora, uma vez cada; à meia-noite para e desliga a IA", async () => {
    const id = await cliente("Rock's Pizzaria", "r");
    for (let min = 300; min >= -90; min -= 5) await rodarFimDosTestes(db, enviar, antes(min));
    const de = (p: string) => enviar.mock.calls.filter((c) => c[1] === p).map((c) => c[2].match(/faltam? \d/)![0]);
    expect(de("r-anotar@g.us")).toEqual(["faltam 4", "faltam 3", "faltam 2", "falta 1"]);
    expect(de("r-reservas@g.us")).toEqual(["faltam 4", "faltam 3", "faltam 2", "falta 1"]);
    expect(enviar).toHaveBeenCalledTimes(8);
    expect(await modo(id)).toBe("desligado");
    // religou depois (fechou contrato): não desliga de novo
    await db.update(clinicaIa).set({ modoResposta: "ia" }).where(eq(clinicaIa.clinicaId, id));
    await rodarFimDosTestes(db, enviar, antes(-120));
    expect(await modo(id)).toBe("ia");
  });

  it("a IA fica ligada até o último minuto; trocou de plano: sem aviso e sem desligar", async () => {
    const id = await cliente("Rock's Pizzaria", "r");
    await rodarFimDosTestes(db, enviar, antes(1));
    expect(await modo(id)).toBe("ia");
    await db.update(clinicas).set({ plano: "SYN PRO" }).where(eq(clinicas.id, id));
    enviar.mockClear();
    await rodarFimDosTestes(db, enviar, antes(120));
    await rodarFimDosTestes(db, enviar, antes(-1));
    expect(enviar).not.toHaveBeenCalled();
    expect(await modo(id)).toBe("ia");
  });

  it("não mexe em outros clientes nem na SYN", async () => {
    const ids = [await cliente("SYN", "s"), await cliente("Clínica Alfa", "a")];
    await rodarFimDosTestes(db, enviar, antes(240));
    await rodarFimDosTestes(db, enviar, antes(-1));
    expect(enviar).not.toHaveBeenCalled();
    for (const id of ids) expect(await modo(id)).toBe("ia");
  });

  it("vale para os próximos testes também", async () => {
    const id = await cliente("Rock's Pizzaria", "r");
    await salvarTeste(db, null, id, 1, "00:00", new Date("2027-01-05T15:00:00Z"));
    const fim = new Date("2027-01-06T03:00:00Z").getTime();
    await rodarFimDosTestes(db, enviar, new Date(fim - 240 * 60_000));
    expect(enviar).toHaveBeenCalledTimes(2);
    await rodarFimDosTestes(db, enviar, new Date(fim + 60_000));
    expect(await modo(id)).toBe("desligado");
  });

  it("botão: vem ligado; desligado não avisa nem desliga a IA; religado no meio só manda as horas que faltam", async () => {
    const id = await cliente("Rock's Pizzaria", "r");
    expect((await lerFimDoTeste(db, id)).ligado).toBe(true);
    await ligarFimDoTeste(db, null, id, false, antes(250));
    for (const min of [240, 180]) await rodarFimDosTestes(db, enviar, antes(min));
    expect(enviar).not.toHaveBeenCalled();
    await ligarFimDoTeste(db, null, id, true, antes(150));
    for (const min of [149, 120, 60]) await rodarFimDosTestes(db, enviar, antes(min));
    expect(enviar.mock.calls.filter((c) => c[1] === "r-anotar@g.us").map((c) => c[2].match(/faltam? \d/)![0])).toEqual(["faltam 2", "falta 1"]);
    await rodarFimDosTestes(db, enviar, antes(-1));
    expect(await modo(id)).toBe("desligado");
  });

  it("botão desligado na hora do fim: a IA continua, e religar depois não a derruba", async () => {
    const id = await cliente("Rock's Pizzaria", "r");
    await ligarFimDoTeste(db, null, id, false, antes(30));
    await rodarFimDosTestes(db, enviar, antes(-1));
    expect(await modo(id)).toBe("ia");
    await ligarFimDoTeste(db, null, id, true, antes(-10));
    await rodarFimDosTestes(db, enviar, antes(-11));
    expect(await modo(id)).toBe("ia");
  });

  it("falhou: tenta de novo; já saiu pelo PC: não repete; atrasado demais: não manda", async () => {
    await cliente("Rock's Pizzaria", "r");
    enviar.mockRejectedValueOnce(new Error("fora")).mockRejectedValueOnce(new Error("fora"));
    await rodarFimDosTestes(db, enviar, antes(240));
    await rodarFimDosTestes(db, enviar, antes(239));
    expect(enviar).toHaveBeenCalledTimes(4);
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.nome, "anotar r"));
    const [ct] = await db.insert(contatos).values({ recursoId: g.id, telefone: g.whatsappGrupoId! }).returning();
    const [cv] = await db.insert(conversas).values({ recursoId: g.id, contatoId: ct.id }).returning();
    await db.insert(mensagens).values({ recursoId: g.id, conversaId: cv.id, direcao: "saida", origem: "humano", texto: textoFimDoTeste(3, "00:00"), criadaEm: antes(180) });
    await rodarFimDosTestes(db, enviar, antes(179));
    expect(enviar.mock.calls.slice(4).map((c) => c[1])).toEqual(["r-reservas@g.us"]);
    await rodarFimDosTestes(db, enviar, antes(90));
    expect(enviar).toHaveBeenCalledTimes(5);
  });

  it("o texto é o combinado e a IA do grupo não lê", () => {
    expect(textoFimDoTeste(4, "00:00")).toMatch(/faltam 4 horas[\s\S]*encerrado em \*4 horas\* \(hoje, à meia-noite\)[\s\S]*contato com a equipe da SYN/);
    expect(textoFimDoTeste(1, "18:00")).toMatch(/falta 1 hora\*[\s\S]*às 18:00/);
    expect(ehDoSistema(textoFimDoTeste(2, "00:00"))).toBe(true);
  });
});
