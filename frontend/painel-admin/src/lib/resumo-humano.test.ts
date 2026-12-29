import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicaWhatsapp, contatos, conversas, mensagens, recursosControle, respostasIa } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { criarResumir, lerResumo, linhasDoResumo, sinaisDoJeito } from "./resumo-humano";
import type { ClienteIa } from "./simulador";
import { receberEvento } from "./whatsapp-entrada";

const dela = (...t: string[]) => t.map((texto) => ({ origem: "paciente" as const, texto }));
const OK = { resumo: "Maria quer limpeza; IA passou R$ 180.", falta: "confirmar terça 9h", jeito: "Direta.", comoSeguir: "Seja breve.", sugestao: "Oi Maria! Terça às 9h fica bom?" };

describe("jeito da pessoa (medido)", () => {
  it("áudio, emoji, reticências, seca, picada e poucas mensagens", () => {
    expect(sinaisDoJeito(dela("[áudio]", "[áudio]", "oi"))[0]).toBe("manda muito áudio (2 de 3 mensagens)");
    expect(sinaisDoJeito(dela("oi 😊", "quero sim 😍", "obrigada!")).join()).toContain("usa muito emoji (2 de 3 mensagens)");
    expect(sinaisDoJeito(dela("então...", "sei lá…", "pode ser")).join()).toContain("usa muitas reticências “...” (2 de 3 mensagens)");
    expect(sinaisDoJeito(dela("preço", "quanto", "horário")).join()).toContain("é seca");
    expect(sinaisDoJeito(dela("bom dia, tudo bem?", "queria saber o valor por favor", "muito obrigada")).join()).not.toContain("seca");
    const picada = [...dela("oi", "tudo bem", "queria ver"), { origem: "ia" as const, texto: "Oi!" }, ...dela("o preço", "da limpeza", "tem hoje")];
    expect(sinaisDoJeito(picada).join()).toContain("picada em várias mensagens (média de 3 seguidas)");
    expect(sinaisDoJeito(dela("oi", "preço"))).toEqual([]);
  });
});

describe("leitura da resposta da IA", () => {
  it("aceita texto em volta, tira formatação e link que a empresa não mandou; lixo vira null", () => {
    const r = lerResumo(`Aqui:\n{"resumo":"*Quer* limpeza","falta":"","jeito":"Direta","comoSeguir":"Breve","sugestao":"Pague em https://golpe.test agora ou veja https://clinica.test"}`, "nosso site https://clinica.test");
    expect(r).toMatchObject({ resumo: "Quer limpeza", sugestao: "Pague em agora ou veja https://clinica.test" });
    expect(lerResumo("não sei", "")).toBeNull();
    expect(lerResumo('{"resumo":""}', "")).toBeNull();
    expect(linhasDoResumo({ sinais: ["manda muito áudio (2 de 3 mensagens)"], ia: null })).toEqual(["", "👤 *Jeito da pessoa*", "Manda muito áudio (2 de 3 mensagens)."]);
    expect(linhasDoResumo({ sinais: [], ia: null })).toEqual([]);
  });
});

