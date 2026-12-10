import { describe, expect, it } from "vitest";
import { filtrarResultados, lerFiltroResultados } from "./resultados-filtro";
import type { LinhaResultado } from "./resultados-clientes";

const AGORA = new Date("2026-12-10T15:00:00Z"); // 10/12 12h em Brasília
const linha = (nome: string, status: string, recebidas: number): LinhaResultado => ({ id: nome, nome, status, recebidas, respostasIa: 0, contatos: 0, semHumano: 0, pediuPessoa: 0, agendados: 0, followups: 0, horas: 0, custoUsdMicro: 0 });

describe("filtros do Dashboard → Resultados", () => {
  it("atalhos de período, datas escolhidas, tudo e o endereço antigo ?mes=", () => {
    expect(lerFiltroResultados({}, AGORA).periodo).toEqual({ de: "2026-12-01", ate: "2026-12-10" });
    expect(lerFiltroResultados({ p: "ontem" }, AGORA).periodo).toEqual({ de: "2026-12-09", ate: "2026-12-09" });
    expect(lerFiltroResultados({ p: "7d" }, AGORA).periodo).toEqual({ de: "2026-12-04", ate: "2026-12-10" });
    expect(lerFiltroResultados({ p: "tudo" }, AGORA)).toMatchObject({ periodo: null, anterior: null });
    expect(lerFiltroResultados({ de: "2026-11-03", ate: "2026-11-20" }, AGORA)).toMatchObject({ atalho: null, periodo: { de: "2026-11-03", ate: "2026-11-20" } });
    expect(lerFiltroResultados({ mes: "2026-11" }, AGORA).periodo).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(lerFiltroResultados({ p: "lua" }, AGORA).atalho).toBe("mes");
    // o formulário manda o atalho e as datas: mudou as datas, valem as datas; não mudou, fica o atalho
    expect(lerFiltroResultados({ p: "7d", de: "2026-12-04", ate: "2026-12-10" }, AGORA).atalho).toBe("7d");
    expect(lerFiltroResultados({ p: "7d", de: "2026-12-01", ate: "2026-12-10" }, AGORA).atalho).toBeNull();
    expect(lerFiltroResultados({ p: "tudo", de: "", ate: "" }, AGORA).periodo).toBeNull();
  });

  it("filtra por cliente, situação, nome (sem acento) e só com movimento; ordena", () => {
    const l = [linha("Bella", "ativa", 5), linha("Clínica Sorriso", "implantacao", 0), linha("Afiação", "ativa", 9)];
    const f = (sp: Record<string, string>) => filtrarResultados([...l], lerFiltroResultados(sp, AGORA)).map((x) => x.nome);
    expect(f({})).toEqual(["Afiação", "Bella", "Clínica Sorriso"]); // mais mensagens em cima
    expect(f({ situacao: "ativa" })).toEqual(["Afiação", "Bella"]);
    expect(f({ busca: "clinica" })).toEqual(["Clínica Sorriso"]);
    expect(f({ mov: "1" })).toEqual(["Afiação", "Bella"]);
    expect(f({ cliente: "Bella" })).toEqual(["Bella"]);
    expect(f({ ordem: "nome" })).toEqual(["Afiação", "Bella", "Clínica Sorriso"]);
    expect(f({ ordem: "recebidas", dir: "asc" })).toEqual(["Clínica Sorriso", "Bella", "Afiação"]);
  });
});
