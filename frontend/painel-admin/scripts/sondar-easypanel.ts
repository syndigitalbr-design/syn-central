/**
 * Mostra o FORMATO das respostas de uso do Easypanel (nomes dos campos e exemplos de
 * números), para montar a tela do Servidor. Não mostra a chave. Não grava no banco.
 * Uso: npx tsx scripts/sondar-easypanel.ts
 */
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

function formato(v: unknown, prof = 0): unknown {
  if (prof > 4) return "…";
  if (Array.isArray(v)) return v.length ? [`${v.length} itens; o 1º:`, formato(v[0], prof + 1)] : [];
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).slice(0, 25).map(([k, x]) => [k, formato(x, prof + 1)]));
  }
  if (typeof v === "string") return v.length > 40 ? `${v.slice(0, 40)}…` : v;
  return v;
}

async function main() {
  const { abrirDb } = await import("../src/db");
  const { lerChave } = await import("../src/lib/integracoes/chaves");
  const db = await abrirDb(process.env.DATABASE_URL!);
  const base = (await lerChave(db, "EASYPANEL_URL"))?.replace(/\/+$/, "");
  const token = await lerChave(db, "EASYPANEL_API_TOKEN");
  if (!base || !token) {
    console.log("Falta o endereço ou a chave do Easypanel em Configurações → APIs.");
    process.exit(1);
  }
  for (const rota of ["getLegacyMonitorSystemStats", "getMonitorTableData", "getAllServicesStats", "getStorageStats"]) {
    const r = await fetch(`${base}/api/${rota}`, { headers: { authorization: `Bearer ${token}` } });
    const corpo = await r.json().catch(() => null);
    console.log(`\n== ${rota} (HTTP ${r.status})`);
    console.log(JSON.stringify(formato(corpo), null, 1).slice(0, 2500));
  }
  // sai sem fechar o banco: assim não grava nada por cima da cópia do painel
  process.exit(0);
}

main().catch((e) => {
  console.error("Erro:", e instanceof Error ? e.message : e);
  process.exit(1);
});
