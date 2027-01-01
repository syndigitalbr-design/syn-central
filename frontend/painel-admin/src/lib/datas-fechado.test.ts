import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import type { DataEspecial } from "@/db/schema";
import { janelaDeDias, horariosLivres } from "./agenda-ia";
import { criarClinica } from "./clinicas";
import { avisoFechado, blocoDatasEspeciais, bloqueiosDaAgenda, limparDatas, reservasEmDiaFechado, salvarDatasEspeciais } from "./datas-especiais";
import { montarSistema } from "./ia-contexto";
import { conferirReserva, criarReserva, fecharDia, lerConfigReservas, RESERVAS_PADRAO, salvarConfigReservas, textoDisponibilidade } from "./reservas";
import { executarReserva } from "./reservas-ferramentas";

// quinta, 31/12/2026, 12:00 em Brasília
const AGORA = new Date("2026-12-31T15:00:00Z");
const HOJE = "2026-12-31";
const fechado = (data: string, obs = ""): DataEspecial => ({ tipo: "fechado", data, nome: "", das: "", ate: "", obs });

describe("Fechado neste dia (31/12/2026, pedido do Breno)", () => {
  it("limpa a data: dia fechado não tem horário", () => {
    expect(limparDatas([{ tipo: "fechado", data: "2027-01-01", das: "10:00", ate: "12:00", obs: " feriado " }], HOJE)).toEqual([fechado("2027-01-01", "feriado")]);
  });

  it("a IA recebe o dia fechado para tudo, e some o happy hour desse dia", () => {
    const b = blocoDatasEspeciais([fechado("2027-01-01", "Ano-Novo"), { tipo: "evento", data: "2027-01-01", nome: "Happy hour", das: "", ate: "", obs: "" }], HOJE);
    expect(b).toContain("sexta, 01/01/2027: FECHADO. Ano-Novo");
    expect(b).toContain("FECHADA PARA TUDO");
    expect(b).not.toContain("Happy hour");
  });

  it("avisa junto da data de hoje e pula os dias fechados seguidos", () => {
    const l = [fechado(HOJE), fechado("2027-01-01")];
    expect(avisoFechado(l, HOJE)).toContain("HOJE (quinta, 31/12/2026) A EMPRESA ESTÁ FECHADA");
    expect(avisoFechado(l, HOJE)).toContain("sábado, 02/01/2027");
    expect(avisoFechado([fechado("2027-01-01")], HOJE)).toBe("");
  });

  it("agenda: sem horário livre, mesmo se o dia também estiver como aberto", () => {
    const bloqueios = bloqueiosDaAgenda({ bloqueios: [], datasEspeciais: [fechado("2027-01-01")] });
    const livres = horariosLivres({ ocupados: [], horarios: { sex: [["08:00", "18:00"]], sab: [["08:00", "12:00"]] }, agora: AGORA, duracaoMin: 60, dias: 3, bloqueios, aberturas: { "2027-01-01": [["08:00", "18:00"]] } });
    expect(livres.every((d) => d.toISOString().startsWith("2027-01-02"))).toBe(true);
    expect(livres.length).toBeGreaterThan(0);
    expect(janelaDeDias(AGORA, 2, undefined, bloqueios)[1].fechado).toBe(true);
  });

  describe("no banco", () => {
    let db: Db;
    let id: string;
    beforeEach(async () => {
      db = await criarDbTeste();
      id = await criarClinica(db, null, { nome: "Rocks", nicho: "odontologia" });
      await salvarConfigReservas(db, null, id, { ...RESERVAS_PADRAO, ligado: true, maxPorReserva: 8 });
    });
    const reservar = (pessoas: number) =>
      executarReserva(db, { clinicaId: id, contatoId: null, conversaId: null, telefone: "5515999990000", agora: AGORA }, "reservar_mesa", { dia: "2027-01-01", pessoas, nome: "Carla" });

    it("fecha as reservas (IA, equipe e grupo grande) só nesse dia; tirar a data abre de novo", async () => {
      await salvarDatasEspeciais(db, null, id, [fechado("2027-01-01")], HOJE, "cliente");
      const cfg = await lerConfigReservas(db, id);
      const dia = (d: string) => new Date(`${d}T15:00:00Z`);
      expect(conferirReserva(cfg, dia("2027-01-01"), 4, 0, AGORA)).toMatch(/fechado/);
      expect(conferirReserva(cfg, dia("2027-01-01"), 4, 0, AGORA, undefined, true)).toMatch(/fechado/);
      expect(conferirReserva(cfg, dia("2027-01-02"), 4, 0, AGORA)).toBeNull();
      expect((await textoDisponibilidade(db, id, AGORA, 2))[1]).toMatch(/fechado/);
      for (const n of [4, 20]) {
        const r = await reservar(n);
        expect(r.ok).toBe(false);
        expect(r.texto).toMatch(/fechado/);
      }
      // mexer na configuração das reservas não grava a data nela
      await fecharDia(db, null, id, "2027-01-05", true);
      await salvarDatasEspeciais(db, null, id, [], HOJE, "cliente");
      const depois = await lerConfigReservas(db, id);
      expect(depois.fechados).toEqual(["2027-01-05"]);
      expect(conferirReserva(depois, dia("2027-01-01"), 4, 0, AGORA)).toBeNull();
    });

    it("recusa o mesmo dia como aberto e fechado", async () => {
      const abre: DataEspecial = { tipo: "abre", data: "2027-01-01", nome: "", das: "18:00", ate: "23:00", obs: "" };
      await expect(salvarDatasEspeciais(db, null, id, [abre, fechado("2027-01-01")], HOJE, "cliente")).rejects.toThrow(/aberto e como fechado/);
    });

    it("avisa quando já há reserva no dia fechado, sem cancelar nada", async () => {
      await criarReserva(db, id, { inicio: new Date("2027-01-01T15:00:00Z"), pessoas: 4, nome: "Carla", obs: "", telefone: "", contatoId: null, conversaId: null, origem: "ia", teste: false }, { agora: AGORA });
      expect(await reservasEmDiaFechado(db, id, [fechado("2027-01-01")])).toContain("sexta, 01/01/2027: 1 reserva");
      expect(await reservasEmDiaFechado(db, id, [fechado("2027-01-02")])).toBe("");
    });

    it("o pedido da IA leva o aviso de hoje no mesmo bloco da data", async () => {
      await salvarDatasEspeciais(db, null, id, [fechado(HOJE)], HOJE, "cliente");
      const s = [await montarSistema(db, id, "P", AGORA)].flat();
      expect(s.find((b) => b.startsWith("Data e hora agora:"))).toContain("A EMPRESA ESTÁ FECHADA");
    });
  });
});
