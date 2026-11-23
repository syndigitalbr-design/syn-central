/**
 * Preenche o banco de TESTE do PC com dados de exemplo (clínica, conversas, números).
 * Uso: npm run exemplo   (com o painel desligado; só funciona com DATABASE_URL pglite)
 */
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.startsWith("pglite://")) {
    console.error("Este script só roda no banco de teste do PC (DATABASE_URL=pglite://...).");
    process.exit(1);
  }
  const { abrirDb } = await import("../src/db");
  const { contatos, conversas, eventos, mensagens } = await import("../src/db/schema");
  const { criarClinica } = await import("../src/lib/clinicas");
  const { salvarIa } = await import("../src/lib/ia");
  const db = await abrirDb(url);

  const id = await criarClinica(db, null, {
    nome: "Clínica Sorriso (exemplo)",
    nicho: "odonto",
    responsavel: "Dra. Ana",
  });
  await salvarIa(db, null, id, {
    prompt: "Você é a Bia, atendente da Clínica Sorriso. Seja simpática e objetiva.",
    modelo: "claude-haiku-5-5",
    limiteDolares: "30",
  });

  const agora = Date.now();
  const min = 60_000;
  const pessoas: [string, string, [("paciente" | "ia" | "humano"), string][]][] = [
    ["Maria Souza", "5511987654321", [
      ["paciente", "Oi! Vocês fazem clareamento?"],
      ["ia", "Oi, Maria! Fazemos sim 😊 A avaliação é gratuita. Quer agendar?"],
      ["paciente", "Quero, pode ser quinta à tarde?"],
      ["ia", "Tenho quinta às 15h ou 16h30. Qual prefere?"],
    ]],
    ["João Lima", "5511912345678", [
      ["paciente", "Quanto custa uma limpeza?"],
      ["ia", "A limpeza sai por R$ 180. Posso ver um horário para você?"],
      ["paciente", "Prefiro falar com alguém"],
      ["humano", "Oi João, aqui é a Carla da recepção. Te ligo em 5 min!"],
    ]],
  ];

  for (const [i, [nome, tel, falas]] of pessoas.entries()) {
    const [ct] = await db.insert(contatos).values({ clinicaId: id, telefone: tel, nome }).returning();
    const inicio = agora - (i + 1) * 90 * min;
    const [cv] = await db
      .insert(conversas)
      .values({ clinicaId: id, contatoId: ct.id, iniciadaEm: new Date(inicio), transferida: i === 1 })
      .returning();
    for (const [j, [origem, texto]] of falas.entries()) {
      const quando = new Date(inicio + j * 2 * min);
      await db.insert(mensagens).values({
        clinicaId: id, conversaId: cv.id, origem, texto, criadaEm: quando,
        direcao: origem === "paciente" ? "entrada" : "saida",
      });
      await db.insert(eventos).values({
        clinicaId: id, conversaId: cv.id, criadoEm: quando,
        tipo: origem === "paciente" ? "mensagem_recebida" : "mensagem_respondida",
      });
    }
    await db.insert(eventos).values({ clinicaId: id, conversaId: cv.id, tipo: "lead", criadoEm: new Date(inicio) });
    if (i === 1) {
      await db.insert(eventos).values({ clinicaId: id, conversaId: cv.id, tipo: "transferencia", criadoEm: new Date(inicio + 5 * min) });
    }
  }
  await db.insert(eventos).values({ clinicaId: id, tipo: "agendamento", criadoEm: new Date(agora - 60 * min) });

  // ── Dinheiro: 6 meses de exemplo ──
  const { clinicas: tClinicas, custosIa, lancamentos } = await import("../src/db/schema");
  const { eq } = await import("drizzle-orm");
  const { mesDe, somarMeses, intervaloMes } = await import("../src/lib/financeiro");
  await db.update(tClinicas).set({ status: "ativa", mensalidadeCentavos: 49700 }).where(eq(tClinicas.id, id));
  const id2 = await criarClinica(db, null, { nome: "Estética Bella (exemplo)", nicho: "estetica" });
  await db.update(tClinicas).set({ status: "ativa", mensalidadeCentavos: 69700 }).where(eq(tClinicas.id, id2));
  await criarClinica(db, null, { nome: "Fisio Move (exemplo)", nicho: "fisio" });

  const mesAtual = mesDe(new Date());
  for (let i = 5; i >= 0; i--) {
    const mes = somarMeses(mesAtual, -i);
    const [inicio] = intervaloMes(mes);
    const dia = (d: number) => `${mes}-${String(d).padStart(2, "0")}`;
    if (i > 0) {
      // meses passados: mensalidades (a 2ª clínica entrou há 3 meses)
      await db.insert(lancamentos).values({
        tipo: "receita", categoria: "mensalidade", descricao: "Mensalidade Clínica Sorriso (exemplo)",
        valorCentavos: 49700, data: dia(1), clinicaId: id, automatico: true, chaveAutomatica: `mensalidade:${id}:${mes}`,
      });
      if (i <= 3) {
        await db.insert(lancamentos).values({
          tipo: "receita", categoria: "mensalidade", descricao: "Mensalidade Estética Bella (exemplo)",
          valorCentavos: 69700, data: dia(1), clinicaId: id2, automatico: true, chaveAutomatica: `mensalidade:${id2}:${mes}`,
        });
      }
    }
    await db.insert(lancamentos).values([
      { tipo: "despesa", categoria: "servidor", descricao: "Hostinger KVM 1", valorCentavos: 4990, data: dia(5) },
      { tipo: "despesa", categoria: "ferramentas", descricao: "Claude Pro (2 contas)", valorCentavos: 22000, data: dia(8) },
      ...(i === 4
        ? [{ tipo: "despesa" as const, categoria: "marketing" as const, descricao: "Anúncios Instagram", valorCentavos: 80000, data: dia(12) }]
        : []),
      ...(i === 3
        ? [{ tipo: "receita" as const, categoria: "implantacao" as const, descricao: "Implantação Estética Bella", valorCentavos: 150000, data: dia(10), clinicaId: id2 }]
        : []),
    ]);
    // custo de IA ao longo do mês
    for (let k = 0; k < 10; k++) {
      await db.insert(custosIa).values({
        clinicaId: k % 2 ? id : id2, centavos: 300 + k * 40, criadoEm: new Date(inicio.getTime() + (k + 1) * 86_400_000),
      });
    }
  }

  // ── CRM: possíveis clientes ──
  const { criarContato, moverEtapa, adicionarNota } = await import("../src/lib/crm");
  const hojeIso = new Date().toISOString().slice(0, 10);
  const ontem = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const c1 = await criarContato(db, null, { empresa: "Odonto Vida", responsavel: "Dr. Paulo", telefone: "(19) 99876-5432", cidade: "Campinas", nicho: "Odonto", valorMensal: "497", origem: "Indicação", proximoContato: hojeIso });
  const c2 = await criarContato(db, null, { empresa: "Estética Lumière", responsavel: "Juliana", telefone: "(11) 98765-1111", cidade: "São Paulo", nicho: "Estética", valorMensal: "697", origem: "Instagram", proximoContato: ontem });
  await criarContato(db, null, { empresa: "FisioCenter", responsavel: "Marcos", cidade: "Santos", nicho: "Fisio", origem: "Google" });
  await moverEtapa(db, null, c1, "conversando");
  await moverEtapa(db, null, c2, "proposta");
  await adicionarNota(db, null, c2, "Pediu proposta para 2 unidades. Retornar com valor fechado.");
  await (db as unknown as { $client?: { close?: () => Promise<void> } }).$client?.close?.();

  console.log("Pronto: 3 clínicas de exemplo, 2 conversas, 6 meses de dinheiro e 3 contatos no CRM.");
  process.exit(0);
}

main().catch((e) => {
  console.error("Erro:", e instanceof Error ? e.message : e);
  process.exit(1);
});
