import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { crmContatos, crmTarefas } from "@/db/schema";
import { criarContato } from "./crm";
import { linhaDoTempo, registrarInteracao } from "./crm-interacoes";

async function lead() {
  const db = await criarDbTeste();
  const id = await criarContato(db, null, { empresa: "Clínica Nova", etapa: "lead_frio" });
  const ler = async () => (await db.select().from(crmContatos).where(eq(crmContatos.id, id)))[0];
  return { db, id, ler };
}

describe("registrar contato com o lead", () => {
  it("lead ativo nunca fica sem próximo passo", async () => {
    const { db, id } = await lead();
    await expect(registrarInteracao(db, null, id, { tipo: "ligacao", resultado: "nao_atendeu" })).rejects.toThrow(/próximo passo/);
    // anotação solta pode
    await registrarInteracao(db, null, id, { tipo: "nota", conteudo: "Achei no Instagram" });
  });

  it("primeiro contato: muda de etapa, marca o último contato e cria o próximo passo na agenda", async () => {
    const { db, id, ler } = await lead();
    await registrarInteracao(db, null, id, { tipo: "whatsapp", resultado: "sem_resposta", proximoPasso: "2026-11-27T10:30" }, new Date("2026-11-25T15:00:00Z"));
    const l = await ler();
    // sem resposta: vai para "Não respondeu" (07/12/2026), não fica em "contato feito"
    expect(l.etapa).toBe("nao_respondeu");
    expect(l.ultimoContatoEm?.toISOString()).toBe("2026-11-25T15:00:00.000Z");
    expect(l.proximoFollowupEm?.toISOString()).toBe("2026-11-27T13:30:00.000Z"); // 10:30 em Brasília
    const tarefas = await db.select().from(crmTarefas).where(eq(crmTarefas.contatoId, id));
    expect(tarefas).toMatchObject([{ tipo: "followup", titulo: "Próximo passo: Clínica Nova" }]);
    const linha = await linhaDoTempo(db, id);
    expect(linha.map((x) => x.tipo)).toEqual(["nota", "whatsapp"]); // "mudou de etapa" + o contato
  });

  it("respondeu → Respondeu; agendou → Reunião marcada com a reunião na agenda", async () => {
    const { db, id, ler } = await lead();
    await registrarInteracao(db, null, id, { tipo: "whatsapp", resultado: "respondeu", proximoPasso: "2026-11-27T10:00" });
    expect((await ler()).etapa).toBe("respondeu");
    await registrarInteracao(db, null, id, { tipo: "ligacao", resultado: "agendou", proximoPasso: "2026-11-28T14:00" });
    expect((await ler()).etapa).toBe("reuniao");
    const reunioes = (await db.select().from(crmTarefas).where(eq(crmTarefas.contatoId, id))).filter((t) => t.tipo === "reuniao");
    expect(reunioes).toHaveLength(1);
    expect(reunioes[0].fim!.getTime() - reunioes[0].inicio.getTime()).toBe(30 * 60_000);
  });
});
