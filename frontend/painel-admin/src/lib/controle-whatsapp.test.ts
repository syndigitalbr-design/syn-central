import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaWhatsapp, recursosControle } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { criarGrupoWhatsapp, desligarGrupo, editarGrupo, ligarGrupoExistente, listarGruposDoPainel, numeroDaSyn, origensDeGrupo, qrNumeroSyn } from "./controle-whatsapp";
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
