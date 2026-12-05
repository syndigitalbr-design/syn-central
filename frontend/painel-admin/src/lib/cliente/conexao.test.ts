import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaWhatsapp, contatos, conversas, eventos, mensagens } from "@/db/schema";
import { criarClinica } from "@/lib/clinicas";
import { dataParaDia } from "@/lib/agenda-datas";
import { numeroLegivel, textoVendas } from "@/lib/formato";
import { desdeConexao, marcarNovaConexao } from "./conexao";
import { periodoCliente } from "./dados";
import { conversasPainel, numerosInicio } from "./painel";
import { esperandoResposta, relatorioCompleto, variacao } from "./relatorio";

let db: Db;
let cli: string;
const agora = new Date();
const minAtras = (m: number) => new Date(agora.getTime() - m * 60_000);
const DIA = 24 * 60;

async function conversa(nome: string | null, msgs: { origem: "paciente" | "ia" | "humano"; min: number; texto?: string }[], telefone = `55119${Math.floor(Math.random() * 1e8)}`) {
  const [c] = await db.insert(contatos).values({ clinicaId: cli, telefone, nome }).returning();
  const [cv] = await db.insert(conversas).values({ clinicaId: cli, contatoId: c.id }).returning();
  for (const m of msgs)
    await db.insert(mensagens).values({ clinicaId: cli, conversaId: cv.id, direcao: m.origem === "paciente" ? "entrada" : "saida", origem: m.origem, texto: m.texto ?? `${m.origem} ${m.min}`, whatsappId: `W-${Math.random()}`, criadaEm: minAtras(m.min) });
  return { contato: c.id, conversa: cv.id };
}

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Alfa", nicho: "odontologia" });
  await db.insert(clinicaWhatsapp).values({ clinicaId: cli, status: "conectado" }).onConflictDoUpdate({ target: clinicaWhatsapp.clinicaId, set: { status: "conectado" } });
});

describe("só o WhatsApp atual (04/12/2026)", () => {
  it("o que veio antes da conexão some das conversas, do 'esperando' e do relatório (e continua no banco)", async () => {
    await conversa("Antigo", [{ origem: "paciente", min: 3 * 60 }]);
    await conversa("Novo", [{ origem: "paciente", min: 60 }]);
    await marcarNovaConexao(db, cli, minAtras(2 * 60));
    expect(await desdeConexao(db, cli)).toEqual(minAtras(2 * 60));
    expect((await conversasPainel(db, cli, "todas")).lista.map((c) => c.nome)).toEqual(["Novo"]);
    expect((await esperandoResposta(db, cli)).map((e) => e.nome)).toEqual(["Novo"]);
    const r = await relatorioCompleto(db, cli, periodoCliente("7dias", dataParaDia(agora)));
    expect(r.recebidas).toBe(1);
    expect(await db.select().from(mensagens)).toHaveLength(2);
  });

  it("sem conexão marcada, mostra tudo", async () => {
    await conversa("Antigo", [{ origem: "paciente", min: 3 * 60 }]);
    expect(await desdeConexao(db, cli)).toBeNull();
    expect((await conversasPainel(db, cli, "todas")).lista).toHaveLength(1);
  });
});

describe("selo, antigas e esperando", () => {
  it("o selo segue quem respondeu por último", async () => {
    await conversa("Equipe", [{ origem: "paciente", min: 30 }, { origem: "ia", min: 29 }, { origem: "humano", min: 20 }]);
    await conversa("Ia", [{ origem: "paciente", min: 30 }, { origem: "humano", min: 29 }, { origem: "ia", min: 20 }]);
    const l = (await conversasPainel(db, cli, "todas")).lista;
    expect(l.find((c) => c.nome === "Equipe")!.status).toBe("em_atendimento");
    expect(l.find((c) => c.nome === "Ia")!.status).toBe("ia");
  });

  it("parada há mais de 7 dias: vai para Antigas e sai do 'esperando'", async () => {
    await conversa("Velha", [{ origem: "paciente", min: 8 * DIA }]);
    await conversa("Recente", [{ origem: "paciente", min: 2 * DIA }]);
    const r = await conversasPainel(db, cli, "todas");
    expect(r.lista.find((c) => c.nome === "Velha")!.antiga).toBe(true);
    expect(r.totais.nao_lidas).toBe(1);
    expect((await esperandoResposta(db, cli)).map((e) => e.nome)).toEqual(["Recente"]);
  });
});

describe("números com sentido", () => {
  it("variação só com 20 ou mais no período", () => {
    expect(variacao(19, 10)).toBeNull();
    expect(variacao(20, 10)).toBe(100);
  });

  it("mensagens hoje traz o número de ontem", async () => {
    const hojeMeiaNoite = new Date(`${dataParaDia(agora)}T03:00:00Z`);
    await conversa("A", [{ origem: "paciente", min: Math.round((agora.getTime() - hojeMeiaNoite.getTime()) / 60_000) + 60 }]);
    expect((await numerosInicio(db, cli)).mensagensHoje.ontem).toBe(1);
  });

  it("contato sem nome: número legível", () => {
    expect(numeroLegivel("447710173736")).toBe("+44 7710 173736");
    expect(numeroLegivel("5511999990000")).toBe("(11) 99999-0000");
    expect(numeroLegivel("12025550123")).toBe("+1 2025 550123");
  });

  it("venda sem valor nunca vira R$ 0,00", () => {
    expect(textoVendas(2, 0)).toEqual({ valor: "2 vendas", aviso: "Adicione o valor para ver quanto a IA trouxe." });
    expect(textoVendas(0, 0)).toEqual({ valor: "—", aviso: null });
    expect(textoVendas(3, 150000, 1).aviso).toMatch(/1 venda está sem valor/);
  });

  it("a IA chamou a equipe: conta as conversas e mostra a pergunta que ela não soube responder", async () => {
    const c = await conversa("Maria", [{ origem: "paciente", min: 30, texto: "Vocês aceitam o convênio X?" }]);
    await db.insert(eventos).values({ clinicaId: cli, conversaId: c.conversa, tipo: "transferencia", dados: { motivo: "convênio", origem: "ia" }, criadoEm: minAtras(29) });
    const r = await relatorioCompleto(db, cli, periodoCliente("7dias", dataParaDia(agora)));
    expect(r.chamouEquipe.conversas).toBe(1);
    expect(r.chamouEquipe.perguntas[0]).toMatchObject({ texto: "Vocês aceitam o convênio X?", nome: "Maria" });
  });
});

it("trocar o número marca a nova conexão (whatsapp_conectado_em)", async () => {
  await db.update(clinicaWhatsapp).set({ conectadoEm: null }).where(eq(clinicaWhatsapp.clinicaId, cli));
  await marcarNovaConexao(db, cli, agora);
  expect(await desdeConexao(db, cli)).toEqual(agora);
});
