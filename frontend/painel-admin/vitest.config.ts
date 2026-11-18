import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // banco embutido + scrypt são lentos quando vários testes rodam juntos
    testTimeout: 30_000,
    // poucos de cada vez: cada teste sobe um banco embutido (pesado)
    maxWorkers: 2,
    hookTimeout: 30_000,
    // valores falsos, só para os testes (nenhum é segredo real)
    env: {
      DATABASE_URL: "pglite://memoria",
      APP_SECRET_KEY: Buffer.alloc(32, 9).toString("base64"),
      EVOLUTION_URL: "https://evolution.teste.local",
      EVOLUTION_API_KEY: "chave-falsa-evolution",
      TELEGRAM_BOT_TOKEN: "123:falso",
      SESSION_IDLE_MINUTES: "30",
    },
  },
});
