import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicas, contatos, conversas, mensagens, recursosControle } from "@/db/schema";
import { configAvisos } from "./avisos-grupo";
import { criarClinica } from "./clinicas";
import { adicionarPessoa, colocarNosGrupos, criarGrupoDoModelo, gruposDeAviso, lerEquipe, removerPessoa, salvarResponsavel, temGrupoDeAlertas, trocarNumeroDaIa, apagarGrupoDoCliente, definirIaDoGrupoSyn } from "./grupos-cliente";
import { PROMPT_PADRAO_IA_GRUPO, responderNoGrupoDono, salvarConfigIaGrupo } from "./ia-grupo-dono";
import type { Evolution } from "./integracoes/evolution";

let db: Db;
let cli: string;
let n = 0;
const evoFalsa = () =>
  ({
    criarGrupo: vi.fn(async () => `12036300${++n}@g.us`),
    promoverAdmin: vi.fn(async () => undefined),
    adicionarAoGrupo: vi.fn(async () => undefined),
    enviarTexto: vi.fn(async () => "msg1"),
    perfil: vi.fn(async () => null),
    participantesDoGrupo: vi.fn(async () => ["5511988887777@s.whatsapp.net", "5511977776666@s.whatsapp.net"]),
    removerDoGrupo: vi.fn(async () => undefined),
    sairDoGrupo: vi.fn(async () => undefined),
  }) as unknown as Evolution;

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicas).set({ responsavel: "Ana", telefone: "11 98888-7777" }).where(eq(clinicas.id, cli));
});

describe("grupos do cliente", () => {
  it("equipe: responsável vem do cadastro; listas sem repetir", async () => {
    let e = await lerEquipe(db, cli);
    expect(e.responsavel).toEqual({ nome: "Ana", numero: "5511988887777" });
    await adicionarPessoa(db, null, cli, "observadores", "Recepção", "(11) 97777-6666");
    await adicionarPessoa(db, null, cli, "vendedores", "Breno", "11 96666-5555");
    await expect(adicionarPessoa(db, null, cli, "observadores", "X", "11977776666")).rejects.toThrow(/já está/);
    await expect(adicionarPessoa(db, null, cli, "vendedores", "X", "11988887777")).rejects.toThrow(/responsável/);
    e = await lerEquipe(db, cli);
    expect(e.observadores.map((p) => p.nome)).toEqual(["Recepção"]);
    expect(e.vendedores.map((p) => p.nome)).toEqual(["Breno"]);
    // o vendedor virou responsável: sai da lista de vendedores
    await salvarResponsavel(db, null, cli, "Breno", "11966665555");
    expect((await lerEquipe(db, cli)).vendedores).toEqual([]);
    await removerPessoa(db, null, cli, "observadores", "5511977776666");
    expect((await lerEquipe(db, cli)).observadores).toEqual([]);
  });

  it("aviso de agenda e alertas: criados no padrão, com o responsável administrador", async () => {
    await adicionarPessoa(db, null, cli, "observadores", "Recepção", "11977776666");
    await adicionarPessoa(db, null, cli, "vendedores", "Breno", "11966665555");
    expect(await temGrupoDeAlertas(db, cli)).toBe(false);
    const evo = evoFalsa();
    const { id } = await criarGrupoDoModelo(db, evo, null, cli, "agenda");
    expect(evo.criarGrupo).toHaveBeenCalledWith(expect.any(String), "📅 Agenda | Bella", ["5511988887777", "5511977776666"], expect.stringContaining("agenda"));
    expect(evo.promoverAdmin).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(/@g\.us$/), ["5511988887777"]);
    const [r] = await db.select().from(recursosControle).where(eq(recursosControle.id, id));
    const ligados = Object.entries(configAvisos(r).tipos).filter(([, v]) => v).map(([k]) => k);
    expect(ligados).toEqual(["agendado"]);
    await expect(criarGrupoDoModelo(db, evo, null, cli, "agenda")).rejects.toThrow(/já tem/);
    expect(await temGrupoDeAlertas(db, cli)).toBe(false);
    await criarGrupoDoModelo(db, evo, null, cli, "alertas");
    expect(await temGrupoDeAlertas(db, cli)).toBe(true);
    expect((await gruposDeAviso(db, cli)).map((g) => g.modelo).sort()).toEqual(["agenda", "alertas"]);
  });

  it("5 s depois de criar, o número que criou manda \"Grupo criado!\" no grupo", async () => {
    vi.useFakeTimers();
    try {
      const evo = evoFalsa();
      await criarGrupoDoModelo(db, evo, null, cli, "agenda");
      expect(evo.enviarTexto).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(5000);
      expect(evo.enviarTexto).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(/@g\.us$/), expect.stringContaining("Grupo criado"));
    } finally {
      vi.useRealTimers();
    }
  });

  it("quem é cadastrado depois entra nos grupos que já existem (cada um no seu)", async () => {
    const evo = evoFalsa();
    await criarGrupoDoModelo(db, evo, null, cli, "agenda", { boasVindasMs: 0 });
    await criarGrupoDoModelo(db, evo, null, cli, "alertas", { boasVindasMs: 0 });
    // quem acompanha: entra nos 2 grupos de aviso
    expect(await colocarNosGrupos(db, evo, cli, "observadores", "5511977776666")).toEqual([]);
    expect(evo.adicionarAoGrupo).toHaveBeenCalledTimes(2);
    // vendedor: só no Fale com a IA (que não existe aqui)
    await colocarNosGrupos(db, evo, cli, "vendedores", "5511966665555");
    expect(evo.adicionarAoGrupo).toHaveBeenCalledTimes(2);
    // responsável novo: entra em todos e vira administrador
    vi.mocked(evo.promoverAdmin).mockClear();
    await colocarNosGrupos(db, evo, cli, "responsavel", "5511955554444");
    expect(evo.adicionarAoGrupo).toHaveBeenCalledTimes(4);
    expect(evo.promoverAdmin).toHaveBeenCalledTimes(2);
    // o WhatsApp recusou: vira aviso, não erro
    vi.mocked(evo.adicionarAoGrupo).mockRejectedValueOnce(new Error("privacidade"));
    const falhas = await colocarNosGrupos(db, evo, cli, "observadores", "5511933332222");
    expect(falhas).toHaveLength(1);
    expect(falhas[0]).toContain("privacidade");
  });

  it("apagar o grupo: tira todo mundo, sai e some do painel; dá para criar de novo", async () => {
    const evo = evoFalsa();
    const { id } = await criarGrupoDoModelo(db, evo, null, cli, "agenda", { boasVindasMs: 0 });
    expect(await apagarGrupoDoCliente(db, evo, null, cli, id)).toBeNull();
    expect(evo.removerDoGrupo).toHaveBeenCalledTimes(2);
    expect(evo.sairDoGrupo).toHaveBeenCalledTimes(1);
    expect(await gruposDeAviso(db, cli)).toEqual([]);
    // WhatsApp fora do ar: sai do painel mesmo assim, com o aviso
    const { id: id2 } = await criarGrupoDoModelo(db, evo, null, cli, "agenda", { boasVindasMs: 0 });
    vi.mocked(evo.participantesDoGrupo).mockRejectedValueOnce(new Error("fora do ar"));
    expect(await apagarGrupoDoCliente(db, evo, null, cli, id2)).toContain("fora do ar");
    await expect(apagarGrupoDoCliente(db, evo, null, "00000000-0000-0000-0000-000000000000", id2)).rejects.toThrow(/não encontrado/);
  });

  it("sem responsável não cria", async () => {
    await db.update(clinicas).set({ telefone: null }).where(eq(clinicas.id, cli));
    await expect(criarGrupoDoModelo(db, evoFalsa(), null, cli, "agenda")).rejects.toThrow(/responsável/);
  });
});

