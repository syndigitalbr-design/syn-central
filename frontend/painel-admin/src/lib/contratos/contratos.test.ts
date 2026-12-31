import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { admins, contratoArquivos, contratoModelos, contratos } from "@/db/schema";
import { cifrar } from "../seguranca/cripto";
import { criarClinica } from "../clinicas";
import { criarAdmin } from "../auth/admins";
import { EMAIL_DONO } from "../auth/acessos";
import {
  abrirContrato,
  camposDaSyn,
  clientePreencher,
  contratoEmHtml,
  contratosVisiveisAoCliente,
  criarContrato,
  excluirRascunho,
  guardarArquivo,
  lerArquivo,
  liberarContratos,
  liberarParaCliente,
  listarModelos,
  salvarCamposSyn,
  salvarDadosSyn,
} from "./contratos";

let db: Db;
let dono: string;
let outro: string;
let clinica: string;
const DADOS = {
  "RAZÃO SOCIAL OU NOME DO CLIENTE": "Bella Estética Ltda",
  "NOME FANTASIA": "Bella",
  "CNPJ OU CPF DO CLIENTE": "12.345.678/0001-90",
  "ENDEREÇO COMPLETO DO CLIENTE": "Rua A, 1, Sorocaba/SP",
  "E-MAIL DO CLIENTE": "bella@exemplo.com",
  "WHATSAPP DO CLIENTE": "15999990000",
  "NOME DO REPRESENTANTE DO CLIENTE": "Ana Souza",
  "CPF DO REPRESENTANTE DO CLIENTE": "123.456.789-01",
};
const PDF = Buffer.from("%PDF-1.7 assinado gov.br");

beforeEach(async () => {
  db = await criarDbTeste();
  dono = (await criarAdmin(db, { nome: "Matheus", email: EMAIL_DONO, senha: "senha-forte-123" })).id;
  outro = (await criarAdmin(db, { nome: "Breno", email: "breno@exemplo.com", senha: "senha-forte-123" })).id;
  clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
});

describe("contratos (03/12/2026)", () => {
  it("caminho completo: rascunho → liberado → cliente preenche → assinado; tudo cifrado no banco", async () => {
    const [modelo] = await listarModelos(db);
    expect(modelo.conteudo).toContain("CLÁUSULA 22");
    expect(modelo.conteudo).not.toContain("NOTAS PARA A REVISÃO");
    expect(camposDaSyn(modelo.conteudo)).toEqual(expect.arrayContaining(["NOME DO PLANO", "VALOR DA MENSALIDADE"]));
    await salvarDadosSyn(db, dono, { "CNPJ DO MEI": "11.111.111/0001-11" });
    const id = await criarContrato(db, dono, clinica, modelo.id);
    await salvarCamposSyn(db, dono, id, { "NOME DO PLANO": "SYN PRO", "VALOR DA MENSALIDADE": "R$ 299,90" });
    // faltando campos da SYN: não libera
    await expect(liberarParaCliente(db, dono, id)).rejects.toThrow(/Antes de liberar, preencha/);
    const c0 = await abrirContrato(db, id);
    const tudo = Object.fromEntries(camposDaSyn(c0.modelo).map((k) => [k, c0.camposSyn[k] || "x"]));
    await salvarCamposSyn(db, dono, id, { ...tudo, "NOME DO PLANO": "SYN PRO", "VALOR DA MENSALIDADE": "R$ 299,90" });
    await salvarDadosSyn(db, dono, { "NOME EMPRESARIAL DO MEI": "SYN", "CNPJ DO MEI": "11.111.111/0001-11", "ENDEREÇO COMPLETO DA SEDE": "Rua B", "NOME COMPLETO DO TITULAR": "Matheus", "CPF DO TITULAR": "000" });
    expect(await contratosVisiveisAoCliente(db, clinica)).toHaveLength(0); // rascunho: o cliente não vê
    const avisar = vi.fn(async () => {});
    await liberarParaCliente(db, dono, id, avisar);
    expect(avisar).toHaveBeenCalledWith(clinica, expect.stringContaining("liberado"));
    expect(await contratosVisiveisAoCliente(db, clinica)).toHaveLength(1);
    await expect(clientePreencher(db, clinica, id, { ...DADOS, "CPF DO REPRESENTANTE DO CLIENTE": "1" })).rejects.toThrow(/CPF/);
    await clientePreencher(db, clinica, id, DADOS, avisar);
    const c = await abrirContrato(db, id);
    expect(c.status).toBe("preenchido");
    expect(c.texto).toContain("Bella Estética Ltda");
    expect(c.texto).toContain("SYN PRO");
    expect(c.texto).toContain("11.111.111/0001-11");
    // no banco nada aparece em texto aberto
    const [bruto] = await db.select().from(contratos).where(eq(contratos.id, id));
    expect(JSON.stringify(bruto)).not.toContain("Bella Estética Ltda");
    expect(JSON.stringify(bruto)).not.toContain("CLÁUSULA");
    // o cliente envia o PDF assinado
    await expect(guardarArquivo(db, { clinicaId: clinica }, id, { nome: "x.pdf", tipo: "application/pdf", dados: Buffer.from("nao e pdf"), papel: "assinado" })).rejects.toThrow(/PDF/);
    await guardarArquivo(db, { clinicaId: clinica }, id, { nome: "contrato-assinado.pdf", tipo: "application/pdf", dados: PDF, papel: "assinado" }, avisar);
    expect((await abrirContrato(db, id)).status).toBe("assinado");
    const [arq] = await db.select().from(contratoArquivos);
    expect(arq.dadosCifrados).not.toContain(PDF.toString("base64"));
    expect((await lerArquivo(db, { clinicaId: clinica }, arq.id)).dados.equals(PDF)).toBe(true);
    expect(contratoEmHtml("**A** <script>\n\n## T")).toBe("<p><strong>A</strong> &lt;script&gt;</p>\n<h2>T</h2>");
  });

  it("acesso: só o dono e quem ele liberar; só leitura nunca; um cliente não vê o arquivo do outro", async () => {
    const [modelo] = await listarModelos(db);
    await expect(criarContrato(db, outro, clinica, modelo.id)).rejects.toThrow(/acesso aos contratos/);
    await expect(liberarContratos(db, outro, outro, true)).rejects.toThrow(/Só o dono/);
    await liberarContratos(db, dono, outro, true);
    const id = await criarContrato(db, outro, clinica, modelo.id);
    await db.update(admins).set({ papel: "leitura" }).where(eq(admins.id, outro));
    await expect(abrirContratoComo(outro, id)).rejects.toThrow(/acesso aos contratos/);
    await guardarArquivo(db, { adminId: dono }, id, { nome: "anexo.docx", tipo: "application/vnd.openxmlformats", dados: Buffer.from("x"), papel: "anexo" });
    const [arq] = await db.select().from(contratoArquivos);
    const outraClinica = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
    await expect(lerArquivo(db, { clinicaId: outraClinica }, arq.id)).rejects.toThrow(/não encontrado/);
  });
});

