import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { crmContatos } from "@/db/schema";
import { corrigirSaudacao, escreverFollowup, lerModeloMensagem, MODELO_PADRAO_MENSAGEM, salvarModeloMensagem, saudacao } from "./crm-ia-followup";
import type { ClienteIa } from "./simulador";

// horário de Brasília = UTC-3
const as = (hhmm: string) => new Date(`2026-12-07T${hhmm}:00-03:00`);

describe("mensagem da IA com o modelo da SYN (07/12/2026)", () => {
  it("saudação pelo horário: bom dia até 12h, boa tarde de 12h01 até 18h59, boa noite das 19h", () => {
    expect(saudacao(as("00:00"))).toBe("Bom dia");
    expect(saudacao(as("12:00"))).toBe("Bom dia");
    expect(saudacao(as("12:01"))).toBe("Boa tarde");
    expect(saudacao(as("18:59"))).toBe("Boa tarde");
    expect(saudacao(as("19:00"))).toBe("Boa noite");
    expect(saudacao(as("23:59"))).toBe("Boa noite");
    expect(corrigirSaudacao("Bom dia, tudo bem?", as("20:00"))).toBe("Boa noite, tudo bem?");
  });

  it("lê a ficha, segue o modelo salvo, usa o nome de quem envia e corrige a saudação", async () => {
    const db = await criarDbTeste();
    expect(await lerModeloMensagem(db)).toBe(MODELO_PADRAO_MENSAGEM);
    await salvarModeloMensagem(db, null, "Oi, aqui é o Matheus da SYN. Teste de modelo.");
    const [l] = await db
      .insert(crmContatos)
      .values({ empresa: "Clínica Bela", nicho: "Clínica de estética", observacoes: "Atende só mulheres", porque: "Muitas avaliações" })
      .returning();
    let pedido = "";
    const cliente = {
      beta: {
        messages: {
          create: async (p: { messages: { content: string }[] }) => {
            pedido = p.messages[0].content;
            return { stop_reason: "end_turn", content: [{ type: "text", text: "Bom dia, tudo bem? Aqui é o Breno." }] };
          },
        },
      },
    } as unknown as ClienteIa;
    const texto = await escreverFollowup(db, cliente, l.id, "whatsapp", "", { quem: "Breno", agora: as("15:00") });
    expect(texto).toBe("Boa tarde, tudo bem? Aqui é o Breno.");
    expect(pedido).toContain("Teste de modelo.");
    expect(pedido).toContain("Atende só mulheres");
    expect(pedido).toContain("Muitas avaliações");
    expect(pedido).toContain('"Boa tarde"');
    expect(pedido).toContain("se chama Breno");
    // vazio volta ao padrão
    await salvarModeloMensagem(db, null, "  ");
    expect(await lerModeloMensagem(db)).toBe(MODELO_PADRAO_MENSAGEM);
  });
});
