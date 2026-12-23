import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { auditoria } from "@/db/schema";
import { criarClinica, obterClinica } from "./clinicas";
import {
  IntegracaoIndisponivel,
  type Evolution,
} from "./integracoes/evolution";
import {
  conectarWhatsapp,
  atualizarPerfilWhatsapp,
  baixarImagem,
  desconectarWhatsapp,
  sincronizarWhatsapp,
  vincularInstancia,
} from "./whatsapp";

function evoFalsa(sobrescrever: Partial<Evolution> = {}): Evolution {
  return {
    criarInstancia: vi.fn(async () => null),
    status: vi.fn(async () => "conectando" as const),
    qrCode: vi.fn(async () => ({
      base64: "data:image/png;base64,AAA",
      codigo: null,
    })),
    desconectar: vi.fn(async () => {}),
    logout: vi.fn(async () => ({ ok: true, status: 200, motivo: "" })),
    reabrir: vi.fn(async () => {}),
    reiniciar: vi.fn(async () => true),
    fotoDoContato: vi.fn(async () => null),
    enviarMidia: vi.fn(async () => null),
    criarGrupo: vi.fn(async () => "1203@g.us"),
    conviteDoGrupo: vi.fn(async () => null),
    promoverAdmin: vi.fn(async () => {}),
    adicionarAoGrupo: vi.fn(async () => {}),
    participantesDoGrupo: vi.fn(async () => []),
    pessoasDoGrupo: vi.fn(async () => []),
    removerDoGrupo: vi.fn(async () => {}),
    sairDoGrupo: vi.fn(async () => {}),
    listarGrupos: vi.fn(async () => []),
    enviarTexto: vi.fn(async () => "WA-OUT"),
    digitando: vi.fn(async () => {}),
    testar: vi.fn(async () => 1),
    perfil: vi.fn(async () => ({
      nome: "Clínica Sorriso",
      numero: "5511999990000",
      fotoUrl: "https://pps.whatsapp.net/f.jpg",
    })),
    numeroTemWhatsapp: vi.fn(async () => true),
    webhook: vi.fn(async () => null),
    ouvirGrupos: vi.fn(async () => true),
    definirWebhook: vi.fn(async () => {}),
    baixarMidia: vi.fn(async () => null),
    apagar: vi.fn(async () => true),
    ...sobrescrever,
  };
}

let db: Db;
let id: string;
beforeEach(async () => {
  db = await criarDbTeste();
  id = await criarClinica(db, null, {
    nome: "Clínica Sorriso",
    nicho: "odonto",
  });
});

