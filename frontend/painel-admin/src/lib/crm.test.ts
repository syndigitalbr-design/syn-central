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
  estaAtrasado,
  lerConfigCrm,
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
    const r = await resumoCrm(db, new Date("2026-11-18T12:00:00Z"));
    expect(r).toMatchObject({ emAberto: 2, valorEmProposta: 50000, atrasados: 1, conversao: null });
    const ca = await obterContato(db, a);
    expect(ca?.notas[0].texto).toMatch(/Proposta enviada/);
  });

  it("atualizar troca os dados", async () => {
    const a = await criarContato(db, null, { empresa: "Clínica A" });
    await atualizarContato(db, null, a, { empresa: "Clínica A Centro", etapa: "conversando", telefone: "(11) 99999-0000" });
    expect(await obterContato(db, a)).toMatchObject({ empresa: "Clínica A Centro", etapa: "conversando", telefone: "(11) 99999-0000" });
  });

  it("virar cliente cria o cliente com a mensalidade e fecha o contato", async () => {
    const a = await criarContato(db, null, { empresa: "Clínica Sorrir Mais", nicho: "Odonto", valorMensal: "697" });
    const clinicaId = await virarClinica(db, null, a);
    const c = await obterClinica(db, clinicaId);
    expect(c).toMatchObject({ nome: "Clínica Sorrir Mais", nicho: "odonto", mensalidadeCentavos: 69700 });
    expect(await obterContato(db, a)).toMatchObject({ etapa: "fechado", clinicaId });
    expect(await virarClinica(db, null, a)).toBe(clinicaId); // não duplica
    expect((await resumoCrm(db)).conversao).toBe(100);
  });
});

describe("CRM e clientes juntos", () => {
  it("cliente cadastrado direto ganha ficha de cliente, sem duplicar", async () => {
    const { criarClinica } = await import("./clinicas");
    const { contatoDaClinica, criarFichaDaClinica } = await import("./crm");
    const clinicaId = await criarClinica(db, null, { nome: "Clínica Direta", nicho: "fisio", responsavel: "Ana" });
    expect(await contatoDaClinica(db, clinicaId)).toBeNull();
    const id = await criarFichaDaClinica(db, null, clinicaId);
    expect(await criarFichaDaClinica(db, null, clinicaId)).toBe(id);
    expect(await contatoDaClinica(db, clinicaId)).toMatchObject({ empresa: "Clínica Direta", etapa: "fechado", responsavel: "Ana" });
  });
});

describe("prospecção (etapa 1: banco)", () => {
  it("lead novo começa como Lead frio, com follow-up em data e hora e tags", async () => {
    const id = await criarContato(db, null, {
      empresa: "Clínica Nova", canalOrigem: "instagram", temperatura: "quente", tags: "botox, Premium, botox",
      proximoFollowup: "2026-11-25T14:30", instagram: "@clinicanova",
    });
    const c = await obterContato(db, id);
    expect(c).toMatchObject({ etapa: "lead_frio", canalOrigem: "instagram", temperatura: "quente", tags: ["botox", "premium"], instagram: "@clinicanova" });
    expect(c?.proximoFollowupEm?.toISOString()).toBe("2026-11-25T17:30:00.000Z");
    expect(c?.proximoContato).toBe("2026-11-25");
  });

  it("atrasado: follow-up vencido ou sem contato há mais de X dias (padrão 3); fechado/perdido nunca", () => {
    const agora = new Date("2026-11-20T12:00:00Z");
    const base = { etapa: "conversando" as const, proximoFollowupEm: null, ultimoContatoEm: null, criadoEm: new Date("2026-11-19T12:00:00Z") };
    expect(estaAtrasado(base, agora, 3)).toBe(false);
    expect(estaAtrasado({ ...base, proximoFollowupEm: new Date("2026-11-20T11:00:00Z") }, agora, 3)).toBe(true);
    expect(estaAtrasado({ ...base, ultimoContatoEm: new Date("2026-11-16T11:00:00Z") }, agora, 3)).toBe(true);
    expect(estaAtrasado({ ...base, etapa: "perdido", ultimoContatoEm: new Date("2026-01-01") }, agora, 3)).toBe(false);
  });

  it("configuração padrão: 3 dias de atraso e meta de 30 abordagens por dia", async () => {
    expect(await lerConfigCrm(db)).toEqual({ atrasoDias: 3, metaDiaria: 30 });
  });

  it("migration já traz a cadência padrão e os modelos por canal", async () => {
    const { crmCadencias, crmTemplates } = await import("@/db/schema");
    const [cad] = await db.select().from(crmCadencias);
    expect(cad.passos.map((p) => [p.dia, p.canal])).toEqual([[0, "dm_instagram"], [2, "whatsapp"], [4, "ligacao"], [7, "email"], [14, "whatsapp"]]);
    expect((await db.select().from(crmTemplates)).map((t) => t.canal).sort()).toEqual(["dm_instagram", "email", "ligacao", "msg_linkedin", "whatsapp"]);
  });
});
