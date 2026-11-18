/**
 * Cria um admin do painel (só Matheus e Breno).
 * Uso:  npm run admin:criar -- "Nome" email@exemplo.com
 * A senha é pedida no terminal (não aparece na tela nem fica no histórico).
 */
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import QRCode from "qrcode";

if (existsSync(".env")) process.loadEnvFile(".env");

/** Lê respostas do terminal sem mostrar o que é digitado. */
function criarLeitor() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  let mostrando = true;
  (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s) => {
    if (mostrando) process.stdout.write(s);
  };
  // fila: funciona digitando ou recebendo as linhas de uma vez
  const linhas: string[] = [];
  let esperando: ((l: string) => void) | null = null;
  rl.on("line", (l) => {
    process.stdout.write("\n");
    if (esperando) {
      const f = esperando;
      esperando = null;
      f(l);
    } else linhas.push(l);
  });
  const perguntar = (texto: string) => {
    mostrando = true;
    process.stdout.write(texto);
    mostrando = false;
    const pronta = linhas.shift();
    return pronta !== undefined
      ? Promise.resolve(pronta)
      : new Promise<string>((ok) => (esperando = ok));
  };
  return { perguntar, fechar: () => rl.close() };
}

async function main() {
  const [nome, email] = process.argv.slice(2);
  if (!nome || !email) {
    console.error('Uso: npm run admin:criar -- "Nome" email@exemplo.com');
    process.exit(1);
  }
  const leitor = criarLeitor();
  const senha = await leitor.perguntar("Senha (mín. 12 caracteres): ");
  const confirma = await leitor.perguntar("Repita a senha: ");
  leitor.fechar();
  if (senha !== confirma) {
    console.error("As senhas não conferem.");
    process.exit(1);
  }

  const { abrirDb } = await import("../src/db");
  const { env } = await import("../src/lib/env");
  const { criarAdmin } = await import("../src/lib/auth/admins");
  const db = await abrirDb(env().DATABASE_URL);
  const r = await criarAdmin(db, { nome, email, senha });

  console.log("\nAdmin criado. Agora, no celular, abra o Google Authenticator (ou similar),");
  console.log('toque em "+" e escaneie o QR abaixo:\n');
  console.log(await QRCode.toString(r.otpauth, { type: "terminal", small: true }));
  console.log("Se preferir digitar, a chave é:", r.segredo.match(/.{4}/g)!.join(" "));
  console.log("\nGuarde essa chave num lugar seguro. Ela não será mostrada de novo.");
  process.exit(0);
}

main().catch((e) => {
  console.error("Erro:", e instanceof Error ? e.message : e);
  process.exit(1);
});
