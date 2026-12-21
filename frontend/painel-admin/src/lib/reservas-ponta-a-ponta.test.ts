import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicas, contatos, conversas, recursosControle, reservas } from "@/db/schema";
import { rodarAvisos, type DepsAvisos } from "./avisos-grupo";
import { criarClinica } from "./clinicas";
import { criarGrupoDoModelo } from "./grupos-cliente";
import type { Evolution } from "./integracoes/evolution";
import { RESERVAS_PADRAO, salvarConfigReservas } from "./reservas";
import { ferramentasDeReserva } from "./reservas-ferramentas";
import { receberEvento } from "./whatsapp-entrada";

/**
 * PONTA A PONTA (21/12/2026, pedido do Matheus: "garantia de que se EU clicar pra criar o grupo e
 * adicionar o pessoal, vai tá funcionando toda a parte de reservar mesa"). Segue o caminho de verdade:
 * botão "Criar o grupo de verdade" → cliente reserva com a IA no WhatsApp → aviso chega no grupo →
 * alguém da equipe escreve no grupo → a resposta volta no grupo → cancela pelo código.
 */
const JID = "120363999000111@g.us";
const evoFalsa = () =>
  ({
    criarGrupo: vi.fn(async () => JID),
    promoverAdmin: vi.fn(async () => undefined),
    adicionarAoGrupo: vi.fn(async () => undefined),
    enviarTexto: vi.fn(async () => "msg1"),
    perfil: vi.fn(async () => null),
    participantesDoGrupo: vi.fn(async () => ["5515999990001@s.whatsapp.net"]),
    removerDoGrupo: vi.fn(async () => undefined),
    sairDoGrupo: vi.fn(async () => undefined),
    conviteDoGrupo: vi.fn(async () => null),
  }) as unknown as Evolution;

/** Próximo sábado (pelo menos 2 dias à frente), em Brasília, "AAAA-MM-DD". */
function proximoSabado(agora: Date) {
  const d = new Date(agora.getTime() - 3 * 3600_000);
  d.setUTCDate(d.getUTCDate() + 2);
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

let seq = 0;
const noGrupo = (texto: string, deMim = false) => ({
  event: "messages.upsert",
  instance: "syn-numero",
  data: {
    key: { id: `MSG${++seq}`, remoteJid: JID, fromMe: deMim, participant: "5515999990001@s.whatsapp.net" },
    message: { conversation: texto },
    pushName: "Cledir",
    messageTimestamp: Math.floor(Date.now() / 1000),
  },
});

describe("reservas ponta a ponta: do botão Criar grupo até a resposta no grupo", () => {
  it("cria o grupo com o aviso de reserva ligado, avisa a reserva da IA e responde os comandos da equipe", async () => {
    const db = await criarDbTeste();
    const rocks = await criarClinica(db, null, { nome: "Rock's Pizzaria", nicho: "estetica" });
    await db.update(clinicas).set({ responsavel: "Cledir", telefone: "15 99999-0001" }).where(eq(clinicas.id, rocks));
    await salvarConfigReservas(db, null, rocks, { ...RESERVAS_PADRAO, ligado: true });

    // 1. o botão "Criar o grupo de verdade" (modelo Reserva de mesa)
    const evo = evoFalsa();
    const { id: grupoId } = await criarGrupoDoModelo(db, evo, null, rocks, "reservas", { boasVindasMs: 0 });
    expect(evo.criarGrupo).toHaveBeenCalledWith(expect.any(String), expect.stringContaining("Rock's Pizzaria"), ["5515999990001"], expect.any(String));
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, grupoId));
    expect(g.whatsappGrupoId).toBe(JID);

    // 2. um cliente reserva com a IA no WhatsApp (as mesmas ferramentas que a IA usa de verdade)
    const [ct] = await db.insert(contatos).values({ clinicaId: rocks, nome: "Ana", telefone: "5515988887777" }).returning();
    const [cv] = await db.insert(conversas).values({ clinicaId: rocks, contatoId: ct.id }).returning();
    const agora = new Date();
    const sabado = proximoSabado(agora);
    const f = (await ferramentasDeReserva(db, rocks, { contatoId: ct.id, conversaId: cv.id, telefone: ct.telefone, agora }))!;
    expect(f).toBeTruthy();
    const ok = await f.executar("reservar_mesa", { inicio: `${sabado} 19:00`, pessoas: 4, nome: "Ana", obs: "perto da banda" });
    expect(ok).toMatchObject({ ok: true, acao: "reservou" });
    const [r] = await db.select().from(reservas);
    expect(r).toMatchObject({ status: "confirmada", pessoas: 4, nome: "Ana", teste: false });

    // 3. o aviso chega no grupo criado (os avisos esperam 1 minuto para juntar mudanças rápidas)
    const enviar = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    const deps: DepsAvisos = { enviar, n8n: null, agora: () => new Date(Date.now() + 120_000) };
    await rodarAvisos(db, deps);
    const aviso = enviar.mock.calls.find((c) => c[1] === JID);
    expect(aviso?.[2]).toMatch(/Nova reserva de mesa/);
    expect(aviso?.[2]).toContain("Ana");
    expect(aviso?.[2]).toContain(`cancelar ${r.codigo}`);

    // 4. alguém da equipe escreve no grupo o dia da reserva: a lista volta no mesmo grupo
    const [, mes, dia] = sabado.split("-");
    const resposta = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    await receberEvento(db, noGrupo(`${dia}/${mes}`), resposta);
    expect(resposta).toHaveBeenCalledTimes(1);
    expect(resposta.mock.calls[0][1]).toBe(JID);
    expect(resposta.mock.calls[0][2]).toMatch(/19:00 · 4 pessoas · \*Ana\*/);

    // 5. a mesma mensagem chegando 2 vezes (WhatsApp repete) não responde em dobro
    const repetida = noGrupo("ajuda");
    await receberEvento(db, repetida, resposta);
    await receberEvento(db, repetida, resposta);
    expect(resposta).toHaveBeenCalledTimes(2);

    // 6. a resposta do próprio robô (que volta pelo WhatsApp) não vira comando
    await receberEvento(db, noGrupo(resposta.mock.calls[0][2], true), resposta);
    expect(resposta).toHaveBeenCalledTimes(2);

    // 7. cancelar pelo código no grupo: libera a mesa de verdade
    await receberEvento(db, noGrupo(`cancelar ${r.codigo}`), resposta);
    expect(resposta.mock.calls.at(-1)?.[2]).toMatch(/cancelada/);
    expect((await db.select().from(reservas))[0].status).toBe("cancelada");
  });
});
