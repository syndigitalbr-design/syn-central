import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria, clinicaIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { contarIasLigadas, definirModo, desligadasNaEmergencia, desligarTodasIas, faltaParaModoIa, religarDesligadas, salvarIa, salvarTeste } from "./ia";
import { salvarChave } from "./integracoes/chaves";
import { lerListaNumeros } from "./numeros";

let db: Db;
let id: string;
const ia = async () => (await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, id)))[0];

beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Teste Mãe", nicho: "estetica" });
});

describe("modo de resposta", () => {
  it("começa desligado; Teste liga sem prompt, modelo nem chave", async () => {
    expect((await ia()).modoResposta).toBe("desligado");
    await definirModo(db, null, id, "teste");
    expect(await ia()).toMatchObject({ modoResposta: "teste", ligada: false });
  });

  it("IA exige prompt, modelo da tabela e a chave da Anthropic", async () => {
    // prompt vazio pode (24/11/2026): a IA responde "crua"
    expect(await faltaParaModoIa(db, { prompt: "", modelo: "" })).toEqual(["o modelo"]);
    await expect(salvarIa(db, null, id, { prompt: "x", modelo: "gpt-5-mini", limiteDolares: "" })).rejects.toThrow(/modelos da tabela/);
    await salvarIa(db, null, id, { prompt: "Você é a recepcionista.", modelo: "claude-haiku-5-5", limiteDolares: "" });
    await expect(definirModo(db, null, id, "ia")).rejects.toThrow("Para usar a IA, falta a chave da Anthropic.");
    await salvarChave(db, null, "ANTHROPIC_API_KEY", "sk-ant-teste");
    await definirModo(db, null, id, "ia");
    expect(await ia()).toMatchObject({ modoResposta: "ia", ligada: true });
  });

  it("cada troca entra na Auditoria com o antes e o depois", async () => {
    await definirModo(db, null, id, "teste");
    await definirModo(db, null, id, "desligado");
    const linhas = (await db.select().from(auditoria)).filter((l) => l.acao === "ia.modo");
    expect(linhas.map((l) => [l.antes, l.depois])).toEqual([
      [{ modo: "desligado" }, { modo: "teste" }],
      [{ modo: "teste" }, { modo: "desligado" }],
    ]);
  });

  it("mensagem de teste vai exatamente como foi escrita (sem 🤖) e os números são arrumados", async () => {
    await salvarTeste(db, null, id, { mensagem: "Oi! Recebemos.", numeros: "(11) 99999-0000\n+55 11 99999-0000\n21 3333-4444" });
    expect(await ia()).toMatchObject({ mensagemTeste: "Oi! Recebemos.", numerosTeste: ["5511999990000", "552133334444"] });
    await expect(salvarTeste(db, null, id, { mensagem: "Oi", numeros: "123" })).rejects.toThrow(/Não entendi este número: 123/);
  });
});

describe("lista de números", () => {
  it("aceita vírgula, ponto e vírgula e linhas; ignora vazios", () => {
    expect(lerListaNumeros("11999990000, 11988887777;\n\n")).toEqual({ numeros: ["5511999990000", "5511988887777"], invalidos: [] });
  });
});

describe("desligar todas as IAs (emergência)", () => {
  it("põe todos os clientes em Desligado e registra na Auditoria", async () => {
    const outro = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
    await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true }).where(eq(clinicaIa.clinicaId, id));
    await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true }).where(eq(clinicaIa.clinicaId, outro));
    expect(await contarIasLigadas(db)).toBeGreaterThanOrEqual(2);
    const n = await desligarTodasIas(db, null);
    expect(n.clientes).toBe(2);
    expect(await ia()).toMatchObject({ modoResposta: "desligado", ligada: false });
    expect(await contarIasLigadas(db)).toBe(0);
    const log = await db.select().from(auditoria).where(eq(auditoria.acao, "ia.desligar_todas"));
    expect(log).toHaveLength(1);
  });
});

describe("ligar de novo depois da emergência", () => {
  it("religa SÓ as que o botão desligou; as que já estavam desligadas continuam desligadas", async () => {
    const ligada = await criarClinica(db, null, { nome: "Ligada", nicho: "estetica" });
    const jaDesligada = await criarClinica(db, null, { nome: "Já desligada", nicho: "estetica" });
    await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true }).where(eq(clinicaIa.clinicaId, ligada));
    await desligarTodasIas(db, null);
    expect((await desligadasNaEmergencia(db))?.clientes).toEqual([ligada]);
    expect(await religarDesligadas(db, null)).toMatchObject({ clientes: 1 });
    const modo = async (c: string) => (await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, c)))[0].modoResposta;
    expect(await modo(ligada)).toBe("ia");
    expect(await modo(jaDesligada)).toBe("desligado");
    expect(await desligadasNaEmergencia(db)).toBeNull();
  });
});
