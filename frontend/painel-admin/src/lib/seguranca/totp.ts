import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PASSO_S = 30;
const DIGITOS = 6;
const JANELA = 1;

function paraBase32(buf: Buffer): string {
  let bits = 0;
  let valor = 0;
  let saida = "";
  for (const byte of buf) {
    valor = (valor << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      saida += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) saida += ALFABETO[(valor << (5 - bits)) & 31];
  return saida;
}

function deBase32(texto: string): Buffer {
  let bits = 0;
  let valor = 0;
  const bytes: number[] = [];
  for (const ch of texto.replace(/=+$/, "").toUpperCase()) {
    const i = ALFABETO.indexOf(ch);
    if (i < 0) throw new Error("Segredo TOTP inválido");
    valor = (valor << 5) | i;
    bits += 5;
    if (bits >= 8) {
      bytes.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function hotp(chave: Buffer, contador: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(contador));
  const h = createHmac("sha1", chave).update(msg).digest();
  const off = h[h.length - 1] & 0xf;
  const bin = h.readUInt32BE(off) & 0x7fffffff;
  return String(bin % 10 ** DIGITOS).padStart(DIGITOS, "0");
}

/** Segredo novo: 20 bytes aleatórios → 32 caracteres base32. */
export function gerarSegredoTotp(): string {
  return paraBase32(randomBytes(20));
}

/** Código do momento `quando` (ms desde 1970). */
export function codigoTotp(segredo: string, quando: number): string {
  return hotp(deBase32(segredo), Math.floor(quando / 1000 / PASSO_S));
}

/** Devolve o contador aceito (para anti-replay) ou null. Janela ±1 passo. */
export function verificarTotp(segredo: string, codigo: string, agora: number): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  const chave = deBase32(segredo);
  const base = Math.floor(agora / 1000 / PASSO_S);
  for (let d = -JANELA; d <= JANELA; d++) {
    const esperado = Buffer.from(hotp(chave, base + d));
    if (timingSafeEqual(esperado, Buffer.from(codigo))) return base + d;
  }
  return null;
}

export function urlOtpauth(segredo: string, conta: string): string {
  const rotulo = encodeURIComponent(`SYN Painel:${conta}`);
  return `otpauth://totp/${rotulo}?secret=${segredo}&issuer=SYN&algorithm=SHA1&digits=6&period=30`;
}
