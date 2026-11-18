import { describe, expect, it, vi } from "vitest";
import { criarEasypanel, montarUso } from "./easypanel";

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

// formato real devolvido pelo Easypanel 2.38 (números de exemplo)
const SISTEMA = {
  cpuInfo: { count: 1, loadavg: [0.06, 0.1, 0.1], usedPercentage: 2 },
  diskInfo: { totalGb: "47.3", usedGb: "9.1", freeGb: "38.2", usedPercentage: "19.2", freePercentage: "80.8" },
  memInfo: { totalMemMb: 3910.04, usedMemMb: 1446.22, freeMemMb: 2463.82, usedMemPercentage: 36.99, freeMemPercentage: 63.01 },
  network: { inputMb: 0, outputMb: 0 },
  uptime: 232356.13,
};
const TABELA = [
  { projectName: "agenciadeia", serviceName: "evolution-api", stats: { cpu: { percent: 0 }, memory: { percent: 5.8, usage: 237 * 1024 * 1024 } } },
  { projectName: "agenciadeia", serviceName: "n8n", stats: { cpu: { percent: 0.128 }, memory: { percent: 10.62, usage: 435519488 } } },
  { projectName: "outro", serviceName: "coisa-nova", stats: {} },
];
const DISCOS = [{ projectName: "agenciadeia", serviceName: "n8n", size: 4 * 1024 * 1024 }];

describe("Easypanel: uso do servidor", () => {
  it("monta máquina e serviços, do que mais usa memória para o que menos usa", () => {
    const u = montarUso(SISTEMA, TABELA, DISCOS);
    expect(u.maquina).toEqual({
      nucleos: 1,
      cpuPct: 2,
      memTotalMb: 3910,
      memUsadaMb: 1446,
      memPct: 37,
      discoTotalGb: 47.3,
      discoUsadoGb: 9.1,
      discoPct: 19.2,
      ligadoHaSeg: 232356,
    });
    expect(u.servicos.map((s) => s.nome)).toEqual(["n8n", "Evolution", "coisa-nova"]);
    expect(u.servicos[0]).toMatchObject({ cpuPct: 0.1, memMb: 415, memPct: 10.6, discoMb: 4 });
    expect(u.servicos[1].discoMb).toBeNull();
    expect(u.servicos[2]).toMatchObject({ cpuPct: 0, memMb: 0, explicacao: "Serviço do projeto outro." });
  });

  it("junta a lista de serviços: parado aparece, link do Easypanel, senha nunca passa", () => {
    const lista = {
      projects: [{ name: "agenciadeia" }],
      services: [
        { name: "n8n", projectName: "agenciadeia", type: "app", env: "SEGREDO=1", token: "tok-secreto" },
        { name: "syn-central-db", projectName: "agenciadeia", type: "postgres", password: "senha-secreta" },
      ],
    };
    const u = montarUso(SISTEMA, TABELA, DISCOS, lista, "https://painel.teste");
    const parado = u.servicos.find((s) => s.servico === "syn-central-db");
    expect(parado).toMatchObject({ nome: "Banco da SYN Central", tipo: "Banco de dados", rodando: false, memMb: 0 });
    expect(u.servicos.at(-1)?.servico).toBe("syn-central-db"); // parados vão para o fim
    expect(u.servicos.find((s) => s.servico === "n8n")).toMatchObject({
      tipo: "Aplicativo",
      rodando: true,
      link: "https://painel.teste/projects/agenciadeia/app/n8n",
    });
    expect(JSON.stringify(u)).not.toMatch(/SEGREDO|tok-secreto|senha-secreta/);
  });

  it("resposta estranha não quebra a tela", () => {
    const u = montarUso(null, { erro: "x" }, "lixo");
    expect(u.servicos).toEqual([]);
    expect(u.maquina.nucleos).toBe(1);
  });

  it("busca com a chave no cabeçalho e segue sem o espaço em disco", async () => {
    const f = vi.fn<Fetch>(async (url) => {
      const u = String(url);
      if (u.endsWith("getStorageStats")) return new Response("{}", { status: 500 });
      return Response.json(u.endsWith("getLegacyMonitorSystemStats") ? SISTEMA : TABELA);
    });
    const u = await criarEasypanel({ url: "https://painel.teste/", token: "segredo", fetch: f as typeof fetch }).uso();
    expect(u.servicos).toHaveLength(3);
    expect(String(f.mock.calls[0][0])).toBe("https://painel.teste/api/getLegacyMonitorSystemStats");
    expect(new Headers(f.mock.calls[0][1]?.headers).get("authorization")).toBe("Bearer segredo");
    expect(f.mock.calls.every(([url]) => !String(url).includes("segredo"))).toBe(true);
  });

  it("chave recusada vira mensagem clara", async () => {
    const f = (async () => new Response("{}", { status: 401 })) as typeof fetch;
    await expect(criarEasypanel({ url: "https://p.teste", token: "x", fetch: f }).uso()).rejects.toThrow(/recusou a chave/);
  });
});
