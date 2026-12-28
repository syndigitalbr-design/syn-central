import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaWhatsapp, recursosControle } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { criarGrupoWhatsapp, desligarGrupo, editarGrupo, ligarGrupoExistente, listarGruposDoPainel, numeroDaSyn, origensDeGrupo, qrNumeroSyn, codigoNumeroSyn } from "./controle-whatsapp";
import type { Evolution } from "./integracoes/evolution";

let db: Db;
let clinica: string;
const evoFalsa = () =>
  ({
    status: vi.fn(async () => "desconectado"),
    criarInstancia: vi.fn(async () => null),
    desconectar: vi.fn(async () => undefined),
    logout: vi.fn(async () => ({ ok: true, status: 200, motivo: "" })),
    qrCode: vi.fn(async () => ({ base64: "data:image/png;base64,QR", codigo: null })),
    criarGrupo: vi.fn(async () => "120363111@g.us"),
  }) as unknown as Evolution;

beforeEach(async () => {
  db = await criarDbTeste();
  clinica = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, clinica));
});

describe("número da SYN", () => {
  it("sem número ainda: cria a conexão syn-central como principal e devolve o QR", async () => {
    // o banco de teste já tem a instância provisória "syn-teste": ela vira a principal
    const evo = evoFalsa();
    expect(await qrNumeroSyn(db, evo, null)).toBe("data:image/png;base64,QR");
    const r = await numeroDaSyn(db);
    expect((r!.config as { principal?: boolean }).principal).toBe(true);
  });

  it("trocar número: desconecta o atual antes de mostrar o QR novo", async () => {
    const evo = evoFalsa();
    await qrNumeroSyn(db, evo, null, true);
    expect(evo.logout).toHaveBeenCalled();
  });

  it("trocar DIGITANDO o número (sem QR): desconecta o atual e devolve o código de 8 letras desse número", async () => {
    const evo = evoFalsa();
    (evo.status as ReturnType<typeof vi.fn>).mockResolvedValue("conectado");
    (evo.qrCode as ReturnType<typeof vi.fn>).mockImplementation(async (_i: string, n?: string) => ({ base64: "QR", codigo: n ? "ABCD1234" : null }));
    expect(await codigoNumeroSyn(db, evo, null, "(15) 99189-6694")).toBe("ABCD1234");
    expect(evo.logout).toHaveBeenCalled();
    expect(evo.qrCode).toHaveBeenLastCalledWith(expect.any(String), "5515991896694");
    await expect(codigoNumeroSyn(db, evo, null, "123")).rejects.toThrow(/Número inválido/);
  });

  // 28/12/2026: como a Evolution de verdade: com uma tentativa já aberta, devolve a mesma, sem código
  const evoReal = () => {
    let aberta: { base64: string; codigo: string | null } | null = null;
    const evo = evoFalsa();
    (evo.desconectar as ReturnType<typeof vi.fn>).mockImplementation(async () => void (aberta = null));
    (evo.qrCode as ReturnType<typeof vi.fn>).mockImplementation(async (_i: string, n?: string) => (aberta ??= { base64: "QR", codigo: n ? "ABCD1234" : null }));
    return evo;
  };

  it("desconectado: o código vem de primeira, e também depois de ter aberto o QR", async () => {
    const evo = evoReal();
    expect(await codigoNumeroSyn(db, evo, null, "(15) 99189-6694")).toBe("ABCD1234");
    await qrNumeroSyn(db, evo, null);
    expect(await codigoNumeroSyn(db, evo, null, "(15) 99189-6694")).toBe("ABCD1234");
  });

  it("a conexão foi apagada na Evolution: cria de novo com o MESMO nome (os grupos continuam ligados) e dá o código", async () => {
    const evo = evoReal();
    (evo.status as ReturnType<typeof vi.fn>).mockResolvedValueOnce("inexistente");
    const antes = await numeroDaSyn(db);
    expect(await codigoNumeroSyn(db, evo, null, "(15) 99189-6694")).toBe("ABCD1234");
    expect(evo.criarInstancia).toHaveBeenCalledExactlyOnceWith(antes!.instancia, { qrcode: false });
    expect((await numeroDaSyn(db))!.id).toBe(antes!.id);
  });

  it("a conexão existe: não cria outra", async () => {
    const evo = evoReal();
    await qrNumeroSyn(db, evo, null);
    expect(evo.criarInstancia).not.toHaveBeenCalled();
  });

  it("a Evolution não devolveu nada: tenta mais uma vez e, se não der, avisa (antes a tela ficava parada)", async () => {
    const evo = evoFalsa();
    (evo.qrCode as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    expect(await qrNumeroSyn(db, evo, null, false, 0)).toContain("QR");
    (evo.qrCode as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(qrNumeroSyn(db, evo, null, false, 0)).rejects.toThrow(/travou/);
    await expect(codigoNumeroSyn(db, evo, null, "(15) 99189-6694", 0)).rejects.toThrow(/travou/);
  });
});

describe("grupos do Controle", () => {
  it("cria pelo número de um cliente, liga ao painel e vira grupo de alertas daquele cliente", async () => {
    const evo = evoFalsa();
    const origens = await origensDeGrupo(db);
    expect(origens.map((o) => o.valor)).toContain(clinica);
    await criarGrupoWhatsapp(db, evo, null, { nome: "Alertas Bella", origem: clinica, funcao: "alerta_humano", clinicaId: clinica, participantes: "(11) 98888-7777" });
    expect(evo.criarGrupo).toHaveBeenCalledWith("syn-bella", "Alertas Bella", ["5511988887777"], undefined);
    const [g] = await db.select().from(recursosControle).where(eq(recursosControle.whatsappGrupoId, "120363111@g.us"));
    expect(g.config).toMatchObject({ funcao: "alerta_humano", clinicaId: clinica, instancia: "syn-bella" });
  });

  it("regras: alerta precisa de cliente; grupo vazio não; o mesmo grupo não liga duas vezes", async () => {
    const evo = evoFalsa();
    await expect(criarGrupoWhatsapp(db, evo, null, { nome: "X", origem: clinica, funcao: "alerta_humano", participantes: "11988887777" })).rejects.toThrow(/cliente/);
    await expect(criarGrupoWhatsapp(db, evo, null, { nome: "X", origem: clinica, funcao: "avisos", clinicaId: clinica, participantes: "" })).rejects.toThrow(/participante/);
    await ligarGrupoExistente(db, null, { nome: "Antigo", origem: clinica, funcao: "avisos", clinicaId: clinica, jid: "120363222@g.us" });
    await expect(ligarGrupoExistente(db, null, { nome: "Antigo", origem: clinica, funcao: "avisos", clinicaId: clinica, jid: "120363222@g.us" })).rejects.toThrow(/já está ligado/);
    await expect(ligarGrupoExistente(db, null, { nome: "Outro", origem: clinica, funcao: "avisos", jid: "120363333@g.us" })).rejects.toThrow(/cliente/);
  });

  it("editar a função e tirar do painel", async () => {
    const id = await ligarGrupoExistente(db, null, { nome: "Antigo", origem: clinica, funcao: "outro", jid: "120363222@g.us" });
    await editarGrupo(db, null, id, { funcao: "alerta_humano", clinicaId: clinica });
    expect((await listarGruposDoPainel(db)).find((g) => g.id === id)).toMatchObject({ funcao: "alerta_humano", clinicaId: clinica });
    await desligarGrupo(db, null, id);
    expect((await listarGruposDoPainel(db)).find((g) => g.id === id)).toBeUndefined();
  });
});
