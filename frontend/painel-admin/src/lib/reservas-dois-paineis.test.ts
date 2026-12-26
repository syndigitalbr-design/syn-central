import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { criarDbTeste } from "@/db/teste";
import { criarClinica } from "./clinicas";
import { alterarReserva, camposDaConfig, criarReserva, ehBistro, lerConfigReservas, resumoDiasReserva, salvarConfigReservas, textoDisponibilidade } from "./reservas";
import { blocoReservasLivres, executarReserva } from "./reservas-ferramentas";
import { dadosDaTela, telaBistro, telaConfig, telaLimites, type QuemMexe } from "./reservas-tela";

/** 23/12/2026 (Matheus): "o que atualizar no admin atualiza no cliente, e vice-versa". */
vi.mock("server-only", () => ({}));
const g = globalThis as unknown as { __synDb?: Promise<Db> };
const antes = g.__synDb;
let banco: Db;
beforeAll(async () => {
  banco = await criarDbTeste();
  g.__synDb = Promise.resolve(banco);
});
afterAll(() => {
  g.__synDb = antes;
});

const form = (dias: Record<number, [string, string]>, resto: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [d, [a, b]] of Object.entries(dias)) {
    f.set(`d${d}_abre`, a);
    f.set(`d${d}_fecha`, b);
  }
  for (const [k, v] of Object.entries({ maxPorReserva: "29", antecedenciaH: "1", diasAFrente: "30", lembreteHoras: "3", lembreteTexto: "Oi, {nome}!", ...resto })) f.set(k, v);
  return f;
};

