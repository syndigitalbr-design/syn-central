import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras } from "@/db/schema";
import { lerConfigAgenda, salvarConfigAgenda } from "./agenda-config";
import { criarClinica } from "./clinicas";
import { conferirSincronia, lerSincronia, limparAjustes, resolverAjuste, sincroniaAtual } from "./sincronia-ia";
import type { ClienteIa } from "./simulador";

let db: Db;
let cli: string;

const ia = (itens: unknown[]) => {
  const create = vi.fn(async (_p: unknown) => ({ content: [{ type: "tool_use", name: "divergencias", input: { itens } }], usage: { input_tokens: 100, output_tokens: 50 }, stop_reason: "tool_use" }));
  return { create, deps: { criar: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa, chave: async () => "sk-teste" } };
};

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaIa).set({ prompt: "Limpeza de pele dura 1 hora e custa R$ 150. Não abrimos sábado." }).where(eq(clinicaIa.clinicaId, cli));
  await salvarConfigAgenda(db, null, cli, { servicos: [{ nome: "Limpeza de pele", duracaoMin: 30, preco: "R$ 120", observacao: "" }] });
  await db.update(clinicaRegras).set({ horarios: { sab: [["08:00", "12:00"]] } }).where(eq(clinicaRegras.clinicaId, cli));
});

describe("prompt × agenda: a IA aponta, o sistema aplica", () => {
  it("a IA recebe prompt + agenda + base, e as diferenças ficam guardadas para o prompt publicado", async () => {
    const f = ia([
      { tipo: "servico_duracao", explicacao: "No prompt: limpeza 1h · Na Agenda: 30 min", servico: "Limpeza de pele", duracaoMin: 60 },
      { tipo: "horario_dia", explicacao: "No prompt: sábado fechado · Na Agenda: aberto", dia: "sab", faixas: [] },
    ]);
    const s = await conferirSincronia(db, null, cli, f.deps);
    const pedido = f.create.mock.calls[0][0] as { messages: { content: string }[]; tool_choice: unknown };
    expect(pedido.tool_choice).toEqual({ type: "auto" }); // o Sonnet 5.5 não aceita "tool" (erro 400)
    expect(pedido.messages[0].content).toContain("Limpeza de pele dura 1 hora");
    expect(pedido.messages[0].content).toContain('"duracaoMin":30');
    expect(s.ajustes.map((a) => a.tipo)).toEqual(["servico_duracao", "horario_dia"]);
    expect(sincroniaAtual(await lerSincronia(db, cli), "Limpeza de pele dura 1 hora e custa R$ 150. Não abrimos sábado.")).toBe(true);
    expect(sincroniaAtual(await lerSincronia(db, cli), "outro prompt")).toBe(false);
  });

  it("'Usar o do prompt': o sistema corrige a Agenda (duração, preço, horário, combinado); 'Manter' não mexe", async () => {
    const f = ia([
      { tipo: "servico_duracao", explicacao: "duração", servico: "limpeza de pele", duracaoMin: 60 },
      { tipo: "servico_preco", explicacao: "preço", servico: "Limpeza de pele", preco: "R$ 150" },
      { tipo: "horario_dia", explicacao: "sábado", dia: "sab", faixas: [] },
      { tipo: "combinado", explicacao: "atraso", combinado: "atraso", texto: "Tolerância de 15 minutos." },
      { tipo: "servico_novo", explicacao: "novo", servico: "Peeling", duracaoMin: 45, preco: "R$ 200" },
      { tipo: "aviso", explicacao: "Prompt e base com endereços diferentes" },
    ]);
    const { ajustes } = await conferirSincronia(db, null, cli, f.deps);
    for (const a of ajustes.slice(0, 4)) await resolverAjuste(db, null, cli, a.id, true);
    await resolverAjuste(db, null, cli, ajustes[4].id, false);
    await expect(resolverAjuste(db, null, cli, ajustes[5].id, true)).rejects.toThrow(/só um aviso/);
    const cfg = await lerConfigAgenda(db, cli);
    expect(cfg.servicos).toEqual([{ nome: "Limpeza de pele", duracaoMin: 60, preco: "R$ 150", observacao: "" }]);
    expect(cfg.combinados.atraso).toBe("Tolerância de 15 minutos.");
    const [r] = await db.select().from(clinicaRegras).where(eq(clinicaRegras.clinicaId, cli));
    expect(r.horarios.sab).toEqual([]);
    expect((await lerSincronia(db, cli))!.ajustes.map((a) => a.estado)).toEqual(["aplicado", "aplicado", "aplicado", "aplicado", "ignorado", "aberto"]);
  });

  it("o que vem da IA com valor inválido é descartado (o sistema não aplica lixo)", () => {
    expect(
      limparAjustes([
        { tipo: "horario_dia", explicacao: "x", dia: "sab", faixas: [["25:00", "12:00"]] },
        { tipo: "servico_duracao", explicacao: "x", servico: "A", duracaoMin: -5 },
        { tipo: "apagar_tudo", explicacao: "x" },
        { tipo: "combinado", explicacao: "x", combinado: "senha", texto: "y" },
        { tipo: "dia_fechado", explicacao: "x", de: "2026-12-25", ate: "2026-12-24" },
        { tipo: "antecedencia", explicacao: "ok", antecedenciaMin: 120 },
      ]).map((a) => a.tipo),
    ).toEqual(["antecedencia"]);
  });

  it("IA fora do ar: guarda o erro e não quebra", async () => {
    const s = await conferirSincronia(db, null, cli, { criar: () => ({ beta: { messages: { create: async () => { throw new Error("sem rede"); } } } }) as unknown as ClienteIa, chave: async () => "k" });
    expect(s.erro).toBe("sem rede");
  });
});
