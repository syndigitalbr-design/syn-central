import { beforeEach, describe, expect, it } from "vitest";
import { comLimiteDeLogin, ipDe, JANELA_MS, MAX_POR_IP, MAX_SIMULTANEOS, zerarLimiteLogin } from "./limite-login";

beforeEach(() => zerarLimiteLogin());

describe("limite de tentativas de login (auditoria 27/11/2026)", () => {
  it("o mesmo IP tenta até 20 vezes em 15 min; depois espera; outro IP não é afetado", async () => {
    const T0 = 1_000_000;
    for (let i = 0; i < MAX_POR_IP; i++) expect((await comLimiteDeLogin("1.1.1.1", async () => "x", T0 + i)).ok).toBe(true);
    expect(await comLimiteDeLogin("1.1.1.1", async () => "x", T0 + 100)).toEqual({ ok: false, motivo: "muitas_tentativas" });
    expect((await comLimiteDeLogin("2.2.2.2", async () => "x", T0 + 100)).ok).toBe(true);
    // passou a janela: libera de novo
    expect((await comLimiteDeLogin("1.1.1.1", async () => "x", T0 + JANELA_MS + 50)).ok).toBe(true);
  });

  it("no máximo 4 senhas conferidas ao mesmo tempo (protege a memória do servidor)", async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    const presas = Array.from({ length: MAX_SIMULTANEOS }, (_, i) => comLimiteDeLogin(`10.0.0.${i}`, () => espera));
    expect(await comLimiteDeLogin("10.0.0.99", async () => "x")).toEqual({ ok: false, motivo: "ocupado" });
    soltar();
    await Promise.all(presas);
    expect((await comLimiteDeLogin("10.0.0.99", async () => "x")).ok).toBe(true);
  });

  it("um erro dentro do login libera a vaga", async () => {
    await expect(comLimiteDeLogin("3.3.3.3", async () => Promise.reject(new Error("falhou")))).rejects.toThrow("falhou");
    for (let i = 0; i < MAX_SIMULTANEOS; i++) expect((await comLimiteDeLogin(`4.4.4.${i}`, async () => 1)).ok).toBe(true);
  });

  it("IP: Cloudflare primeiro, depois X-Forwarded-For", () => {
    expect(ipDe(new Headers({ "cf-connecting-ip": "9.9.9.9", "x-forwarded-for": "8.8.8.8" }))).toBe("9.9.9.9");
    expect(ipDe(new Headers({ "x-forwarded-for": "8.8.8.8, 10.0.0.1" }))).toBe("8.8.8.8");
    expect(ipDe(new Headers())).toBe("desconhecido");
  });
});