describe("versão 2 e excluir rascunho (31/12/2026)", () => {
  it("a versão 2 entra uma vez só, vem primeiro e separa os valores por extenso", async () => {
    // como está no servidor: a versão 1 já existe, com o nome antigo
    await db.insert(contratoModelos).values({ nome: "Prestação de serviços (v1)", conteudoCifrado: cifrar("texto da versão 1"), criadoEm: new Date("2026-12-03") });
    const nomes = (await listarModelos(db)).map((m) => m.nome);
    expect(nomes).toEqual(["Versão 2: sem a API oficial da Meta (padrão)", "Versão 1: com a API oficial da Meta"]);
    const [v2] = await listarModelos(db);
    expect(await listarModelos(db)).toHaveLength(2);
    expect(camposDaSyn(v2.conteudo)).toEqual(expect.arrayContaining(["IMPLANTAÇÃO POR EXTENSO", "MENSALIDADE POR EXTENSO", "PRAZO DE 3, 6 OU 12 MESES"]));
    expect(camposDaSyn(v2.conteudo)).not.toContain("VALOR POR EXTENSO");
  });

  it("exclui só rascunho, com os anexos, e só quem tem acesso", async () => {
    const [modelo] = await listarModelos(db);
    const id = await criarContrato(db, dono, clinica, modelo.id);
    const fica = await criarContrato(db, dono, clinica, modelo.id);
    await guardarArquivo(db, { adminId: dono }, id, { nome: "anexo.txt", tipo: "text/plain", dados: Buffer.from("x"), papel: "anexo" });
    await expect(excluirRascunho(db, outro, id)).rejects.toThrow(/acesso aos contratos/);
    await db.update(contratos).set({ status: "aguardando_cliente" }).where(eq(contratos.id, fica));
    await expect(excluirRascunho(db, dono, fica)).rejects.toThrow(/Só dá para excluir rascunho/);
    await excluirRascunho(db, dono, id);
    expect((await db.select().from(contratos)).map((c) => c.id)).toEqual([fica]);
    expect(await db.select().from(contratoArquivos)).toHaveLength(0);
  });
});

/** Simula a tela do admin: só abre se puder. */
async function abrirContratoComo(adminId: string, id: string) {
  const { exigirPodeContratos } = await import("./contratos");
  await exigirPodeContratos(db, adminId);
  return abrirContrato(db, id);
}
