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
