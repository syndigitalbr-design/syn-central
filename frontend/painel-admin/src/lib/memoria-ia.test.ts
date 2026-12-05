import { describe, expect, it } from "vitest";
import { montarPedidoIa, notaDasAcoes } from "./simulador";
import { extrairSinais } from "./sinais-ia";

describe("memória do que a IA fez (05/12/2026)", () => {
  it("guarda o que ela marcou e manda junto da fala dela na próxima vez", () => {
    const nota = notaDasAcoes([
      { ok: false, texto: "ERRO: não está livre" },
      { ok: true, acao: "marcou", texto: "MARCADO de verdade na agenda: seg 07/12 às 09:00, Limpeza. Agora confirme para a pessoa." },
    ]);
    expect(nota).toBe("MARCADO de verdade na agenda: seg 07/12 às 09:00, Limpeza.");
    const p = montarPedidoIa("m", "x", [
      { de: "cliente", texto: "quero segunda 9h", em: "" },
      { de: "ia", texto: "Pronto, marcado!", em: "", nota },
    ], "confirma?");
    expect(p.messages[1].content).toContain("[[SYN:FEITO|MARCADO de verdade na agenda: seg 07/12 às 09:00");
    // se ela repetir a marca, some antes de chegar à pessoa
    expect(extrairSinais("Está marcado!\n[[SYN:FEITO|MARCADO]]").texto).toBe("Está marcado!");
  });
});
