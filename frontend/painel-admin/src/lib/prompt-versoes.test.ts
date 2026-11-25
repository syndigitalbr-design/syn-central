import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { autosalvarRascunho, publicarPrompt } from "./prompt-versoes";

let db: Db;
let id: string;
const ia = async () => (await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, id)))[0];

beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
});

describe("prompt publicado nunca some da tela", () => {
  it("rascunho vazio não é guardado (o publicado continua aparecendo)", async () => {
    await publicarPrompt(db, null, id, "Você é a Bia.");
    await autosalvarRascunho(db, null, id, "");
    await autosalvarRascunho(db, null, id, "   \n");
    expect(await ia()).toMatchObject({ prompt: "Você é a Bia.", promptRascunho: null });
  });

  it("publicar limpa o rascunho e quem estava editando", async () => {
    await autosalvarRascunho(db, null, id, "Versão nova");
    await publicarPrompt(db, null, id, "Versão nova");
    expect(await ia()).toMatchObject({ prompt: "Versão nova", promptRascunho: null, promptRascunhoPor: null, promptRascunhoEm: null });
  });
});