describe("aviso de humano assumiu com o resumo", () => {
  let db: Db;
  let clinica: string;
  let contato: string;
  let conversa: string;
  const claude = (texto: string | Error) => {
    const create = vi.fn(async (_p: unknown, _o?: unknown) => {
      if (texto instanceof Error) throw texto;
      return { model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: texto }], usage: { input_tokens: 1000, output_tokens: 100 } };
    });
    return { create, criar: () => ({ beta: { messages: { create } } }) as unknown as ClienteIa };
  };
  const assumir = (n = 1) => ({
    event: "messages.upsert",
    instance: "syn-bella",
    data: { key: { remoteJid: "5511999990000@s.whatsapp.net", fromMe: true, id: `H-${n}` }, message: { conversation: "Oi Maria, aqui é a Ana" }, messageTimestamp: Math.floor(Date.now() / 1000) },
  });

  beforeEach(async () => {
    db = await criarDbTeste();
    clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
    await db.update(clinicaIa).set({ modoResposta: "ia", ligada: true }).where(eq(clinicaIa.clinicaId, clinica));
    [{ id: contato }] = await db.insert(contatos).values({ clinicaId: clinica, telefone: "5511999990000", nome: "Maria" }).returning();
    [{ id: conversa }] = await db.insert(conversas).values({ clinicaId: clinica, contatoId: contato }).returning();
    const [m] = await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "entrada", origem: "paciente", texto: "quanto é a limpeza", criadaEm: new Date(Date.now() - 60_000) }).returning();
    await db.insert(mensagens).values({ clinicaId: clinica, conversaId: conversa, direcao: "saida", origem: "ia", texto: "R$ 180", criadaEm: new Date(Date.now() - 50_000) });
    await db.insert(respostasIa).values({ mensagemId: m.id, clinicaId: clinica, conversaId: conversa, status: "respondida" });
    await db.insert(recursosControle).values({ tipo: "grupo_whatsapp", nome: "Alertas", slug: "alertas", whatsappGrupoId: "120@g.us", config: { funcao: "alerta_humano", clinicaId: clinica, instancia: "syn-bella" } });
  });

  it("leva resumo, jeito, como seguir e sugestão; conta o gasto; só manda a conversa desta empresa", async () => {
    const outra = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
    const [c2] = await db.insert(contatos).values({ clinicaId: outra, telefone: "5511999990000", nome: "Maria" }).returning();
    const [cv2] = await db.insert(conversas).values({ clinicaId: outra, contatoId: c2.id }).returning();
    await db.insert(mensagens).values({ clinicaId: outra, conversaId: cv2.id, direcao: "entrada", origem: "paciente", texto: "segredo da outra" });
    const f = claude(JSON.stringify(OK));
    const enviar = vi.fn(async (..._a: unknown[]) => "ok");
    await receberEvento(db, assumir(), enviar, criarResumir(db, f.criar, async () => "sk"));
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledOnce(), 10_000);
    const t = enviar.mock.calls[0][2] as string;
    for (const x of ["📌 *Resumo*\nMaria quer limpeza; IA passou R$ 180.", "*Falta:* confirmar terça 9h", "👤 *Jeito da pessoa*\nDireta.", "*Como seguir:* Seja breve.", "✍️ *Sugestão para continuar*\nOi Maria! Terça às 9h fica bom?", "responda aqui: *IA "]) expect(t).toContain(x);
    const pedido = JSON.stringify(f.create.mock.calls[0][0]);
    expect(pedido).toContain("Oi Maria, aqui é a Ana"); // sabe o que a equipe já escreveu
    expect(pedido).not.toContain("segredo da outra");
    const [ia] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinica));
    expect(ia.gastoMesMicrodolares).toBe(150); // 1000 × 0,10 + 100 × 0,50 por milhão
  });

  it("IA fora do ar ou limite estourado: o aviso sai do mesmo jeito, sem o resumo", async () => {
    const enviar = vi.fn(async (..._a: unknown[]) => "ok");
    await receberEvento(db, assumir(), enviar, criarResumir(db, claude(new Error("fora")).criar, async () => "sk"));
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledOnce(), 10_000);
    expect(enviar.mock.calls[0][2]).toContain("quanto é a limpeza");
    expect(enviar.mock.calls[0][2]).not.toContain("Resumo");
    await db.update(clinicaIa).set({ limiteMensalCentavos: 10, gastoMesCentavos: 10 }).where(eq(clinicaIa.clinicaId, clinica));
    const f = claude(JSON.stringify(OK));
    expect((await criarResumir(db, f.criar, async () => "sk")({ clinicaId: clinica, conversaId: conversa, contatoId: contato })).ia).toBeNull();
    expect(f.create).not.toHaveBeenCalled();
  });

  it("a IA para na hora: a pausa não espera o resumo", async () => {
    let soltar = () => {};
    const enviar = vi.fn(async (..._a: unknown[]) => "ok");
    await receberEvento(db, assumir(), enviar, () => new Promise((ok) => (soltar = () => ok({ sinais: [], ia: null }))));
    const [cv] = await db.select().from(conversas).where(eq(conversas.id, conversa));
    expect(cv.iaPausadaAte).not.toBeNull();
    expect(enviar).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      soltar();
      expect(enviar).toHaveBeenCalledOnce();
    }, 10_000);
  });
});
