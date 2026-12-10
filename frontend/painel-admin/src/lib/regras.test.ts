import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria } from "@/db/schema";
import { criarClinica, obterClinica } from "./clinicas";
import { alternarIa, salvarIa } from "./ia";
import { salvarChave } from "./integracoes/chaves";
import { horariosDoFormulario, normalizarNumero, salvarRegras } from "./regras";

describe("normalizarNumero", () => {
  it.each([
    ["(11) 9 9999-9999", "5511999999999"],
    ["+55 11 99999-9999", "5511999999999"],
    ["11 3333-4444", "551133334444"],
    ["5511999999999", "5511999999999"],
  ])("%s → %s", (entrada, saida) => {
    expect(normalizarNumero(entrada)).toBe(saida);
  });
  it.each(["123", "", "abc", "99999999999999999"])("%s → null", (entrada) => {
    expect(normalizarNumero(entrada)).toBeNull();
  });
});

describe("horariosDoFormulario", () => {
  it("dia com abre e fecha vira intervalo; vazio é fechado", () => {
    const f = new FormData();
    f.set("seg_abre", "08:00");
    f.set("seg_fecha", "18:00");
    f.set("sab_abre", "");
    f.set("sab_fecha", "");
    expect(horariosDoFormulario(f)).toMatchObject({ seg: [["08:00", "18:00"]], sab: [] });
  });
  it("fechar antes de abrir é erro", () => {
    const f = new FormData();
    f.set("ter_abre", "18:00");
    f.set("ter_fecha", "08:00");
    expect(() => horariosDoFormulario(f)).toThrow(/Terça/);
  });
  it("só um dos dois preenchido é erro", () => {
    const f = new FormData();
    f.set("qua_abre", "08:00");
    expect(() => horariosDoFormulario(f)).toThrow(/Quarta/);
  });
});

describe("salvar IA e regras", () => {
  let db: Db;
  let id: string;
  beforeEach(async () => {
    db = await criarDbTeste();
    id = await criarClinica(db, null, { nome: "Clínica Sorriso", nicho: "odonto" });
  });

  it("salvar IA converte reais em centavos e audita antes/depois", async () => {
    await salvarIa(db, null, id, { prompt: "Você é a atendente.", modelo: "claude-haiku-5-5", limiteDolares: "150,50" });
    const c = await obterClinica(db, id);
    expect(c?.ia).toMatchObject({ prompt: "Você é a atendente.", modelo: "claude-haiku-5-5", limiteMensalCentavos: 15050 });
    const a = (await db.select().from(auditoria)).find((l) => l.acao === "ia.salvar");
    expect(a?.antes).toMatchObject({ prompt: "", limiteMensalCentavos: 0 });
    expect(a?.depois).toMatchObject({ limiteMensalCentavos: 15050 });
  });

  it("ligar IA sem prompt, modelo ou chave da IA é recusado", async () => {
    await expect(alternarIa(db, null, id, true)).rejects.toThrow(/prompt|modelo/);
    await salvarIa(db, null, id, { prompt: "Oi", modelo: "claude-haiku-5-5", limiteDolares: "100" });
    await expect(alternarIa(db, null, id, true)).rejects.toThrow(/chave da Anthropic/);
    await salvarChave(db, null, "ANTHROPIC_API_KEY", "sk-ant-teste");
    await alternarIa(db, null, id, true);
    expect((await obterClinica(db, id))?.ia).toMatchObject({ ligada: true, modoResposta: "ia" });
  });

  it("salvar regras normaliza e tira repetidos dos números ignorados", async () => {
    await salvarRegras(db, null, id, {
      horarios: { seg: [["08:00", "18:00"]] },
      numerosIgnorados: "(11) 9 9999-9999\n+55 11 99999-9999\n\n11 3333-4444",
      pausaHumanaMinutos: "60",
    });
    const c = await obterClinica(db, id);
    expect(c?.regras.numerosIgnorados).toEqual(["5511999999999", "551133334444"]);
    expect(c?.regras.pausaHumanaMinutos).toBe(60);
  });

  it("salvar só o horário mantém os números ignorados (eles se editam na aba IA)", async () => {
    await salvarRegras(db, null, id, { horarios: {}, numerosIgnorados: "11 99999-9999", pausaHumanaMinutos: "60" });
    await salvarRegras(db, null, id, { horarios: { seg: [["09:00", "17:00"]] }, pausaHumanaMinutos: "30" });
    const c = await obterClinica(db, id);
    expect(c?.regras.numerosIgnorados).toEqual(["5511999999999"]);
    expect(c?.regras.pausaHumanaMinutos).toBe(30);
  });

  it("número ignorado inválido é apontado pelo texto", async () => {
    await expect(
      salvarRegras(db, null, id, { horarios: {}, numerosIgnorados: "123", pausaHumanaMinutos: "60" }),
    ).rejects.toThrow(/"123"/);
  });
});
