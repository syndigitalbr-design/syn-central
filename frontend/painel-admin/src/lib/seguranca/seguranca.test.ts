import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { cifrar, decifrar } from "./cripto";
import { hashSenha, verificarSenha } from "./senha";
import { codigoTotp, gerarSegredoTotp, urlOtpauth, verificarTotp } from "./totp";

const chave = randomBytes(32);

describe("cripto (AES-256-GCM)", () => {
  it("ida e volta", () => {
    const c = cifrar("token-secreto-123", chave);
    expect(c.startsWith("v1:")).toBe(true);
    expect(c).not.toContain("token-secreto-123");
    expect(decifrar(c, chave)).toBe("token-secreto-123");
  });

  it("mesma entrada gera cifras diferentes (IV aleatório)", () => {
    expect(cifrar("x", chave)).not.toBe(cifrar("x", chave));
  });

  it("cifra adulterada lança erro", () => {
    const partes = cifrar("abc", chave).split(":");
    const dados = Buffer.from(partes[3], "base64");
    dados[0] ^= 1;
    partes[3] = dados.toString("base64");
    expect(() => decifrar(partes.join(":"), chave)).toThrow();
  });

  it("chave errada lança erro", () => {
    expect(() => decifrar(cifrar("abc", chave), randomBytes(32))).toThrow();
  });
});

describe("senha (scrypt)", () => {
  it("senha certa confere, errada não", async () => {
    const h = await hashSenha("Senha-Forte-2026!");
    expect(h).not.toContain("Senha-Forte");
    expect(await verificarSenha("Senha-Forte-2026!", h)).toBe(true);
    expect(await verificarSenha("senha-forte-2026!", h)).toBe(false);
  });

  it("hash malformado retorna false, não lança", async () => {
    expect(await verificarSenha("x", "lixo")).toBe(false);
  });
});

describe("TOTP (RFC 6238, SHA-1, 6 dígitos, 30 s)", () => {
  // segredo ASCII "12345678901234567890" em base32
  const rfc = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
  ])("vetor do RFC em T=%i → %s", (t, esperado) => {
    expect(codigoTotp(rfc, t * 1000)).toBe(esperado);
  });

  it("aceita janela ±1 e devolve o contador; ±2 rejeita", () => {
    const agora = 1234567890 * 1000;
    const contador = Math.floor(1234567890 / 30);
    expect(verificarTotp(rfc, codigoTotp(rfc, agora), agora)).toBe(contador);
    expect(verificarTotp(rfc, codigoTotp(rfc, agora - 30_000), agora)).toBe(contador - 1);
    expect(verificarTotp(rfc, codigoTotp(rfc, agora + 30_000), agora)).toBe(contador + 1);
    expect(verificarTotp(rfc, codigoTotp(rfc, agora - 60_000), agora)).toBeNull();
  });

  it("código com formato errado é rejeitado", () => {
    expect(verificarTotp(rfc, "12a456", 0)).toBeNull();
    expect(verificarTotp(rfc, "12345", 0)).toBeNull();
  });

  it("segredo novo é base32 com 32 caracteres e URL otpauth correta", () => {
    const s = gerarSegredoTotp();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    const url = urlOtpauth(s, "matheus@syngroup.online");
    expect(url).toContain("otpauth://totp/");
    expect(url).toContain(`secret=${s}`);
    expect(url).toContain("issuer=SYN");
  });
});
