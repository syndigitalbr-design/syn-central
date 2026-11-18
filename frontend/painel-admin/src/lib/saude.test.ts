import { describe, expect, it } from "vitest";
import { checarServicos } from "./saude";

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

describe("checarServicos", () => {
  it("serviço que responde (mesmo 404) está no ar; 5xx, erro de rede e demora não", async () => {
    const f: Fetch = (url, init) => {
      const u = String(url);
      if (u.includes("ok")) return Promise.resolve(new Response("{}", { status: 200 }));
      if (u.includes("404")) return Promise.resolve(new Response("", { status: 404 }));
      if (u.includes("502")) return Promise.resolve(new Response("", { status: 502 }));
      if (u.includes("rede")) return Promise.reject(new TypeError("fetch failed"));
      return new Promise((_, rej) => init?.signal?.addEventListener("abort", () => rej(init.signal!.reason)));
    };
    const r = await checarServicos(
      [
        { nome: "A", url: "https://ok.teste" },
        { nome: "B", url: "https://404.teste" },
        { nome: "C", url: "https://502.teste" },
        { nome: "D", url: "https://rede.teste" },
        { nome: "E", url: "https://lento.teste" },
      ],
      { fetch: f as typeof fetch, timeoutMs: 50 },
    );
    expect(r.map((s) => [s.nome, s.ok])).toEqual([
      ["A", true],
      ["B", true],
      ["C", false],
      ["D", false],
      ["E", false],
    ]);
    expect(r[0].ms).toBeGreaterThanOrEqual(0);
    expect(r[4].detalhe).toMatch(/demorou/);
  });
});
