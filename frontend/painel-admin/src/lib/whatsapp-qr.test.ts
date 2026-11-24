import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaWhatsapp } from "@/db/schema";
import { criarClinica } from "./clinicas";
import type { Evolution } from "./integracoes/evolution";
import { desconectarWhatsapp } from "./whatsapp";
import { _limparPareamentos, encerrarPareamento, estadoPareamento, iniciarPareamento } from "./whatsapp-qr";

/** Evolution de mentira: guarda o estado da conexão e conta as chamadas. */
function evoFalsa(inicial: "desconectado" | "conectado" = "desconectado") {
  let estado: string = inicial;
  let n = 0;
  const evo = {
    status: vi.fn(async () => estado),
    qrCode: vi.fn(async (_i: string, numero?: string) => ({ base64: `qr-${++n}`, codigo: numero ? "WZYEH1YY" : null })),
    desconectar: vi.fn(async () => {
      estado = "desconectado";
    }),
    perfil: vi.fn(async () => ({ nome: "Bella", numero: "5511999990000", fotoUrl: null })),
  } as unknown as Evolution;
  return { evo, conectar: () => (estado = "conectado"), chamadas: () => (evo.qrCode as ReturnType<typeof vi.fn>).mock.calls };
}

let db: Db;
let id: string;
beforeEach(async () => {
  _limparPareamentos();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-23T15:00:00Z"));
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" }, { numeroEsperado: "5511999990000" });
  await db.update(clinicaWhatsapp).set({ instancia: "syn-bella", status: "desconectado" }).where(eq(clinicaWhatsapp.clinicaId, id));
});
afterEach(() => vi.useRealTimers());

