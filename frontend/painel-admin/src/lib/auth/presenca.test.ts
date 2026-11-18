import { beforeEach, describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { criarAdmin } from "./admins";
import { limparPresencas, marcarPresenca, quemEstaOnline, removerPresenca } from "./presenca";

const T0 = new Date("2026-11-18T12:00:00Z");
let db: Db;
let m: string;
let b: string;

beforeEach(async () => {
  limparPresencas();
  db = await criarDbTeste();
  ({ id: m } = await criarAdmin(db, { nome: "Matheus", email: "m@syn.com", senha: "Senha-Forte-26" }));
  ({ id: b } = await criarAdmin(db, { nome: "Breno", email: "b@syn.com", senha: "Senha-Forte-26" }));
});

describe("quem está online", () => {
  it("conta pessoas com sinal recente, agrupando aparelhos", async () => {
    marcarPresenca("pc-matheus", m, T0);
    marcarPresenca("cel-matheus", m, T0);
    expect((await quemEstaOnline(db, T0)).map((p) => [p.nome, p.aparelhos])).toEqual([["Matheus", 2]]);
    marcarPresenca("pc-breno", b, T0);
    expect((await quemEstaOnline(db, T0)).map((p) => p.nome)).toEqual(["Breno", "Matheus"]);
  });

  it("some depois de 45 s sem sinal ou na hora em que sai", async () => {
    marcarPresenca("pc-matheus", m, T0);
    expect(await quemEstaOnline(db, new Date(T0.getTime() + 30_000))).toHaveLength(1);
    expect(await quemEstaOnline(db, new Date(T0.getTime() + 50_000))).toHaveLength(0);
    marcarPresenca("pc-breno", b, T0);
    removerPresenca("pc-breno");
    expect((await quemEstaOnline(db, T0)).map((p) => p.nome)).toEqual(["Matheus"]);
  });
});
