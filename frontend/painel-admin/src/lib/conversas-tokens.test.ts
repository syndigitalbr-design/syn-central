import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import {
  contatos,
  conversas,
  gastosIa,
  mensagens,
  respostasIa,
} from "@/db/schema";
import { criarClinica } from "./clinicas";
import { gastoIaConversas, historicoDoContato } from "./conversas";

describe("tokens da IA em Conversas", () => {
  it("cada resposta da IA mostra os tokens; soma por conversa e do cliente inteiro", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, {
      nome: "Bella",
      nicho: "estetica",
    });
    const conversa = async (tel: string, tokensResp: number[]) => {
      const [c] = await db
        .insert(contatos)
        .values({ clinicaId: id, telefone: tel })
        .returning();
      const [cv] = await db
        .insert(conversas)
        .values({ clinicaId: id, contatoId: c.id })
        .returning();
      for (const t of tokensResp) {
        const [entrada] = await db
          .insert(mensagens)
          .values({
            clinicaId: id,
            conversaId: cv.id,
            direcao: "entrada",
            origem: "paciente",
            texto: "oi",
          })
          .returning();
        const [saida] = await db
          .insert(mensagens)
          .values({
            clinicaId: id,
            conversaId: cv.id,
            direcao: "saida",
            origem: "ia",
            texto: "olá",
          })
          .returning();
        await db
          .insert(respostasIa)
          .values({
            mensagemId: entrada.id,
            respostaMensagemId: saida.id,
            clinicaId: id,
            conversaId: cv.id,
            status: "respondida",
            tokensEntrada: t,
            tokensSaida: 10,
            custoMicrodolares: 100,
          });
        // o livro de gastos (03/12/2026) é o que as telas somam
        await db
          .insert(gastosIa)
          .values({
            clinicaId: id,
            conversaId: cv.id,
            contatoId: c.id,
            tipo: "resposta",
            tokensEntrada: t,
            tokensSaida: 10,
            custoMicrodolares: 100,
          });
      }
      return c.id;
    };
    const maria = await conversa("5511999990000", [1000, 2000]);
    await conversa("5511988880000", [500]);
    const hist = await historicoDoContato(db, { tipo: "clinica", id }, maria);
    expect(
      hist.filter((m) => m.origem === "ia").map((m) => Number(m.tokens)),
    ).toEqual([1010, 2010]);
    expect(hist.find((m) => m.origem === "paciente")!.tokens).toBeNull();
    expect(await gastoIaConversas(db, id, maria)).toEqual({
      tokens: 3020,
      lidos: 3000,
      escritos: 20,
      micro: 200,
      respostas: 2,
    });
    expect(await gastoIaConversas(db, id)).toEqual({
      tokens: 3530,
      lidos: 3500,
      escritos: 30,
      micro: 300,
      respostas: 3,
    });
    // apagar as conversas NÃO apaga o gasto (03/12/2026)
    await db.delete(conversas);
    expect(await gastoIaConversas(db, id)).toEqual({
      tokens: 3530,
      lidos: 3500,
      escritos: 30,
      micro: 300,
      respostas: 3,
    });
  });
});