describe("WhatsApp do cliente", () => {
  it("conectar cria a instância syn-<slug>, marca 'conectando' e audita", async () => {
    const evo = evoFalsa();
    await conectarWhatsapp(db, evo, null, id);
    expect(evo.criarInstancia).toHaveBeenCalledWith("syn-clinica-sorriso");
    const c = await obterClinica(db, id);
    expect(c?.whatsapp).toMatchObject({
      instancia: "syn-clinica-sorriso",
      status: "conectando",
    });
    const a = await db.select().from(auditoria);
    expect(a.some((l) => l.acao === "whatsapp.conectar" && l.sucesso)).toBe(
      true,
    );
  });

  it("Evolution fora do ar ao conectar → erro amigável e auditoria de falha", async () => {
    const evo = evoFalsa({
      criarInstancia: vi.fn(async () => {
        throw new IntegracaoIndisponivel("Evolution", "sem conexão");
      }),
    });
    await expect(conectarWhatsapp(db, evo, null, id)).rejects.toThrow(
      /Evolution indisponível/,
    );
    expect((await obterClinica(db, id))?.whatsapp.status).toBe("sem_instancia");
    const a = await db.select().from(auditoria);
    expect(a.some((l) => l.acao === "whatsapp.conectar" && !l.sucesso)).toBe(
      true,
    );
  });

  it("sincronizar grava o status real; instância apagada na Evolution volta a 'sem_instancia'", async () => {
    await conectarWhatsapp(db, evoFalsa(), null, id);
    await sincronizarWhatsapp(
      db,
      evoFalsa({ status: vi.fn(async () => "conectado" as const) }),
      id,
    );
    expect((await obterClinica(db, id))?.whatsapp.status).toBe("conectado");
    await sincronizarWhatsapp(
      db,
      evoFalsa({ status: vi.fn(async () => "inexistente" as const) }),
      id,
    );
    expect((await obterClinica(db, id))?.whatsapp).toMatchObject({
      instancia: null,
      status: "sem_instancia",
    });
  });

  it("vincular instância existente confere na Evolution antes", async () => {
    await expect(
      vincularInstancia(
        db,
        evoFalsa({ status: vi.fn(async () => "inexistente" as const) }),
        null,
        id,
        "nao-existe",
      ),
    ).rejects.toThrow(/não existe/);
    await vincularInstancia(
      db,
      evoFalsa({ status: vi.fn(async () => "conectado" as const) }),
      null,
      id,
      " syn-teste ",
    );
    expect((await obterClinica(db, id))?.whatsapp).toMatchObject({
      instancia: "syn-teste",
      status: "conectado",
    });
  });

  it("desconectar chama logout e marca 'desconectado'", async () => {
    await vincularInstancia(
      db,
      evoFalsa({ status: vi.fn(async () => "conectado" as const) }),
      null,
      id,
      "syn-teste",
    );
    const evo = evoFalsa();
    await desconectarWhatsapp(db, evo, null, id);
    expect(evo.logout).toHaveBeenCalledWith("syn-teste");
    expect((await obterClinica(db, id))?.whatsapp.status).toBe("desconectado");
  });
});

describe("foto do WhatsApp", () => {
  const conectado = { status: vi.fn(async () => "conectado" as const) };

  it("baixa a foto, guarda como imagem e salva número e nome", async () => {
    await vincularInstancia(db, evoFalsa(conectado), null, id, "syn-teste");
    const r = await atualizarPerfilWhatsapp(db, evoFalsa(), id, {
      baixar: async () => "data:image/jpeg;base64,AAA",
    });
    expect(r).toBe("atualizado");
    expect((await obterClinica(db, id))?.whatsapp).toMatchObject({
      foto: "data:image/jpeg;base64,AAA",
      numero: "5511999990000",
      nomePerfil: "Clínica Sorriso",
    });
  });

  it("sem foto no WhatsApp fica sem foto; só busca de novo depois de 6 h", async () => {
    await vincularInstancia(db, evoFalsa(conectado), null, id, "syn-teste");
    const agora = new Date("2026-11-18T12:00:00Z");
    const semFoto = evoFalsa({
      perfil: vi.fn(async () => ({
        nome: null,
        numero: "55119",
        fotoUrl: null,
      })),
    });
    await atualizarPerfilWhatsapp(db, semFoto, id, { agora });
    expect((await obterClinica(db, id))?.whatsapp.foto).toBeNull();
    const evo = evoFalsa();
    expect(
      await atualizarPerfilWhatsapp(db, evo, id, {
        seVencida: true,
        agora: new Date(agora.getTime() + 3600_000),
      }),
    ).toBe("em_dia");
    expect(evo.perfil).not.toHaveBeenCalled();
  });

  it("cliente sem WhatsApp conectado não busca nada", async () => {
    expect(await atualizarPerfilWhatsapp(db, evoFalsa(), id)).toBe(
      "sem_conexao",
    );
  });

  it("baixarImagem recusa o que não é imagem ou é grande demais", async () => {
    const img = (tipo: string, bytes: number) =>
      (async () =>
        new Response(new Uint8Array(bytes), {
          headers: { "content-type": tipo },
        })) as unknown as typeof fetch;
    expect(await baixarImagem("https://x/a", img("image/jpeg", 10))).toMatch(
      /^data:image\/jpeg;base64,/,
    );
    expect(await baixarImagem("https://x/a", img("text/html", 10))).toBeNull();
    expect(
      await baixarImagem("https://x/a", img("image/png", 500_000)),
    ).toBeNull();
  });
});
