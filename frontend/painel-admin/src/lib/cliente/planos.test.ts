import { describe, expect, it } from "vitest";
import { FOLLOWUP_MAX } from "@/lib/ia-followup";
import { CONVITE, exigirAcesso, nivelDoPlano, temAcesso } from "./planos";

describe("painel do cliente: o que cada plano libera", () => {
  it("lê o plano escrito no admin (inclusive nomes antigos)", () => {
    expect(nivelDoPlano("SYN START")).toBe("start");
    expect(nivelDoPlano("SYN PRO")).toBe("pro");
    expect(nivelDoPlano("Professional")).toBe("pro");
    expect(nivelDoPlano("SYN ELITE")).toBe("elite");
    expect(nivelDoPlano("SYN PERSONALIZADO")).toBe("elite");
  });

  it("sem plano escolhido, nada fica bloqueado (cliente antigo não perde acesso)", () => {
    for (const p of [null, undefined, "", "Plano X"]) {
      expect(temAcesso(p, "crm")).toBe(true);
      expect(temAcesso(p, "relatorioCompleto")).toBe(true);
    }
  });

  it("START: só o básico; PRO: + relatório completo; ELITE: tudo", () => {
    const tabela = (p: string) => ({ rel: temAcesso(p, "relatorioCompleto"), bi: temAcesso(p, "bi"), crm: temAcesso(p, "crm"), fu: temAcesso(p, "followup") });
    expect(tabela("SYN START")).toEqual({ rel: false, bi: false, crm: false, fu: false });
    expect(tabela("SYN PRO")).toEqual({ rel: true, bi: true, crm: false, fu: false });
    expect(tabela("SYN ELITE")).toEqual({ rel: true, bi: true, crm: true, fu: true });
  });

  it("pelo servidor, o recurso bloqueado recusa com o nome do plano certo", () => {
    expect(() => exigirAcesso("SYN START", "crm")).toThrow("SYN ELITE");
    expect(() => exigirAcesso("SYN START", "relatorioCompleto")).toThrow("SYN PRO");
    expect(() => exigirAcesso("SYN ELITE", "crm")).not.toThrow();
  });

  it("o convite do follow-up fala o número certo de tentativas", () => {
    expect(CONVITE.followup.ganhos.join(" ")).toContain(`Até ${FOLLOWUP_MAX} tentativas`);
  });
});