describe("formulário respondido", () => {
  it("avisa os grupos da SYN com a função Formulários respondidos, uma vez por envio", async () => {
    const { criarGrupoWhatsapp } = await import("./controle-whatsapp");
    const { avisarFormularioRespondido } = await import("./avisos-grupo");
    await criarGrupoWhatsapp(db, evoFalsa(), null, { nome: "SYN formulários", origem: "syn", funcao: "formularios_syn", participantes: "11977776666" });
    const enviar = vi.fn(async () => "WA");
    const deps = { enviar, n8n: null, agora: () => new Date() };
    const d = { quem: "Ana", feitas: 9, total: 10, quando: "2026-12-09T20:00:00.000Z" };
    expect(await avisarFormularioRespondido(db, deps, cli, d)).toBe(1);
    expect(await avisarFormularioRespondido(db, deps, cli, d)).toBe(0);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect((enviar.mock.calls[0] as unknown as string[])[2]).toContain("Formulário respondido* | Bella");
  });
});

describe("grupo Fale com a IA", () => {
  async function grupoIa(modo: "desligada" | "syn" | "cliente" = "syn") {
    await adicionarPessoa(db, null, cli, "vendedores", "Breno", "11966665555");
    await adicionarPessoa(db, null, cli, "observadores", "Recepção", "11977776666");
    const evo = evoFalsa();
    const { id } = await criarGrupoDoModelo(db, evo, null, cli, "ia");
    // grupo novo começa DESLIGADO (10/12/2026); os testes escolhem quem responde
    expect((await gruposDeAviso(db, cli)).find((x) => x.id === id)?.ia).toBe("desligada");
    if (modo !== "desligada") await definirIaDoGrupoSyn(db, null, cli, id, modo);
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.id, id));
    const [ct] = await db.insert(contatos).values({ recursoId: id, telefone: g.whatsappGrupoId! }).returning();
    const [cv] = await db.insert(conversas).values({ recursoId: id, contatoId: ct.id }).returning();
    return { evo, g, cv };
  }
  const fala = (recursoId: string, conversaId: string, texto: string, autorNumero: string, autorNome: string) =>
    db.insert(mensagens).values({ recursoId, conversaId, direcao: "entrada", origem: "paciente", texto, autorNumero, autorNome });

  it("entra o dono e os vendedores (não quem acompanha); a IA responde o dono com o prompt próprio", async () => {
    const { evo, g, cv } = await grupoIa();
    expect(evo.criarGrupo).toHaveBeenCalledWith(expect.any(String), "🤖 SYN | Bella", ["5511988887777", "5511966665555"], expect.any(String));
    await fala(g.id, cv.id, "Quantas pessoas a IA atendeu hoje?", "5511988887777", "Ana");
    const gerar = vi.fn(async () => "Oi, Ana! Já vejo isso para você.");
    const enviar = vi.fn(async () => "WA-1");
    expect(await responderNoGrupoDono(db, { recursoId: g.id, conversaId: cv.id, autorNumero: "5511988887777", deMim: false }, { enviar, gerar })).toBe("respondida");
    const [sistema, conversa] = gerar.mock.calls[0] as unknown as [string, { role: string; content: string }[]];
    expect(sistema.startsWith(PROMPT_PADRAO_IA_GRUPO)).toBe(true);
    expect(sistema).toContain("Empresa: Bella");
    expect(conversa).toEqual([{ role: "user", content: "[Ana] Quantas pessoas a IA atendeu hoje?" }]);
    expect(enviar).toHaveBeenCalledWith(expect.any(String), g.whatsappGrupoId, "Oi, Ana! Já vejo isso para você.");
    const ia = await db.select().from(mensagens).where(eq(mensagens.origem, "ia"));
    expect(ia.map((m) => m.texto)).toEqual(["Oi, Ana! Já vejo isso para você."]);
  });

  it("vendedor ou o próprio número da SYN escrevendo: a IA fica quieta; desligada: não responde", async () => {
    const { g, cv } = await grupoIa();
    const gerar = vi.fn(async () => "x");
    const enviar = vi.fn(async () => null);
    await fala(g.id, cv.id, "Ana, vou te ligar", "5511966665555", "Breno");
    expect(await responderNoGrupoDono(db, { recursoId: g.id, conversaId: cv.id, autorNumero: "5511966665555", deMim: false }, { enviar, gerar })).toBe("ignorada");
    expect(await responderNoGrupoDono(db, { recursoId: g.id, conversaId: cv.id, autorNumero: null, deMim: true }, { enviar, gerar })).toBe("ignorada");
    await definirIaDoGrupoSyn(db, null, cli, g.id, "desligada");
    expect(await responderNoGrupoDono(db, { recursoId: g.id, conversaId: cv.id, autorNumero: "5511988887777", deMim: false }, { enviar, gerar })).toBe("ignorada");
    expect(gerar).not.toHaveBeenCalled();
  });

  it("controle único do grupo: desligada / IA da SYN / IA DESTE cliente (rascunho), independente da IA do cliente e do ajuste antigo; outro número no grupo não responde junto", async () => {
    const { clinicaIa } = await import("@/db/schema");
    const { g, cv } = await grupoIa("desligada");
    await db.update(clinicaIa).set({ ligada: false, prompt: "publicado", promptRascunho: "rascunho novo" }).where(eq(clinicaIa.clinicaId, cli));
    // o ajuste antigo "IA ligada nos grupos" não religa um grupo desligado
    await salvarConfigIaGrupo(db, null, { recursoInstanciaId: null, prompt: "x", ligada: true });
    await fala(g.id, cv.id, "Vocês abrem sábado?", "5511988887777", "Ana");
    const gerar = vi.fn(async () => "Oi da SYN");
    const simular = vi.fn(async () => ({ ok: true as const, resposta: "Abrimos sim, das 8h às 12h!", modelo: "m", custoUsd: 0, tokensEntrada: 1, tokensSaida: 1 }));
    const enviar = vi.fn(async () => "WA-T");
    const inst = (g.config as { instancia: string }).instancia;
    const m = { recursoId: g.id, conversaId: cv.id, autorNumero: "5511988887777", deMim: false, instancia: inst };
    expect(await responderNoGrupoDono(db, m, { enviar, gerar, simular })).toBe("ignorada");
    await definirIaDoGrupoSyn(db, null, cli, g.id, "cliente");
    expect((await gruposDeAviso(db, cli)).find((x) => x.id === g.id)?.ia).toBe("cliente");
    expect(await responderNoGrupoDono(db, { ...m, instancia: "outro-numero" }, { enviar, gerar, simular })).toBe("ignorada");
    expect(await responderNoGrupoDono(db, m, { enviar, gerar, simular })).toBe("respondida");
    expect(gerar).not.toHaveBeenCalled();
    expect(simular).toHaveBeenCalledWith(cli, [], "Vocês abrem sábado?");
    expect(enviar).toHaveBeenCalledWith(inst, g.whatsappGrupoId, "Abrimos sim, das 8h às 12h!");
    // IA da SYN: usa o prompt da SYN, não o do cliente
    await definirIaDoGrupoSyn(db, null, cli, g.id, "syn");
    await salvarConfigIaGrupo(db, null, { recursoInstanciaId: null, prompt: "x", ligada: false });
    await fala(g.id, cv.id, "E domingo?", "5511988887777", "Ana");
    expect(await responderNoGrupoDono(db, m, { enviar, gerar, simular })).toBe("respondida");
    expect(gerar).toHaveBeenCalledTimes(1);
    // modo inválido e outro cliente: não mexem no grupo
    await expect(definirIaDoGrupoSyn(db, null, cli, g.id, "qualquer" as "syn")).rejects.toThrow();
    const outro = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
    await expect(definirIaDoGrupoSyn(db, null, outro, g.id, "desligada")).rejects.toThrow(/não encontrado/);
  });

  it("a conversa do grupo aparece em Conversas do cliente (admin e painel do cliente), com quem escreveu", async () => {
    const { listarContatos, historicoDoContato } = await import("./conversas");
    const { conversasPainel } = await import("./cliente/painel");
    const { g, cv } = await grupoIa();
    await fala(g.id, cv.id, "Oi, pessoal!", "5511988887777", "Ana");
    const dono = { tipo: "clinica" as const, id: cli };
    const lista = await listarContatos(db, dono, 200, { so: "grupos" });
    const doGrupo = lista.find((c) => c.grupoSyn === "🤖 SYN | Bella")!;
    expect(doGrupo).toBeTruthy();
    // a lista de contatos (e o CRM) não mostra o grupo
    expect((await listarContatos(db, dono)).some((c) => c.grupoSyn)).toBe(false);
    expect(lista.every((c) => c.grupoSyn)).toBe(true);
    const h = await historicoDoContato(db, dono, doGrupo.id);
    expect(h.map((m) => [m.autorNome, m.texto])).toEqual([["Ana", "Oi, pessoal!"]]);
    // outro cliente não vê
    const outro = await criarClinica(db, null, { nome: "Outra", nicho: "estetica" });
    expect(await historicoDoContato(db, { tipo: "clinica", id: outro }, doGrupo.id)).toEqual([]);
    // painel do cliente
    const { lista: noPainel } = await conversasPainel(db, cli, "todas");
    expect(noPainel.some((c) => c.grupoSyn === "🤖 SYN | Bella")).toBe(true);
  });

  it("troca o número da SYN que é a IA do grupo (o atual coloca o novo no grupo)", async () => {
    const { evo, g } = await grupoIa();
    const [novo] = await db.insert(recursosControle).values({ tipo: "instancia", nome: "SYN 2", slug: "syn-2", instancia: "syn-2", config: {} }).returning();
    vi.mocked(evo.perfil).mockResolvedValueOnce({ numero: "5511944443333" } as never);
    (evo as unknown as { listarGrupos: unknown }).listarGrupos = vi.fn(async () => []);
    expect(await trocarNumeroDaIa(db, evo, null, cli, g.id, novo.id)).toBe("SYN 2");
    expect(evo.adicionarAoGrupo).toHaveBeenCalledWith((g.config as { instancia: string }).instancia, g.whatsappGrupoId, ["5511944443333"]);
    const [depois] = await db.select().from(recursosControle).where(eq(recursosControle.id, g.id));
    expect((depois.config as { instancia: string }).instancia).toBe("syn-2");
    await expect(trocarNumeroDaIa(db, evo, null, cli, g.id, novo.id)).rejects.toThrow(/já é/);
  });

  it("grupo de avisos não é grupo de IA", async () => {
    const { id } = await criarGrupoDoModelo(db, evoFalsa(), null, cli, "agenda");
    const [ct] = await db.insert(contatos).values({ recursoId: id, telefone: "120363999@g.us" }).returning();
    const [cv] = await db.insert(conversas).values({ recursoId: id, contatoId: ct.id }).returning();
    expect(await responderNoGrupoDono(db, { recursoId: id, conversaId: cv.id, autorNumero: "5511988887777", deMim: false }, { enviar: vi.fn(), gerar: vi.fn() })).toBe("ignorada");
  });
});
