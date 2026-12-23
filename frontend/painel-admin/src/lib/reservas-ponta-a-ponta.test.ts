import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaWhatsapp, contatos, conversas, recursosControle, reservas } from "@/db/schema";
import { rodarAvisos, type DepsAvisos } from "./avisos-grupo";
import { criarClinica } from "./clinicas";
import { adicionarPessoa, apagarGrupoDoCliente, colocarNosGrupos, criarGrupoDoModelo, gruposDeAviso } from "./grupos-cliente";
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
const ROCKS = "syn-rock-s-pizzaria";
const NUMERO_ROCKS = "5515997770000";
const BRENO = "5515992016397";
const MATHEUS = "5515991896694";
const evoFalsa = () =>
  ({
    criarGrupo: vi.fn(async () => JID),
    promoverAdmin: vi.fn(async () => undefined),
    adicionarAoGrupo: vi.fn(async () => undefined),
    enviarTexto: vi.fn(async () => "msg1"),
    perfil: vi.fn(async () => ({ numero: NUMERO_ROCKS })),
    participantesDoGrupo: vi.fn(async () => [`${NUMERO_ROCKS}@s.whatsapp.net`, `${BRENO}@s.whatsapp.net`, `${MATHEUS}@s.whatsapp.net`, "5515911112222@s.whatsapp.net"]),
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
  instance: ROCKS,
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

    // sem responsável cadastrado: o grupo de reservas não precisa dele
    await salvarConfigReservas(db, null, rocks, { ...RESERVAS_PADRAO, ligado: true });
    const evo = evoFalsa();

    // 0. WhatsApp da Rock's desconectado: explica, e não cria pelo número da SYN
    await expect(criarGrupoDoModelo(db, evo, null, rocks, "reservas", { boasVindasMs: 0 })).rejects.toThrow(/WhatsApp de Rock's Pizzaria não está conectado/);
    expect(evo.criarGrupo).not.toHaveBeenCalled();
    await db.update(clinicaWhatsapp).set({ instancia: ROCKS, status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, rocks));

    // 1. o botão "Criar o grupo de verdade": criado PELO NÚMERO DA ROCK'S, com Breno e Matheus, os dois administradores
    const { id: grupoId } = await criarGrupoDoModelo(db, evo, null, rocks, "reservas", { boasVindasMs: 0 });
    expect(evo.criarGrupo).toHaveBeenCalledWith(ROCKS, "🍽️ Reservas | Rock's Pizzaria", [BRENO, MATHEUS], expect.any(String));
    expect(evo.promoverAdmin).toHaveBeenCalledWith(ROCKS, JID, [BRENO, MATHEUS]);
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, grupoId));
    expect(g.whatsappGrupoId).toBe(JID);
    expect((g.config as { instancia?: string }).instancia).toBe(ROCKS);
    // é UNICAMENTE de reservas: só o aviso de reserva está ligado
    const [info] = (await gruposDeAviso(db, rocks)).filter((x) => x.id === grupoId);
    expect(info.avisos).toEqual(["Reserva de mesa"]);
    // quem for cadastrado depois na equipe NÃO entra sozinho (garçons vão pelo celular)
    await adicionarPessoa(db, null, rocks, "observadores", "Recepção", "15 98888-1111");
    expect(await colocarNosGrupos(db, evo, rocks, "observadores", "5515988881111")).toEqual([]);
    expect(evo.adicionarAoGrupo).not.toHaveBeenCalled();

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
    expect(aviso?.[0]).toBe(ROCKS); // sai pelo número da Rock's
    expect(aviso?.[2]).toMatch(/Nova reserva de mesa/);
    expect(aviso?.[2]).toContain("Ana");
    expect(aviso?.[2]).not.toContain(r.codigo); // o código é interno (21/12/2026)

    // 4. alguém da equipe escreve no grupo o dia da reserva: a lista volta no mesmo grupo
    const [, mes, dia] = sabado.split("-");
    const resposta = vi.fn(async (_i: string, _p: string, _t: string) => "ok");
    await receberEvento(db, noGrupo(`${dia}/${mes}`), resposta);
    expect(resposta).toHaveBeenCalledTimes(1);
    expect(resposta.mock.calls[0][0]).toBe(ROCKS);
    expect(resposta.mock.calls[0][1]).toBe(JID);
    expect(resposta.mock.calls[0][2]).toMatch(/🙋 \*Ana\*\n🕒 19:00 · 👥 4 pessoas/);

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

    // 8. apagar a qualquer momento: a Rock's tira todo mundo e sai; dá para criar de novo
    expect(await apagarGrupoDoCliente(db, evo, null, rocks, grupoId)).toBeNull();
    expect(vi.mocked(evo.removerDoGrupo).mock.calls.map((c) => c[2][0]).sort()).toEqual([`${BRENO}@s.whatsapp.net`, `${MATHEUS}@s.whatsapp.net`, "5515911112222@s.whatsapp.net"].sort());
    expect(evo.sairDoGrupo).toHaveBeenCalledWith(ROCKS, JID);
    expect(await gruposDeAviso(db, rocks)).toHaveLength(0);
    // o que chega no grupo apagado não é mais respondido
    const antes = resposta.mock.calls.length;
    await receberEvento(db, noGrupo("ajuda"), resposta);
    expect(resposta.mock.calls.length).toBe(antes);
    await criarGrupoDoModelo(db, evo, null, rocks, "reservas", { boasVindasMs: 0 });
    expect(await gruposDeAviso(db, rocks)).toHaveLength(1);
  });
});
