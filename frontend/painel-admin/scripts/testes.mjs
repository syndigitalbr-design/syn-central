// Roda o Vitest com a letra do disco em MAIÚSCULA (só faz diferença no Windows).
//
// Por quê: quando o terminal abre a pasta como "c:\..." (o VS Code e o Git Bash às vezes fazem
// isso), o Vitest se perde entre "c:" e "C:" e TODO teste falha com
// "Cannot read properties of undefined (reading 'config')". Com "C:\..." funciona.
// No Linux (GitHub Actions, servidor) nada muda.
//
// Uso: npm test            (todos os testes)
//      npm test -- src/lib/site   (só uma parte; o que vier depois do "--" vai para o Vitest)
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const maiuscula = (p) => p.replace(/^[a-z]:/, (d) => d.toUpperCase());
const vitest = maiuscula(path.join(path.dirname(require.resolve("vitest/package.json")), "vitest.mjs"));
const pasta = maiuscula(process.cwd());

// `env` copiado de propósito: assim o Windows monta um ambiente novo, sem a variável escondida "=C:"
// (a pasta atual de cada disco), que vem do terminal com a letra minúscula e estraga o `cwd`.
const r = spawnSync(process.execPath, [vitest, "run", ...process.argv.slice(2)], {
  cwd: pasta,
  env: { ...process.env },
  stdio: "inherit",
});
process.exit(r.status ?? 1);
