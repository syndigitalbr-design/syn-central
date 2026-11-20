import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { abrirDb, type Db } from "@/db";
import { fraseDaAcao, tipoDaAcao } from "./acoes";
import { assinar, type EventoAoVivo, type Mudanca } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { criarClinica } from "./clinicas";
import { apagarDeVez, mandarParaLixeira } from "./orquestracao";
import { depsFalsas } from "./orquestracao.falsas";
import { apagarLancamento, criarLancamento } from "./financeiro";
import { criarAdmin } from "./auth/admins";

process.env.APP_SECRET_KEY ??= Buffer.alloc(32, 7).toString("base64");

let db: Db;
let adminId: string;
let cancelar: (() => void) | null = null;

function ouvir() {
  const recebidos: EventoAoVivo[] = [];
  cancelar = assinar((e) => recebidos.push(e));
  const mudancas = () => recebidos.filter((e) => e.evento === "mudanca").map((e) => e.dados as Mudanca);
  return { recebidos, mudancas };
}

beforeAll(async () => {
  db = await abrirDb("pglite://memoria");
  adminId = (await criarAdmin(db, { nome: "Breno Souza", email: "breno@exemplo.com", senha: "senhaforte123" })).id;
});

afterEach(() => {
  cancelar?.();
  cancelar = null;
});

describe("catálogo de ações", () => {
  it("verde ao criar, vermelho ao apagar, amarelo ao alterar", () => {
    expect(tipoDaAcao("clinica.criar")).toBe("criou");
    expect(tipoDaAcao("clinica.apagar")).toBe("apagou");
    expect(tipoDaAcao("ia.salvar")).toBe("alterou");
    // ação nova, ainda sem cadastro no catálogo: deduz pelo nome
    expect(tipoDaAcao("agenda.criar")).toBe("criou");
    expect(tipoDaAcao("agenda.remover")).toBe("apagou");
  });

  it("monta a frase com o nome da coisa", () => {
    expect(fraseDaAcao("clinica.criar", "Bella")).toBe("cadastrou o cliente Bella");
    expect(fraseDaAcao("clinica.criar", null)).toBe("cadastrou o cliente");
    expect(fraseDaAcao("acesso.criar", null)).toBe("criou um acesso");
    expect(fraseDaAcao("clinica.apagar", "Clínica Sorriso")).toBe("apagou o cliente Clínica Sorriso");
    expect(fraseDaAcao("crm.criar", null)).toBe("adicionou na Operação");
    expect(fraseDaAcao("acao.desconhecida", "x")).toBe("fez uma alteração no painel");
  });
});

describe("avisos ao vivo", () => {
  it("cadastrar e apagar cliente avisa todas as telas com quem fez e o nome", async () => {
    const { mudancas } = ouvir();
    const id = await criarClinica(db, adminId, { nome: "Bella Estética", nicho: "estetica" });
    await mandarParaLixeira(db, adminId, id, "Bella Estética");
    await apagarDeVez(db, adminId, id, depsFalsas().deps);
    expect(mudancas()).toMatchObject([
      { tipo: "criou", quem: "Breno", quemId: adminId, frase: "cadastrou o cliente Bella Estética" },
      { tipo: "apagou", quem: "Breno", frase: "mandou o cliente Bella Estética para a lixeira" },
      { tipo: "apagou", quem: "Breno", frase: "apagou o cliente Bella Estética" },
    ]);
  });

  it("lançamento aparece com descrição e valor", async () => {
    const { mudancas } = ouvir();
    const id = await criarLancamento(db, adminId, {
      tipo: "despesa", categoria: "servidor", descricao: "VPS", valorReais: "39,90", data: "2026-11-18",
    });
    await apagarLancamento(db, adminId, id);
    // o formato de dinheiro usa um espaço especial entre "R$" e o valor
    expect(mudancas().map((m) => [m.tipo, m.frase.replace(/\s/g, " ")])).toEqual([
      ["criou", "lançou “VPS” (R$ 39,90)"],
      ["apagou", "apagou o lançamento “VPS” (R$ 39,90)"],
    ]);
  });

  it("login, saída e tentativas que falharam não viram aviso", async () => {
    const { recebidos } = ouvir();
    await registrarAuditoria(db, { adminId, acao: "login.senha", sucesso: true });
    await registrarAuditoria(db, { adminId, acao: "logout", sucesso: true });
    await registrarAuditoria(db, { adminId, acao: "clinica.criar", sucesso: false });
    expect(recebidos).toEqual([]);
  });

  it("uma tela com defeito não impede as outras de receber", async () => {
    cancelar = assinar(() => {
      throw new Error("tela quebrada");
    });
    const outra = ouvir();
    await registrarAuditoria(db, { adminId, acao: "aparencia.cores", sucesso: true });
    expect(outra.mudancas()).toHaveLength(1);
  });
});

describe("avisos do modo de resposta", () => {
  it("diz para qual modo o cliente foi", async () => {
    const { definirModo } = await import("./ia");
    const { mudancas } = ouvir();
    const id = await criarClinica(db, adminId, { nome: "Clínica da Mãe", nicho: "estetica" });
    await definirModo(db, adminId, id, "teste");
    expect(mudancas().at(-1)).toMatchObject({ tipo: "alterou", frase: "colocou o cliente Clínica da Mãe no modo Teste" });
  });
});