describe("reservas: admin e cliente mexem na mesma configuração", () => {
  it("o que um salva, o outro vê, sem apagar o resto", async () => {
    const id = await criarClinica(banco, null, { nome: "Rocks Pizzaria", nicho: "outro" });
    const outra = await criarClinica(banco, null, { nome: "Outra", nicho: "outro" });
    const admin: QuemMexe = { clinicaId: id, adminId: null, origem: "painel", podeLigar: true };
    const cliente: QuemMexe = { clinicaId: id, adminId: null, origem: "cliente", podeLigar: false };
    const todos = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, ["18:00", "20:00"]])) as Record<number, [string, string]>;

    expect((await telaConfig(admin, form(todos)))?.ok).toBeTruthy();
    expect(resumoDiasReserva((await dadosDaTela(id, undefined)).cfg)).toBe("segunda a domingo (no próprio dia, até as 19:00)");

    // o cliente muda a quinta, a sexta e o lembrete; o admin vê
    expect((await telaConfig(cliente, form({ ...todos, 4: ["16:00", "20:00"], 5: ["16:00", "20:00"] }, { lembreteHoras: "5" })))?.ok).toBeTruthy();
    const l = new FormData();
    l.set("lugares", "70");
    l.set("limite_5", "50");
    expect((await telaLimites(cliente, l))?.ok).toBeTruthy();
    const cfg = (await dadosDaTela(id, undefined)).cfg;
    expect(resumoDiasReserva(cfg)).toBe("segunda a domingo (no próprio dia, até as 19:00)");
    expect([cfg.lembreteHoras, cfg.maxPorReserva, cfg.lugares, cfg.lugaresSemana[5]]).toEqual([5, 29, 70, 50]);

    // o admin muda de novo: o limite que o cliente pôs continua
    await telaConfig(admin, form({ 6: ["18:00", "20:00"] }));
    const fim = (await dadosDaTela(id, undefined)).cfg;
    expect(resumoDiasReserva(fim)).toBe("sábado (no próprio dia, até as 19:00)");
    expect(fim.lugaresSemana[5]).toBe(50);
    // outra empresa não muda
    expect((await lerConfigReservas(banco, outra)).lembreteHoras).not.toBe(5);
    expect(resumoDiasReserva({ dias: [null, null, null, null, null, null, null] })).toBe("Nenhum dia aceita reserva");
  });

  it("tela velha não desfaz o que o outro painel salvou: só vale o que a pessoa mexeu", async () => {
    const id = await criarClinica(banco, null, { nome: "Rocks Dois", nicho: "outro" });
    const admin: QuemMexe = { clinicaId: id, adminId: null, origem: "painel", podeLigar: true };
    const cliente: QuemMexe = { ...admin, origem: "cliente", podeLigar: false };
    // os dois abriram a tela com a mesma configuração
    const veio = camposDaConfig((await dadosDaTela(id, undefined)).cfg);
    const enviar = (mudou: Record<string, string>) => {
      const f = new FormData();
      for (const [k, v] of Object.entries({ ...veio, ...mudou })) f.set(k, v);
      f.set("_veio", JSON.stringify(veio));
      return f;
    };
    await telaConfig(admin, enviar({ d4_abre: "16:00" }));
    await telaConfig(cliente, enviar({ d5_abre: "17:00", lembreteHoras: "5" }));
    await telaLimites(cliente, enviar({ limite_5: "50" }));
    await telaLimites(admin, enviar({ lugares: "70" }));
    const cfg = (await dadosDaTela(id, undefined)).cfg;
    expect([cfg.dias[4]?.abre, cfg.dias[5]?.abre, cfg.lembreteHoras, cfg.lugaresSemana[5], cfg.lugares]).toEqual(["16:00", "17:00", 5, 50, 70]);
    // apagar um horário continua valendo (dia que não aceita)
    await telaConfig(cliente, enviar({ d1_abre: "", d1_fecha: "" }));
    expect((await dadosDaTela(id, undefined)).cfg.dias[1]).toBeNull();
  });

  it("\"A IA reserva sozinha até\": o número salvo em qualquer painel é o que a IA usa, e não pode ficar vazio", async () => {
    const id = await criarClinica(banco, null, { nome: "Rocks Limite", nicho: "outro" });
    const cliente: QuemMexe = { clinicaId: id, adminId: null, origem: "cliente", podeLigar: false };
    await salvarConfigReservas(banco, null, id, { ligado: true, dias: Array(7).fill({ abre: "18:00", fecha: "20:00" }), lugares: 70, maxPorReserva: 29 });
    const agora = new Date("2026-12-23T15:00:00Z");
    const veio = camposDaConfig((await dadosDaTela(id, undefined)).cfg);
    const salvar = (v: string) => {
      const f = new FormData();
      for (const [k, x] of Object.entries({ ...veio, maxPorReserva: v })) f.set(k, x);
      f.set("_veio", JSON.stringify(veio));
      return telaConfig(cliente, f);
    };
    expect((await salvar("35"))?.ok).toBeTruthy();
    const bloco = await blocoReservasLivres(banco, id, agora);
    expect(bloco).toContain("mesas de até 35 pessoas, incluindo 35");
    expect(bloco).not.toContain("29 pessoas");
    // 35 a IA reserva; 36 vai para o responsável
    const c = { clinicaId: id, contatoId: null, conversaId: null, telefone: "5515999990000", agora, simulacao: true };
    const pedir = (pessoas: number) => executarReserva(banco, c, "reservar_mesa", { dia: "2026-12-26", pessoas, nome: "Ana" });
    expect((await pedir(35)).acao).not.toBe("passou_responsavel");
    expect((await pedir(35)).ok).toBe(true);
    expect((await pedir(36)).acao).toBe("passou_responsavel");
    // vazio: não salva e continua 35
    expect((await salvar(""))?.erro).toMatch(/não pode ficar vazio/);
    expect((await lerConfigReservas(banco, id)).maxPorReserva).toBe(35);
  });

  it("bistrô (sacada): conta RESERVAS da noite (não pessoas), a hora é só um aviso, e não mistura com o salão", async () => {
    expect([ehBistro("Bistrô"), ehBistro("na sacada, aniversário"), ehBistro("não quer sacada"), ehBistro("perto da banda"), ehBistro("")]).toEqual([true, true, false, false, false]);
    const id = await criarClinica(banco, null, { nome: "Rocks Bistro", nicho: "outro" });
    const quem: QuemMexe = { clinicaId: id, adminId: null, origem: "cliente", podeLigar: false };
    await salvarConfigReservas(banco, null, id, { ligado: true, dias: Array(7).fill({ abre: "18:00", fecha: "20:00" }), lugares: 70 });
    const f = new FormData();
    for (const d of [0, 1, 2, 3, 4]) f.set(`bistro_${d}`, "3");
    for (const d of [5, 6]) f.set(`bistro_${d}`, "2");
    f.set("bistro_ate", "18:30");
    expect((await telaBistro(quem, f))?.ok).toBeTruthy();

    const agora = new Date("2026-12-23T15:00:00Z");
    const o = { agora };
    const em = (dia: string, h: string) => new Date(`2026-12-${dia}T${h}:00-03:00`);
    const nova = (dia: string, h: string, pessoas: number, obs: string, origem: "ia" | "grupo" = "ia") => criarReserva(banco, id, { inicio: em(dia, h), pessoas, nome: "Ana", obs, origem }, o);
    // sábado: 2 reservas, não importa o tamanho dos grupos
    const a = await nova("26", "18:00", 10, "Bistrô");
    expect((await textoDisponibilidade(banco, id, agora, 1, "2026-12-26"))[0]).toContain("bistrô: mais 1 reserva)");
    await nova("26", "18:00", 20, "sacada");
    await expect(nova("26", "18:00", 1, "Bistrô")).rejects.toThrow(/bistrô \(sacada\) já estão completas/);
    await nova("26", "19:00", 12, ""); // o salão continua livre
    const terca = await nova("29", "18:30", 20, "Bistrô");
    // 26/12/2026: sem horário na reserva, "guardada até" é só o aviso que a IA dá
    expect(await blocoReservasLivres(banco, id, agora)).toMatch(/guardada até as 18:30: avise isso antes de reservar, sem perguntar/);
    await nova("30", "19:00", 2, "Bistrô", "grupo");
    // mudar as pessoas ou a hora da própria reserva pode; levar outra para o dia completo, não
    expect((await alterarReserva(banco, id, a.id, { pessoas: 11, inicio: em("26", "18:15") }, { agora, ia: true })).pessoas).toBe(11);
    await expect(alterarReserva(banco, id, terca.id, { inicio: em("26", "18:00") }, { agora, ia: true })).rejects.toThrow(/bistrô/i);
    const tela = await dadosDaTela(id, "2026-12-26", agora);
    expect(tela.bistro).toEqual({ limite: 2, feitas: 2 });
    expect(tela.ocupados).toBe(43);
    expect((await textoDisponibilidade(banco, id, agora, 1, "2026-12-26"))[0]).toContain("bistrô completo");
    // tudo vazio = não tem bistrô: volta a valer só o limite da noite
    await telaBistro(quem, (() => { const x = new FormData(); x.set("bistro_ate", "18:30"); return x; })());
    expect((await lerConfigReservas(banco, id)).bistro).toBeNull();
    await nova("29", "19:00", 5, "Bistrô");
  });
});
