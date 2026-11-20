import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicas, clinicaWhatsapp } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { alertas } from "./inicio";
import { criarEvolution, type Evolution } from "./integracoes/evolution";
import { conferirNumero, lerNumeroDaClinica, mesmoNumero, trocarNumero, validarNumero } from "./numero-clinica";

const evoFalsa = (o: { controleConectado?: boolean; existe?: boolean } = {}) =>
  ({
    status: vi.fn(async () => (o.controleConectado === false ? "desconectado" : "conectado")),
    numeroTemWhatsapp: vi.fn(async () => o.existe !== false),
  }) as unknown as Evolution;

describe("número do cliente", () => {
  it("lê com DDD e compara com ou sem o 9º dígito", () => {
    expect(lerNumeroDaClinica("(11) 99999-0000")).toBe("5511999990000");
    expect(() => lerNumeroDaClinica("1234")).toThrow(/DDD/);
    expect(mesmoNumero("5511999990000", "551199990000")).toBe(true);
    expect(mesmoNumero("5511999990000", "5511999990001")).toBe(false);
  });

  it("a Evolution confere pelo WhatsApp do Controle; sem WhatsApp = recusa; Controle desconectado = segue avisando", async () => {
    const db = await criarDbTeste();
    expect((await conferirNumero(db, evoFalsa(), "5511999990000")).estado).toBe("existe");
    await expect(validarNumero(db, evoFalsa({ existe: false }), "11 99999-0000")).rejects.toThrow(/não tem WhatsApp/);
    const r = await validarNumero(db, evoFalsa({ controleConectado: false }), "11 99999-0000");
    expect(r.conferencia.estado).toBe("nao_conferido");
  });

  it("não deixa dois clientes com o mesmo número; trocar confere de novo", async () => {
    const db = await criarDbTeste();
    const a = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" }, { numeroEsperado: "5511999990000" });
    await expect(validarNumero(db, evoFalsa(), "11 9999-0000")).rejects.toThrow(/já é do cliente Bella/);
    // a própria clínica pode manter o número
    await trocarNumero(db, evoFalsa(), null, a, "11 99999-0000");
    const b = await criarClinica(db, null, { nome: "Sorriso", nicho: "odonto" });
    await expect(trocarNumero(db, evoFalsa(), null, b, "11 99999-0000")).rejects.toThrow(/Bella/);
  });

  it("celular errado conectado vira alerta urgente no Início", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" }, { numeroEsperado: "5511999990000" });
    await db.update(clinicas).set({ status: "ativa" }).where(eq(clinicas.id, id));
    await db.update(clinicaWhatsapp).set({ status: "conectado", numero: "5521888887777" }).where(eq(clinicaWhatsapp.clinicaId, id));
    const lista = await alertas(db, { agora: new Date(), acessoProtegido: null });
    expect(lista.find((x) => x.id === `numero-${id}`)).toMatchObject({ urgencia: 1, titulo: "Bella: conectaram o número errado" });
  });
});

describe("Evolution: número e código de conexão", () => {
  type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;
  const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
  const evo = (f: Fetch) => criarEvolution({ url: "https://evo.teste", apiKey: "k", fetch: f as typeof fetch, timeoutMs: 50 });

  it("connect com ?number devolve o código de 8 letras", async () => {
    const f = vi.fn<Fetch>(async () => json(200, { base64: "data:x", pairingCode: "WZYEH1YY" }));
    expect(await evo(f).qrCode("syn-a", "5511999990000")).toEqual({ base64: "data:x", codigo: "WZYEH1YY" });
    expect(String(f.mock.calls[0][0])).toBe("https://evo.teste/instance/connect/syn-a?number=5511999990000");
  });

  it("whatsappNumbers: exists true/false", async () => {
    const sim = vi.fn<Fetch>(async () => json(201, [{ exists: true, jid: "5511999990000@s.whatsapp.net" }]));
    expect(await evo(sim).numeroTemWhatsapp("syn-teste", "5511999990000")).toBe(true);
    expect(JSON.parse(String(sim.mock.calls[0][1]?.body))).toEqual({ numbers: ["5511999990000"] });
    const nao = vi.fn<Fetch>(async () => json(201, [{ exists: false }]));
    expect(await evo(nao).numeroTemWhatsapp("syn-teste", "5511999990000")).toBe(false);
  });
});
