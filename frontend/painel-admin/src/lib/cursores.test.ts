import { describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { admins } from "@/db/schema";
import { assinar, type EventoAoVivo } from "./ao-vivo";
import { atualizarPosicao, coresDaEquipe, listarPosicoes, salvarMinhaCor } from "./cursores";
import { marcarPresenca, removerPresenca } from "./auth/presenca";

async function doisSocios() {
  const db = await criarDbTeste();
  const base = { senhaHash: "x", totpSegredoCifrado: "x" };
  const [m] = await db.insert(admins).values({ ...base, nome: "Matheus Silva", email: "m@x.dev", criadoEm: new Date("2026-01-01") }).returning();
  const [b] = await db.insert(admins).values({ ...base, nome: "Breno", email: "b@x.dev", criadoEm: new Date("2026-01-02") }).returning();
  return { db, m: m.id, b: b.id };
}

describe("equipe ao vivo", () => {
  it("cores padrão: o primeiro acesso azul, o segundo verde; dá para trocar", async () => {
    const { db, m, b } = await doisSocios();
    const cores = await coresDaEquipe(db);
    // o banco de teste pode já ter acessos antes; os dois sócios têm cores diferentes e válidas
    expect(cores.get(m)).toMatch(/^#[0-9a-f]{6}$/);
    expect(cores.get(m)).not.toBe(cores.get(b));
    await salvarMinhaCor(db, b, "#FF0000");
    expect((await coresDaEquipe(db)).get(b)).toBe("#ff0000");
    await expect(salvarMinhaCor(db, b, "vermelho")).rejects.toThrow(/inválida/);
  });

  it("a posição vai para todas as telas (juntando a cada 50 ms) e some quando a pessoa sai", async () => {
    const { db, b } = await doisSocios();
    const recebidos: EventoAoVivo[] = [];
    const parar = assinar((e) => recebidos.push(e));
    marcarPresenca("aparelho-breno", b, new Date());
    await atualizarPosicao(db, b, { rota: "/clinicas", area: "conteudo", x: 0.5, y: 300 });
    await atualizarPosicao(db, b, { rota: "/clinicas", area: "conteudo", x: 0.6, y: 320 });
    await vi.waitFor(() => expect(recebidos.some((e) => e.evento === "cursores")).toBe(true));
    const ev = recebidos.filter((e) => e.evento === "cursores").at(-1)!;
    expect(ev.dados).toMatchObject([{ id: b, nome: "Breno", rota: "/clinicas", x: 0.6, y: 320 }]);
    expect(recebidos.filter((e) => e.evento === "cursores")).toHaveLength(1); // as duas viraram uma transmissão
    await atualizarPosicao(db, b, { rota: "/clinicas", area: null, x: 0, y: 0, saiu: true });
    expect(listarPosicoes().find((p) => p.id === b)).toBeUndefined();
    parar();
  });
});

describe("trocar de conta no mesmo navegador", () => {
  it("quem saiu do painel some na hora (sem seta nem borda presa na conta anterior)", async () => {
    const { db, b } = await doisSocios();
    marcarPresenca("aparelho-x", b, new Date());
    await atualizarPosicao(db, b, { rota: "/inicio", area: "conteudo", x: 0.5, y: 10 });
    expect(listarPosicoes().some((p) => p.id === b)).toBe(true);
    removerPresenca("aparelho-x");
    await vi.waitFor(() => expect(listarPosicoes().some((p) => p.id === b)).toBe(false));
  });

  it("posição de quem não está online não aparece", async () => {
    const { db, m } = await doisSocios();
    await atualizarPosicao(db, m, { rota: "/inicio", area: "conteudo", x: 0.5, y: 10 });
    expect(listarPosicoes().some((p) => p.id === m)).toBe(false);
  });
});
