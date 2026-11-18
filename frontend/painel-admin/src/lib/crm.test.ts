import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { obterClinica } from "./clinicas";
import {
  adicionarNota,
  atualizarContato,
  criarContato,
  listarContatos,
  moverEtapa,
  obterContato,
  resumoCrm,
  virarClinica,
} from "./crm";

let db: Db;
beforeEach(async () => {
  db = await criarDbTeste();
});

describe("CRM", () => {
  it("cria contato com valor em reais e lista com busca", async () => {
    await criarContato(db, null, { empresa: "Clínica Dente Feliz", responsavel: "Dra. Carla", cidade: "Campinas", valorMensal: "497,00" });
    await criarContato(db, null, { empresa: "Estética Rosa", cidade: "Santos" });
    const todos = await listarContatos(db);
    expect(todos).toHaveLength(2);
    const busca = await listarContatos(db, { busca: "carla" });
    expect(busca.map((c) => c.empresa)).toEqual(["Clínica Dente Feliz"]);
    expect(busca[0].valorMensalCentavos).toBe(49700);
  });

  it("recusa empresa vazia e e-mail inválido", async () => {
    await expect(criarContato(db, null, { empresa: "" })).rejects.toThrow();
    await expect(criarContato(db, null, { empresa: "Clínica X", email: "nao-e-email" })).rejects.toThrow(/E-mail/);
  });

  it("mover etapa registra nota e o funil conta certo", async () => {
    const a = await criarContato(db, null, { empresa: "Clínica A", valorMensal: "500" });
    const b = await criarContato(db, null, { empresa: "Clínica B", proximoContato: "2026-11-10" });
    await moverEtapa(db, null, a, "proposta");
    await adicionarNota(db, null, b, "Ligar de novo semana que vem");
    const r = await resumoCrm(db, "2026-11-18");
    expect(r).toMatchObject({ emAberto: 2, valorEmProposta: 50000, atrasados: 1, conversao: null });
    const ca = await obterContato(db, a);
    expect(ca?.notas[0].texto).toMatch(/Proposta enviada/);
  });

  it("atualizar troca os dados", async () => {
    const a = await criarContato(db, null, { empresa: "Clínica A" });
    await atualizarContato(db, null, a, { empresa: "Clínica A Centro", etapa: "conversando", telefone: "(11) 99999-0000" });
    expect(await obterContato(db, a)).toMatchObject({ empresa: "Clínica A Centro", etapa: "conversando", telefone: "(11) 99999-0000" });
  });

  it("virar clínica cria a clínica com a mensalidade e fecha o contato", async () => {
    const a = await criarContato(db, null, { empresa: "Clínica Sorrir Mais", nicho: "Odonto", valorMensal: "697" });
    const clinicaId = await virarClinica(db, null, a);
    const c = await obterClinica(db, clinicaId);
    expect(c).toMatchObject({ nome: "Clínica Sorrir Mais", nicho: "odonto", mensalidadeCentavos: 69700 });
    expect(await obterContato(db, a)).toMatchObject({ etapa: "fechado", clinicaId });
    expect(await virarClinica(db, null, a)).toBe(clinicaId); // não duplica
    expect((await resumoCrm(db, "2026-11-18")).conversao).toBe(100);
  });
});

describe("CRM e clínicas juntos", () => {
  it("clínica cadastrada direto ganha ficha de cliente, sem duplicar", async () => {
    const { criarClinica } = await import("./clinicas");
    const { contatoDaClinica, criarFichaDaClinica } = await import("./crm");
    const clinicaId = await criarClinica(db, null, { nome: "Clínica Direta", nicho: "fisio", responsavel: "Ana" });
    expect(await contatoDaClinica(db, clinicaId)).toBeNull();
    const id = await criarFichaDaClinica(db, null, clinicaId);
    expect(await criarFichaDaClinica(db, null, clinicaId)).toBe(id);
    expect(await contatoDaClinica(db, clinicaId)).toMatchObject({ empresa: "Clínica Direta", etapa: "fechado", responsavel: "Ana" });
  });
});