describe("pareamento do WhatsApp (revisão de 23/11)", () => {
  it("o QR NUNCA vai com o número (com número a Evolution entra no modo código e o QR não escaneia)", async () => {
    const f = evoFalsa();
    const e = await iniciarPareamento(db, f.evo, id, "qr", "Matheus");
    expect(e).toMatchObject({ ativo: true, modo: "qr", qr: "qr-1", quem: "Matheus", temNumero: true, restanteMs: 60_000 });
    expect(f.chamadas()).toEqual([["syn-bella", undefined]]);
  });

  it("o sócio que clica depois vê o MESMO QR (ninguém gera por cima)", async () => {
    const f = evoFalsa();
    const [a, b] = await Promise.all([
      iniciarPareamento(db, f.evo, id, "qr", "Matheus"),
      iniciarPareamento(db, f.evo, id, "qr", "Breno"),
    ]);
    expect(a.qr).toBe(b.qr);
    expect(f.chamadas()).toHaveLength(1);
    const c = await iniciarPareamento(db, f.evo, id, "qr", "Breno");
    expect(c).toMatchObject({ qr: "qr-1", quem: "Matheus" });
    // quem só está olhando vê o mesmo
    expect(await estadoPareamento(db, f.evo, id)).toMatchObject({ ativo: true, qr: "qr-1", quem: "Matheus" });
  });

  it("só o servidor renova o QR, a cada 20 s, uma vez só para todos", async () => {
    const f = evoFalsa();
    await iniciarPareamento(db, f.evo, id, "qr", "Matheus");
    vi.setSystemTime(new Date("2026-11-23T15:00:10Z"));
    await estadoPareamento(db, f.evo, id);
    expect(f.chamadas()).toHaveLength(1);
    vi.setSystemTime(new Date("2026-11-23T15:00:21Z"));
    await Promise.all([estadoPareamento(db, f.evo, id), estadoPareamento(db, f.evo, id)]);
    expect(f.chamadas()).toHaveLength(2);
    expect(f.chamadas()[1]).toEqual(["syn-bella"]);
    expect((await estadoPareamento(db, f.evo, id)).qr).toBe("qr-2");
  });

  it("código: só quando pedido, com o número; trocar de modo recomeça limpo", async () => {
    const f = evoFalsa();
    await iniciarPareamento(db, f.evo, id, "qr", "Matheus");
    const e = await iniciarPareamento(db, f.evo, id, "codigo", "Breno");
    expect(e).toMatchObject({ ativo: true, modo: "codigo", codigo: "WZYEH1YY", numero: "5511999990000", quem: "Breno", restanteMs: 120_000 });
    expect(f.chamadas().at(-1)).toEqual(["syn-bella", "5511999990000"]);
    expect(f.evo.desconectar).toHaveBeenCalled();
  });

  it("sem número da empresa, o código explica o que falta", async () => {
    const f = evoFalsa();
    await db.update(clinicaWhatsapp).set({ numeroEsperado: null }).where(eq(clinicaWhatsapp.clinicaId, id));
    const e = await iniciarPareamento(db, f.evo, id, "codigo", "Matheus");
    expect(e).toMatchObject({ ativo: false, temNumero: false });
    expect(e.erro).toMatch(/número da empresa/);
  });

  it("expira para todos depois de 1 minuto e avisa", async () => {
    const f = evoFalsa();
    await iniciarPareamento(db, f.evo, id, "qr", "Matheus");
    vi.setSystemTime(new Date("2026-11-23T15:01:01Z"));
    expect(await estadoPareamento(db, f.evo, id)).toMatchObject({ ativo: false, expirou: true });
  });

  it("escaneou: fecha o pareamento para todos e o status vira conectado", async () => {
    const f = evoFalsa();
    await iniciarPareamento(db, f.evo, id, "qr", "Matheus");
    f.conectar();
    vi.setSystemTime(new Date("2026-11-23T15:00:05Z"));
    expect(await estadoPareamento(db, f.evo, id)).toMatchObject({ ativo: false, status: "conectado" });
    const [w] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, id));
    expect(w.status).toBe("conectado");
  });

  it("já conectado: não gera QR nenhum", async () => {
    const f = evoFalsa("conectado");
    expect(await iniciarPareamento(db, f.evo, id, "qr", "Matheus")).toMatchObject({ ativo: false, status: "conectado" });
    expect(f.chamadas()).toHaveLength(0);
  });

  it("Cancelar fecha para todos", async () => {
    const f = evoFalsa();
    await iniciarPareamento(db, f.evo, id, "qr", "Matheus");
    encerrarPareamento(id);
    expect((await estadoPareamento(db, f.evo, id)).ativo).toBe(false);
  });
});

/**
 * Evolution de mentira para o desconectar: `logout` devolve o que a Evolution responderia.
 * Caso real de 23/11: a sessão da Evolution tinha caído por dentro (responde 400 "not connected"),
 * mas o celular continuava com o aparelho "Evolution API" em Dispositivos conectados.
 */
function evoLogout(roteiro: { status: number; motivo?: string }[], reabre: boolean) {
  let estado = "conectado";
  const passos: string[] = [];
  const evo = {
    status: vi.fn(async () => estado),
    logout: vi.fn(async () => {
      const r = roteiro.shift() ?? { status: 200 };
      passos.push(`logout:${r.status}`);
      if (r.status < 300) estado = "desconectado";
      return { ok: r.status < 300, status: r.status, motivo: r.motivo ?? "" };
    }),
    reabrir: vi.fn(async () => {
      passos.push("reabrir");
      if (reabre) estado = "conectado";
    }),
    desconectar: vi.fn(async () => undefined),
    apagar: vi.fn(async () => {
      passos.push("apagar");
      estado = "inexistente";
      return true;
    }),
  } as unknown as Evolution;
  return { evo, passos, setEstado: (e: string) => (estado = e) };
}
const semEspera = { esperar: async () => undefined };

