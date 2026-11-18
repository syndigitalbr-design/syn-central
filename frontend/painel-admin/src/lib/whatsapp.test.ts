import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria } from "@/db/schema";
import { criarClinica, obterClinica } from "./clinicas";
import { IntegracaoIndisponivel, type Evolution } from "./integracoes/evolution";
import {
  conectarWhatsapp,
  desconectarWhatsapp,
  sincronizarWhatsapp,
  vincularInstancia,
} from "./whatsapp";

function evoFalsa(sobrescrever: Partial<Evolution> = {}): Evolution {
  return {
    criarInstancia: vi.fn(async () => {}),
    status: vi.fn(async () => "conectando" as const),
    qrCode: vi.fn(async () => ({ base64: "data:image/png;base64,AAA" })),
    desconectar: vi.fn(async () => {}),
    testar: vi.fn(async () => 1),
    ...sobrescrever,
  };
}

let db: Db;
let id: string;
beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, { nome: "Clínica Sorriso", nicho: "odonto" });
});

describe("WhatsApp da clínica", () => {
  it("conectar cria a instância syn-<slug>, marca 'conectando' e audita", async () => {
    const evo = evoFalsa();
    await conectarWhatsapp(db, evo, null, id);
    expect(evo.criarInstancia).toHaveBeenCalledWith("syn-clinica-sorriso");
    const c = await obterClinica(db, id);
    expect(c?.whatsapp).toMatchObject({ instancia: "syn-clinica-sorriso", status: "conectando" });
    const a = await db.select().from(auditoria);
    expect(a.some((l) => l.acao === "whatsapp.conectar" && l.sucesso)).toBe(true);
  });

  it("Evolution fora do ar ao conectar → erro amigável e auditoria de falha", async () => {
    const evo = evoFalsa({
      criarInstancia: vi.fn(async () => {
        throw new IntegracaoIndisponivel("Evolution", "sem conexão");
      }),
    });
    await expect(conectarWhatsapp(db, evo, null, id)).rejects.toThrow(/Evolution indisponível/);
    expect((await obterClinica(db, id))?.whatsapp.status).toBe("sem_instancia");
    const a = await db.select().from(auditoria);
    expect(a.some((l) => l.acao === "whatsapp.conectar" && !l.sucesso)).toBe(true);
  });

  it("sincronizar grava o status real; instância apagada na Evolution volta a 'sem_instancia'", async () => {
    await conectarWhatsapp(db, evoFalsa(), null, id);
    await sincronizarWhatsapp(db, evoFalsa({ status: vi.fn(async () => "conectado" as const) }), id);
    expect((await obterClinica(db, id))?.whatsapp.status).toBe("conectado");
    await sincronizarWhatsapp(db, evoFalsa({ status: vi.fn(async () => "inexistente" as const) }), id);
    expect((await obterClinica(db, id))?.whatsapp).toMatchObject({ instancia: null, status: "sem_instancia" });
  });

  it("vincular instância existente confere na Evolution antes", async () => {
    await expect(
      vincularInstancia(db, evoFalsa({ status: vi.fn(async () => "inexistente" as const) }), null, id, "nao-existe"),
    ).rejects.toThrow(/não existe/);
    await vincularInstancia(db, evoFalsa({ status: vi.fn(async () => "conectado" as const) }), null, id, " syn-teste ");
    expect((await obterClinica(db, id))?.whatsapp).toMatchObject({ instancia: "syn-teste", status: "conectado" });
  });

  it("desconectar chama logout e marca 'desconectado'", async () => {
    await vincularInstancia(db, evoFalsa({ status: vi.fn(async () => "conectado" as const) }), null, id, "syn-teste");
    const evo = evoFalsa();
    await desconectarWhatsapp(db, evo, null, id);
    expect(evo.desconectar).toHaveBeenCalledWith("syn-teste");
    expect((await obterClinica(db, id))?.whatsapp.status).toBe("desconectado");
  });
});
