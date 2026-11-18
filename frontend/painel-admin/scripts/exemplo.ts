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
    limiteReais: "150",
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

  console.log("Pronto: clínica de exemplo criada com 2 conversas.");
  process.exit(0);
}

main().catch((e) => {
  console.error("Erro:", e instanceof Error ? e.message : e);
  process.exit(1);
});
