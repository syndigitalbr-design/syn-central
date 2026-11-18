import { describe, expect, it } from "vitest";
import { lerEnv } from "./env";

const valido = {
  DATABASE_URL: "postgres://u:p@localhost:5432/painel",
  APP_SECRET_KEY: Buffer.alloc(32, 7).toString("base64"),
  EVOLUTION_URL: "https://evolution.exemplo.com",
  EVOLUTION_API_KEY: "chave-evolution",
  TELEGRAM_BOT_TOKEN: "123:abc",
};

describe("lerEnv", () => {
  it("aceita variáveis válidas e aplica padrão de SESSION_IDLE_MINUTES", () => {
    const env = lerEnv(valido);
    expect(env.SESSION_IDLE_MINUTES).toBe(30);
    expect(env.EVOLUTION_URL).toBe("https://evolution.exemplo.com");
  });

  it("falta APP_SECRET_KEY → erro citando o nome da variável", () => {
    const { APP_SECRET_KEY: _omitida, ...semChave } = valido;
    expect(() => lerEnv(semChave)).toThrow(/APP_SECRET_KEY/);
  });

  it("APP_SECRET_KEY que não tem 32 bytes é rejeitada", () => {
    expect(() =>
      lerEnv({ ...valido, APP_SECRET_KEY: Buffer.alloc(16).toString("base64") }),
    ).toThrow(/APP_SECRET_KEY/);
  });
});
