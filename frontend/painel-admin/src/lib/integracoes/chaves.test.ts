import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria, integracoes } from "@/db/schema";
import { lerChave, resumoChaves, salvarChave } from "./chaves";

let db: Db;
beforeEach(async () => {
  db = await criarDbTeste();
});

describe("chaves de API", () => {
  it("salva cifrada, lê de volta e vale mais que a do servidor", async () => {
    expect(await lerChave(db, "TELEGRAM_BOT_TOKEN")).toBe("123:falso"); // do servidor (teste)
    await salvarChave(db, null, "TELEGRAM_BOT_TOKEN", " 999:novo-token ");
    expect(await lerChave(db, "TELEGRAM_BOT_TOKEN")).toBe("999:novo-token");
    const [l] = await db.select().from(integracoes);
    expect(l.valorCifrado).not.toContain("novo-token");
  });

  it("valor vazio remove e volta a valer a do servidor", async () => {
    await salvarChave(db, null, "TELEGRAM_BOT_TOKEN", "999:x");
    await salvarChave(db, null, "TELEGRAM_BOT_TOKEN", "");
    expect(await lerChave(db, "TELEGRAM_BOT_TOKEN")).toBe("123:falso");
  });

  it("recusa nome desconhecido e endereço inválido", async () => {
    await expect(salvarChave(db, null, "SENHA_DO_BANCO", "x")).rejects.toThrow(/desconhecida/);
    await expect(salvarChave(db, null, "EVOLUTION_URL", "evolution.com")).rejects.toThrow(/https/);
  });

  it("resumo mostra só o final do segredo e a auditoria nunca guarda o valor", async () => {
    await salvarChave(db, null, "ANTHROPIC_API_KEY", "sk-ant-super-secreta-ABCD");
    const r = await resumoChaves(db);
    const ia = r.find((c) => c.nome === "ANTHROPIC_API_KEY")!;
    expect(ia).toMatchObject({ origem: "painel", visivel: "••••ABCD" });
    expect(JSON.stringify(r)).not.toContain("super-secreta");
    expect(JSON.stringify(await db.select().from(auditoria))).not.toContain("super-secreta");
    expect(r.find((c) => c.nome === "OPENAI_API_KEY")).toMatchObject({ origem: null, visivel: "" });
  });
});