describe("desconectar de verdade (tirar o aparelho do celular)", () => {
  beforeEach(async () => {
    await db.update(clinicaWhatsapp).set({ status: "conectado", numero: "5511999990000", nomePerfil: "Bella", foto: "data:x" }).where(eq(clinicaWhatsapp.clinicaId, id));
  });

  it("logout aceito: tira o aparelho, fecha o QR e apaga foto, nome e número da tela", async () => {
    const f = evoLogout([{ status: 200 }], true);
    await desconectarWhatsapp(db, f.evo, null, id, semEspera);
    expect(f.passos).toEqual(["logout:200"]);
    const [w] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, id));
    expect(w).toMatchObject({ status: "desconectado", numero: null, nomePerfil: null, foto: null, instancia: "syn-bella" });
  });

  it("Evolution diz 'não está conectado' (sessão caída por dentro): reabre a sessão e faz o logout de novo", async () => {
    const f = evoLogout([{ status: 400, motivo: "The instance is not connected" }, { status: 200 }], true);
    f.setEstado("desconectado");
    await desconectarWhatsapp(db, f.evo, null, id, semEspera);
    expect(f.passos).toEqual(["logout:400", "reabrir", "logout:200"]);
  });

  it("não deu para tirar o aparelho: NÃO finge que deu; diz o motivo e como tirar pelo celular", async () => {
    const f = evoLogout([{ status: 400, motivo: "The instance is not connected" }], false);
    f.setEstado("desconectado");
    const erro = await desconectarWhatsapp(db, f.evo, null, id, semEspera).catch((e) => e);
    expect(erro.message).toMatch(/The instance is not connected/);
    expect(erro.message).toMatch(/Dispositivos conectados/);
    // o painel para de usar a conexão (a Evolution já não recebe nada), mas o aviso fica claro
    const [w] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, id));
    expect(w.status).toBe("desconectado");
  });

  it("logout respondeu ok mas a Evolution continua dizendo conectado: apaga a conexão dela (tira o aparelho)", async () => {
    const f = evoLogout([{ status: 200 }], true);
    (f.evo.logout as ReturnType<typeof vi.fn>).mockImplementation(async () => ({ ok: true, status: 200, motivo: "" }));
    expect(await desconectarWhatsapp(db, f.evo, null, id, semEspera)).toBe("conexao_apagada");
    expect(f.passos).toContain("apagar");
    const [w] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, id));
    expect(w).toMatchObject({ status: "sem_instancia", instancia: null, foto: null, numero: null });
  });

  it("caso real de 23/11: desconectar logo depois de conectar dá erro 500, mas o aparelho saiu: conta como desconectado", async () => {
    const f = evoLogout([], true);
    (f.evo.logout as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      f.setEstado("desconectado"); // o celular saiu, mesmo com a Evolution respondendo erro
      return { ok: false, status: 0, motivo: "Evolution indisponível: erro 500." };
    });
    expect(await desconectarWhatsapp(db, f.evo, null, id, semEspera)).toBe("desconectado");
    expect(f.passos).not.toContain("apagar");
    const [w] = await db.select().from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, id));
    expect(w).toMatchObject({ status: "desconectado", foto: null, numero: null, instancia: "syn-bella" });
  });

  it("erro 500 e a Evolution travada em 'conectado': apaga a conexão dela (a tela não volta a mostrar conectado)", async () => {
    const f = evoLogout([{ status: 500 }], true);
    (f.evo.logout as ReturnType<typeof vi.fn>).mockImplementation(async () => ({ ok: false, status: 0, motivo: "erro 500" }));
    expect(await desconectarWhatsapp(db, f.evo, null, id, semEspera)).toBe("conexao_apagada");
  });

  it("conexão vinculada à mão (ex.: syn-teste) travada: nunca apaga, avisa como tirar pelo celular", async () => {
    await db.update(clinicaWhatsapp).set({ instancia: "syn-teste" }).where(eq(clinicaWhatsapp.clinicaId, id));
    const f = evoLogout([], true);
    (f.evo.logout as ReturnType<typeof vi.fn>).mockImplementation(async () => ({ ok: false, status: 0, motivo: "erro 500" }));
    await expect(desconectarWhatsapp(db, f.evo, null, id, semEspera)).rejects.toThrow(/Dispositivos conectados/);
    expect(f.evo.apagar).not.toHaveBeenCalled();
  });
});
