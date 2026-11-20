import { describe, expect, it, vi } from "vitest";
import { criarN8n, resumoSondagem } from "./n8n";

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;
const json = (status: number, corpo: unknown = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

/** n8n falso: responde conforme o caminho; guarda método e chave de cada chamada. */
function n8nFalso(rotas: Record<string, [number, unknown?]>) {
  const chamadas: { metodo: string; caminho: string; chave: string | null }[] = [];
  const f = vi.fn<Fetch>(async (url, init) => {
    const u = new URL(String(url));
    const caminho = `${u.pathname.replace("/api/v1", "")}${u.search}`;
    chamadas.push({ metodo: init?.method ?? "GET", caminho, chave: new Headers(init?.headers).get("x-n8n-api-key") });
    const r = rotas[caminho];
    return r ? json(r[0], r[1]) : json(404, { message: "not found" });
  });
  return { f: f as unknown as typeof fetch, chamadas };
}

const cfg = (f: typeof fetch) => ({ url: "https://n8n.teste/", chave: "segredo", fetch: f });

describe("n8n: sondagem de pastas (fase 0)", () => {
  it("lista de projetos liberada: usa o projeto pessoal e acha /projects/:projeto/folders", async () => {
    const { f, chamadas } = n8nFalso({
      "/projects?limit=50": [200, { data: [{ id: "p-time", name: "Time", type: "team" }, { id: "p1", name: "Matheus", type: "personal" }] }],
      "/projects/p1/folders": [200, { data: [{ id: "f1", name: "Testes" }] }],
    });
    const s = await criarN8n(cfg(f)).sondarPastas();
    expect(s).toMatchObject({ projeto: { id: "p1" }, projetoVeioDe: "projetos", rota: "/projects/:projeto/folders", quantasPastas: 1 });
    expect(resumoSondagem(s)).toBe("Pastas pela API: sim (/projects/:projeto/folders, 1 pasta no projeto).");
    // só leituras, sempre com a chave
    expect(chamadas.every((c) => c.metodo === "GET" && c.chave === "segredo")).toBe(true);
  });

  it("versão gratuita recusa a lista de projetos: pega o projeto pelo dono de um fluxo e tenta a 2ª rota", async () => {
    const { f } = n8nFalso({
      "/projects?limit=50": [403, { message: "license" }],
      "/workflows?limit=1": [200, { data: [{ id: "w1", shared: [{ projectId: "p9", project: { id: "p9", name: "Pessoal", type: "personal" } }] }] }],
      "/folders?projectId=p9": [200, { data: [] }],
    });
    const s = await criarN8n(cfg(f)).sondarPastas();
    expect(s).toMatchObject({ projeto: { id: "p9" }, projetoVeioDe: "fluxo", rota: "/folders?projectId=:projeto", quantasPastas: 0 });
    expect(s.tentativas).toEqual({ "/projects": 403, "/projects/:projeto/folders": 404, "/folders?projectId=:projeto": 200 });
  });

  it("sem rota de pastas: avisa e indica o plano B", async () => {
    const { f } = n8nFalso({ "/projects?limit=50": [200, { data: [{ id: "p1", type: "personal" }] }] });
    const s = await criarN8n(cfg(f)).sondarPastas();
    expect(s.rota).toBeNull();
    expect(resumoSondagem(s)).toMatch(/não encontrei a rota.*Plano B/);
  });

  it("não acha projeto nenhum", async () => {
    const { f } = n8nFalso({ "/projects?limit=50": [403], "/workflows?limit=1": [200, { data: [] }] });
    const s = await criarN8n(cfg(f)).sondarPastas();
    expect(resumoSondagem(s)).toBe("Não achei o projeto do n8n (/projects → 403).");
  });
});

describe("n8n: pastas e fluxos (fase 2)", () => {
  it("cria o fluxo do modelo dentro da pasta", async () => {
    const corpos: unknown[] = [];
    const f = vi.fn<Fetch>(async (_u, init) => (corpos.push(JSON.parse(String(init?.body))), json(200, { id: "w1" })));
    expect(await criarN8n(cfg(f as unknown as typeof fetch)).criarFluxo("Lógica — Bella", "pasta1")).toBe("w1");
    expect(corpos[0]).toMatchObject({ name: "Lógica — Bella", parentFolderId: "pasta1", settings: { executionOrder: "v1" } });
    expect((corpos[0] as { nodes: { type: string }[] }).nodes[0].type).toBe("n8n-nodes-base.executeWorkflowTrigger");
  });

  it("renomear manda o fluxo inteiro, só com as configurações que a API aceita", async () => {
    let corpoPut: Record<string, unknown> = {};
    const f = vi.fn<Fetch>(async (_u, init) => {
      if (init?.method === "PUT") return (corpoPut = JSON.parse(String(init.body))), json(200, {});
      return json(200, { id: "w1", name: "Lógica — A", nodes: [{ name: "x" }], connections: {}, settings: { executionOrder: "v1", binaryMode: "y" } });
    });
    await criarN8n(cfg(f as unknown as typeof fetch)).renomearFluxo("w1", "Lógica — B");
    expect(corpoPut).toEqual({ name: "Lógica — B", nodes: [{ name: "x" }], connections: {}, settings: { executionOrder: "v1" } });
  });

  it("apagar o que já não existe conta como feito (false)", async () => {
    const { f } = n8nFalso({});
    const n = criarN8n(cfg(f));
    expect(await n.apagarFluxo("w9")).toBe(false);
    expect(await n.apagarPasta("p1", "f9")).toBe(false);
    expect(await n.fluxo("w9")).toBeNull();
  });

  it("acha só fluxos com o nome exato e não arquivados", async () => {
    const { f } = n8nFalso({
      [`/workflows?name=${encodeURIComponent("Lógica — A")}&limit=50`]: [200, { data: [
        { id: "1", name: "Lógica — A" }, { id: "2", name: "Lógica — AB" }, { id: "3", name: "Lógica — A", isArchived: true },
      ] }],
    });
    expect((await criarN8n(cfg(f)).fluxosComNome("Lógica — A")).map((w) => w.id)).toEqual(["1"]);
  });
});

describe("n8n: listar pastas", () => {
  it("chama /projects/:projeto/folders sem parâmetros (com ?limit o n8n 2.47 responde 400)", async () => {
    const { f, chamadas } = n8nFalso({ "/projects/p1/folders": [200, { data: [{ id: "f1", name: "Cliente — A" }] }] });
    expect(await criarN8n(cfg(f)).pastas("p1")).toEqual([{ id: "f1", nome: "Cliente — A" }]);
    expect(chamadas[0].caminho).toBe("/projects/p1/folders");
  });

  it("erro mostra o motivo que o n8n mandou", async () => {
    const { f } = n8nFalso({ "/projects/p1/folders": [400, { message: "request/query must NOT have additional properties" }] });
    await expect(criarN8n(cfg(f)).pastas("p1")).rejects.toThrow(/erro 400: request\/query must NOT/);
  });
});
