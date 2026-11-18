import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/** Parâmetros do scrypt (N=2^15 usa ~32 MB por hash). */
const N = 32768;
const R = 8;
const P = 1;
const TAMANHO = 64;

function derivar(senha: string, sal: Buffer, n: number, r: number, p: number) {
  return new Promise<Buffer>((ok, erro) =>
    scrypt(senha, sal, TAMANHO, { N: n, r, p, maxmem: 128 * n * r * 2 }, (e, k) =>
      e ? erro(e) : ok(k),
    ),
  );
}

/** Formato: scrypt$N$r$p$<sal base64>$<hash base64> */
export async function hashSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const k = await derivar(senha, sal, N, R, P);
  return ["scrypt", N, R, P, sal.toString("base64"), k.toString("base64")].join("$");
}

export async function verificarSenha(senha: string, hash: string): Promise<boolean> {
  const partes = hash.split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [, n, r, p, sal, esperado] = partes;
  const alvo = Buffer.from(esperado, "base64");
  try {
    const k = await derivar(senha, Buffer.from(sal, "base64"), +n, +r, +p);
    return k.length === alvo.length && timingSafeEqual(k, alvo);
  } catch {
    return false;
  }
}
