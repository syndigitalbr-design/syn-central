import { describe, expect, it } from "vitest";
import {
  blocoRegrasAgenda,
  diaFechado,
  duracaoDoServico,
  fichaParaCliente,
  limparConfig,
  progressoAgenda,
  resumoQuandoMarca,
} from "./agenda-config";
import { horariosLivres, livresComConfig } from "./agenda-ia";

// quinta 03/12/2026, 08:00 em Brasília
const agora = new Date("2026-12-03T11:00:00Z");
const horarios = {
  qui: [["09:00", "12:00"]] as [string, string][],
  sex: [["09:00", "12:00"]] as [string, string][],
};
const hora = (d: Date) =>
  new Date(d.getTime() - 3 * 3600_000).toISOString().slice(11, 16);

describe("base da agenda", () => {
  it("limpa o que vem da tela: tira linhas vazias, corrige números, ordena e inverte datas trocadas", () => {
    const c = limparConfig({
      servicos: [
        { nome: " Limpeza ", duracaoMin: "30" },
        { nome: "", duracaoMin: 20 },
        { nome: "Canal", duracaoMin: 9999 },
      ],
      profissionais: [{ nome: "Dra. Ana", funcao: "Dentista" }, { nome: "  " }],
      antecedenciaMin: -5,
      diasAFrente: 500,
      intervaloMin: "15",
      bloqueios: [
        { de: "2026-12-25", ate: "2026-12-20", motivo: "Natal" },
        { de: "ontem" },
        { de: "2026-12-10", ate: "", motivo: "" },
      ],
      pedir: ["nome", "cpf", "nome", "hackear"],
      combinados: {
        atraso: " 15 minutos de tolerância ",
        inventado: "x",
        pagamento: "",
      },
    });
    expect(c.servicos).toEqual([
      { nome: "Limpeza", duracaoMin: 30, preco: "", observacao: "" },
      { nome: "Canal", duracaoMin: 600, preco: "", observacao: "" },
    ]);
    expect(c.profissionais.map((p) => p.nome)).toEqual(["Dra. Ana"]);
    expect([c.antecedenciaMin, c.diasAFrente, c.intervaloMin]).toEqual([
      0, 60, 15,
    ]);
    expect(c.bloqueios).toEqual([
      { de: "2026-12-10", ate: "2026-12-10", motivo: "" },
      { de: "2026-12-25", ate: "2026-12-25", motivo: "Natal" },
    ]);
    expect(c.pedir).toEqual(["nome", "cpf"]);
    expect(c.combinados).toEqual({ atraso: "15 minutos de tolerância" });
  });

  it("dia fechado e duração do serviço pelo nome (sem ligar para acento ou maiúscula)", () => {
    expect(
      diaFechado("2026-12-24", [
        { de: "2026-12-24", ate: "2026-12-26", motivo: "" },
      ]),
    ).toBe(true);
    expect(
      diaFechado("2026-12-27", [
        { de: "2026-12-24", ate: "2026-12-26", motivo: "" },
      ]),
    ).toBe(false);
    const servicos = [
      { nome: "Avaliação", duracaoMin: 40, preco: "", observacao: "" },
    ];
    expect(duracaoDoServico("avaliacao", servicos, 60)).toBe(40);
    expect(duracaoDoServico("Avaliação inicial", servicos, 60)).toBe(40);
    expect(duracaoDoServico("Clareamento", servicos, 60)).toBe(60);
    expect(duracaoDoServico("", servicos, 60)).toBe(60);
  });

  it("a IA recebe serviços, quem atende, dias fechados futuros, o que pedir e os combinados", () => {
    const t = blocoRegrasAgenda(
      limparConfig({
        servicos: [{ nome: "Limpeza", duracaoMin: 30, preco: "R$ 150" }],
        profissionais: [
          { nome: "Dra. Ana", funcao: "Dentista", quando: "seg a qua" },
        ],
        bloqueios: [
          { de: "2026-11-01", ate: "2026-11-02", motivo: "passou" },
          { de: "2026-12-25", ate: "2026-12-25", motivo: "Natal" },
        ],
        pedir: ["nome", "convenio"],
        combinados: { atraso: "15 minutos" },
      }),
      "2026-12-03",
    );
    expect(t).toContain("- Limpeza: 30 min · R$ 150");
    expect(t).toContain("- Dra. Ana (Dentista): seg a qua");
    expect(t).toContain("- 25/12/2026 (Natal)");
    expect(t).not.toContain("passou");
    expect(t).toContain("nome completo, convênio ou particular");
    expect(t).toContain("- Atrasos: 15 minutos");
    expect(blocoRegrasAgenda(limparConfig({}), "2026-12-03")).toBe("");
  });

  it("horários livres respeitam a folga entre atendimentos e os dias fechados", () => {
    const sem = horariosLivres({
      ocupados: [],
      horarios,
      agora,
      duracaoMin: 60,
      dias: 1,
      antecedenciaMin: 0,
    });
    expect(sem.map(hora)).toEqual(["09:00", "10:00", "11:00"]);
    const comFolga = horariosLivres({
      ocupados: [],
      horarios,
      agora,
      duracaoMin: 60,
      dias: 1,
      antecedenciaMin: 0,
      intervaloMin: 30,
    });
    expect(comFolga.map(hora)).toEqual(["09:00", "10:30"]);
    const fechado = horariosLivres({
      ocupados: [],
      horarios,
      agora,
      duracaoMin: 60,
      dias: 2,
      antecedenciaMin: 0,
      bloqueios: [{ de: "2026-12-03", ate: "2026-12-03", motivo: "" }],
    });
    expect(
      fechado.every(
        (d) => hora(d) && d.getTime() > Date.parse("2026-12-04T00:00:00Z"),
      ),
    ).toBe(true);
    expect(fechado).toHaveLength(3);
  });

  it("serviço com outra duração ganha a lista própria de horários", () => {
    const cfg = limparConfig({
      servicos: [{ nome: "Canal", duracaoMin: 90 }],
      diasAFrente: 1,
      antecedenciaMin: 0,
    });
    const t = livresComConfig([], horarios, agora, 60, cfg);
    expect(t).toContain("Para Canal (90 minutos), use estes horários LIVRES:");
    expect(t).toContain("09:00, 10:30");
  });

  it("progresso mostra o que falta e a ficha tem as perguntas para o cliente", () => {
    const p = progressoAgenda(
      limparConfig({ servicos: [{ nome: "Limpeza", duracaoMin: 30 }] }),
      { iaPodeAgendar: true, temGoogle: false, temHorario: true },
    );
    expect(`${p.feitos}/${p.total}`).toBe("3/7");
    expect(p.itens.find((i) => i.id === "google")?.feito).toBe(false);
    // o essencial para a IA agendar sozinha: ligada, Google, horário e serviços
    expect(p.itens.filter((i) => i.essencial).map((i) => i.id)).toEqual(["ligada", "google", "horario", "servicos"]);
    expect(p.faltaEssencial.map((i) => i.id)).toEqual(["google"]);
    const ficha = fichaParaCliente("Clínica Sorriso");
    expect(ficha).toContain("Clínica Sorriso");
    expect(ficha).toContain("*2. Serviços*");
  });
});

describe("frase simples de quando a IA marca (03/12/2026)", () => {
  it("junta duração, antecedência, dias à frente e folga", () => {
    expect(resumoQuandoMarca(limparConfig({ antecedenciaMin: 60, diasAFrente: 7, intervaloMin: 0 }), 60)).toBe(
      "Exemplo: se alguém pedir horário agora, a IA oferece horários a partir de daqui a 1 hora até daqui a 7 dias. Cada atendimento ocupa 1 hora na agenda, e pode marcar um atendimento colado no outro.",
    );
    expect(resumoQuandoMarca(limparConfig({ antecedenciaMin: 1440, diasAFrente: 30, intervaloMin: 15 }), 45)).toBe(
      "Exemplo: se alguém pedir horário agora, a IA oferece horários a partir de daqui a 1 dia até daqui a 30 dias. Cada atendimento ocupa 45 minutos na agenda, e deixa 15 minutos livres entre um atendimento e outro.",
    );
    expect(resumoQuandoMarca(limparConfig({ antecedenciaMin: 0 }), 30)).toContain("já para agora");
  });
});
