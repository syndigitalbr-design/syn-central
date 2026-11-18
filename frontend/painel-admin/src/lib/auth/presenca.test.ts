import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { criarAdmin } from "./admins";
import { marcarPresenca, quemEstaOnline } from "./presenca";
import { entrarComSenha, sessaoAtual } from "./servico";

const T0 = new Date("2026-11-18T12:00:00Z");
let db: Db;

async function logar(email: string) {
  const r = await entrarComSenha(db, email, "Senha-Forte-26", T0);
  if (!r.ok) throw new Error("deveria logar");
  return r.token;
}

beforeEach(async () => {
  db = await criarDbTeste();
  await criarAdmin(db, { nome: "Matheus", email: "m@syn.com", senha: "Senha-Forte-26" });
  await criarAdmin(db, { nome: "Breno", email: "b@syn.com", senha: "Senha-Forte-26" });
});

describe("quem está online", () => {
  it("conta pessoas com sinal recente, agrupando aparelhos", async () => {
    const m1 = await logar("m@syn.com");
    const m2 = await logar("m@syn.com");
    const b = await logar("b@syn.com");
    await marcarPresenca(db, m1, T0);
    await marcarPresenca(db, m2, T0);
    expect((await quemEstaOnline(db, T0)).map((p) => [p.nome, p.aparelhos])).toEqual([["Matheus", 2]]);
    await marcarPresenca(db, b, T0);
    expect((await quemEstaOnline(db, T0)).map((p) => p.nome)).toEqual(["Breno", "Matheus"]);
  });

  it("some depois de 45 s sem sinal", async () => {
    const m = await logar("m@syn.com");
    await marcarPresenca(db, m, T0);
    expect(await quemEstaOnline(db, new Date(T0.getTime() + 30_000))).toHaveLength(1);
    expect(await quemEstaOnline(db, new Date(T0.getTime() + 50_000))).toHaveLength(0);
  });

  it("sinal de presença não renova o prazo do login", async () => {
    const m = await logar("m@syn.com");
    await marcarPresenca(db, m, new Date(T0.getTime() + 29 * 60_000));
    expect(await sessaoAtual(db, m, new Date(T0.getTime() + 31 * 60_000), 30)).toBeNull();
  });
});
