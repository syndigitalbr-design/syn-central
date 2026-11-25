import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { adicionarNaBase, BLOCO_SEM_AGENDA, definirAgenda, lerComportamento, montarSistema, salvarCategoria } from "./ia-contexto";
import { montarPedidoIa } from "./simulador";

let db: Db;
let id: string;
beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
});

describe("o que vai para a IA junto com o prompt", () => {
  it("nada configurado e agenda ligada: só o prompt, exatamente como foi escrito", async () => {
    await definirAgenda(db, null, id, true);
    expect(await montarSistema(db, id, "Você é a Bia.")).toBe("Você é a Bia.");
  });

  it("agenda desligada (padrão): a regra 'não agende' vai antes, o prompt intacto por último", async () => {
    const s = await montarSistema(db, id, "Você é a Bia. Agende tudo!");
    expect(s).toEqual([BLOCO_SEM_AGENDA, "Você é a Bia. Agende tudo!"]);
  });

  it("comportamento (vale para todos) e base de dados do cliente entram em blocos; o prompt é o último", async () => {
    await definirAgenda(db, null, id, true);
    const [tom] = await lerComportamento(db);
    await salvarCategoria(db, null, tom.id, { nome: "Tom de voz", texto: "Simpática e direta.", ativo: true });
    await adicionarNaBase(db, null, id, { nome: "Tabela de preços", texto: "Limpeza: R$ 150", origem: "texto" });
    const s = (await montarSistema(db, id, "Você é a Bia.")) as string[];
    expect(s).toHaveLength(3);
    expect(s[0]).toContain("Simpática e direta.");
    expect(s[1]).toContain("### Tabela de preços\nLimpeza: R$ 150");
    expect(s[2]).toBe("Você é a Bia.");
    const pedido = montarPedidoIa("claude-haiku-5-5", s, [], "Quanto custa?");
    expect(pedido.system).toEqual([
      { type: "text", text: s[0] },
      { type: "text", text: s[1] },
      { type: "text", text: "Você é a Bia.", cache_control: { type: "ephemeral" } },
    ]);
  });

  it("categoria desligada não vai", async () => {
    await definirAgenda(db, null, id, true);
    const [tom] = await lerComportamento(db);
    await salvarCategoria(db, null, tom.id, { nome: "Tom de voz", texto: "Formal.", ativo: false });
    expect(await montarSistema(db, id, "P")).toBe("P");
    const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, id));
    expect(ia.agendaLigada).toBe(true);
  });
});
