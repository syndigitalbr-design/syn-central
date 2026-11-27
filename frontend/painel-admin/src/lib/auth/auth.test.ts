import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { admins, auditoria } from "@/db/schema";
import type { Db } from "@/db";
import { criarAdmin } from "./admins";
import { atualizarPerfil, entrarComSenha, sair, sessaoAtual, trocarSenha } from "./servico";

const EMAIL = "matheus@syngroup.online";
const SENHA = "Senha-Forte-26";
const T0 = new Date("2026-11-18T12:00:00Z");
const mais = (d: Date, ms: number) => new Date(d.getTime() + ms);
const MIN = 60_000;

let db: Db;
let adminId: string;

beforeEach(async () => {
  db = await criarDbTeste();
  ({ id: adminId } = await criarAdmin(db, { nome: "Matheus", email: EMAIL, senha: SENHA }));
});

async function logar(agora = T0) {
  const r = await entrarComSenha(db, EMAIL, SENHA, agora);
  if (!r.ok) throw new Error("senha deveria passar");
  return r.token;
}

describe("login", () => {
  it("senha certa cria sessão válida direto (sem código)", async () => {
    const token = await logar();
    expect((await sessaoAtual(db, token, mais(T0, MIN), 30))?.email).toBe(EMAIL);
  });

  it("e-mail em maiúsculas e com espaços também funciona", async () => {
    expect((await entrarComSenha(db, "  MATHEUS@syngroup.online ", SENHA, T0)).ok).toBe(true);
  });

  it("senha curta demais não cria admin", async () => {
    await expect(criarAdmin(db, { nome: "X", email: "x@y.com", senha: "123456789" })).rejects.toThrow(/10/);
  });

  it("e-mail inexistente → inválido (mesma resposta de senha errada)", async () => {
    expect(await entrarComSenha(db, "x@y.com", SENHA, T0)).toEqual({ ok: false, motivo: "invalido" });
  });

  it("5 senhas erradas → bloqueado por 15 min, depois volta", async () => {
    for (let i = 0; i < 4; i++) {
      expect(await entrarComSenha(db, EMAIL, "errada", T0)).toEqual({ ok: false, motivo: "invalido" });
    }
    expect(await entrarComSenha(db, EMAIL, "errada", T0)).toEqual({ ok: false, motivo: "bloqueado" });
    expect(await entrarComSenha(db, EMAIL, SENHA, mais(T0, 14 * MIN))).toEqual({ ok: false, motivo: "bloqueado" });
    expect((await entrarComSenha(db, EMAIL, SENHA, mais(T0, 16 * MIN))).ok).toBe(true);
  });

  it("8 senhas erradas AO MESMO TEMPO também bloqueiam (o erro é somado no banco; auditoria 27/11/2026)", async () => {
    const r = await Promise.all(Array.from({ length: 8 }, () => entrarComSenha(db, EMAIL, "errada", T0)));
    expect(r.some((x) => !x.ok && x.motivo === "bloqueado")).toBe(true);
    expect(await entrarComSenha(db, EMAIL, SENHA, mais(T0, MIN))).toEqual({ ok: false, motivo: "bloqueado" });
  });

  it("login certo zera o contador de erros", async () => {
    for (let i = 0; i < 4; i++) await entrarComSenha(db, EMAIL, "errada", T0);
    await logar();
    expect((await entrarComSenha(db, EMAIL, "errada", T0)).ok).toBe(false);
    expect(await entrarComSenha(db, EMAIL, "errada", T0)).toEqual({ ok: false, motivo: "invalido" });
  });

  it("sessão parada além de SESSION_IDLE_MINUTES expira; uso renova", async () => {
    const token = await logar();
    expect(await sessaoAtual(db, token, mais(T0, 25 * MIN), 30)).not.toBeNull();
    expect(await sessaoAtual(db, token, mais(T0, 50 * MIN), 30)).not.toBeNull();
    expect(await sessaoAtual(db, token, mais(T0, 81 * MIN), 30)).toBeNull();
  });

  it("conferir sem renovar não estende o prazo (atualização automática da tela)", async () => {
    const token = await logar();
    expect(await sessaoAtual(db, token, mais(T0, 20 * MIN), 30, false)).not.toBeNull();
    expect(await sessaoAtual(db, token, mais(T0, 31 * MIN), 30, false)).toBeNull();
  });

  it("sair encerra a sessão", async () => {
    const token = await logar();
    await sair(db, token);
    expect(await sessaoAtual(db, token, T0, 30)).toBeNull();
  });

  it("toda tentativa grava auditoria, com sucesso ou falha", async () => {
    await entrarComSenha(db, EMAIL, "errada", T0);
    await logar();
    const resumo = (await db.select().from(auditoria)).map((l) => `${l.acao}:${l.sucesso}`).sort();
    expect(resumo).toEqual(["admin.criar:true", "login.senha:false", "login.senha:true"].sort());
  });
});

describe("configurações da conta", () => {
  it("trocar senha exige a atual e encerra as outras sessões", async () => {
    const minha = await logar();
    const outra = await logar();
    await expect(trocarSenha(db, adminId, minha, "errada", "Nova-Senha-123")).rejects.toThrow(/atual/);
    await trocarSenha(db, adminId, minha, SENHA, "Nova-Senha-123");
    expect(await sessaoAtual(db, minha, T0, 30)).not.toBeNull();
    expect(await sessaoAtual(db, outra, T0, 30)).toBeNull();
    expect((await entrarComSenha(db, EMAIL, "Nova-Senha-123", T0)).ok).toBe(true);
  });

  it("perfil aceita foto pequena em data URL e recusa outra coisa", async () => {
    await atualizarPerfil(db, adminId, { nome: "Matheus S", fotoUrl: "data:image/jpeg;base64,AAAA" });
    const [a] = await db.select().from(admins).where(eq(admins.id, adminId));
    expect(a).toMatchObject({ nome: "Matheus S", fotoUrl: "data:image/jpeg;base64,AAAA" });
    await expect(atualizarPerfil(db, adminId, { nome: "M S", fotoUrl: "https://x.com/a.png" })).rejects.toThrow(/Foto/);
  });
});
