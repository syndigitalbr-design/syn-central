import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { admins, auditoria } from "@/db/schema";
import type { Db } from "@/db";
import { codigoTotp } from "@/lib/seguranca/totp";
import { criarAdmin } from "./admins";
import { confirmar2fa, entrarComSenha, sair, sessaoAtual } from "./servico";

const EMAIL = "matheus@syngroup.online";
const SENHA = "Senha-Muito-Forte-2026";
const T0 = new Date("2026-11-18T12:00:00Z");
const mais = (d: Date, ms: number) => new Date(d.getTime() + ms);
const MIN = 60_000;

let db: Db;
let segredo: string;

beforeEach(async () => {
  db = await criarDbTeste();
  ({ segredo } = await criarAdmin(db, { nome: "Matheus", email: EMAIL, senha: SENHA }));
});

async function logar(agora = T0) {
  const r = await entrarComSenha(db, EMAIL, SENHA, agora);
  if (!r.ok) throw new Error("senha deveria passar");
  return r.pendente2fa;
}

describe("login", () => {
  it("senha certa + código certo cria sessão válida", async () => {
    const pendente = await logar();
    const r = await confirmar2fa(db, pendente, codigoTotp(segredo, T0.getTime()), T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const admin = await sessaoAtual(db, r.token, mais(T0, MIN));
    expect(admin?.email).toBe(EMAIL);
  });

  it("e-mail em maiúsculas e com espaços também funciona", async () => {
    const r = await entrarComSenha(db, "  MATHEUS@syngroup.online ", SENHA, T0);
    expect(r.ok).toBe(true);
  });

  it("token pendente de 2 etapas não serve como sessão", async () => {
    const pendente = await logar();
    expect(await sessaoAtual(db, pendente, T0)).toBeNull();
  });

  it("e-mail inexistente → inválido (mesma resposta de senha errada)", async () => {
    expect(await entrarComSenha(db, "x@y.com", SENHA, T0)).toEqual({
      ok: false,
      motivo: "invalido",
    });
  });

  it("5 senhas erradas → bloqueado por 15 min, depois volta", async () => {
    for (let i = 0; i < 4; i++) {
      expect(await entrarComSenha(db, EMAIL, "errada", T0)).toEqual({
        ok: false,
        motivo: "invalido",
      });
    }
    expect(await entrarComSenha(db, EMAIL, "errada", T0)).toEqual({
      ok: false,
      motivo: "bloqueado",
    });
    // mesmo com a senha certa, continua bloqueado
    expect(await entrarComSenha(db, EMAIL, SENHA, mais(T0, 14 * MIN))).toEqual({
      ok: false,
      motivo: "bloqueado",
    });
    const depois = await entrarComSenha(db, EMAIL, SENHA, mais(T0, 16 * MIN));
    expect(depois.ok).toBe(true);
  });

  it("código de 2 etapas errado 5 vezes também bloqueia", async () => {
    for (let i = 0; i < 5; i++) {
      const pendente = await logar();
      expect((await confirmar2fa(db, pendente, "000000", T0)).ok).toBe(false);
    }
    expect(await entrarComSenha(db, EMAIL, SENHA, T0)).toEqual({
      ok: false,
      motivo: "bloqueado",
    });
  });

  it("código já usado não pode ser usado de novo (anti-replay)", async () => {
    const codigo = codigoTotp(segredo, T0.getTime());
    expect((await confirmar2fa(db, await logar(), codigo, T0)).ok).toBe(true);
    const outra = await logar(mais(T0, 5_000));
    expect((await confirmar2fa(db, outra, codigo, mais(T0, 5_000))).ok).toBe(false);
  });

  it("etapa de código expira em 5 minutos", async () => {
    const pendente = await logar();
    const tarde = mais(T0, 6 * MIN);
    const r = await confirmar2fa(db, pendente, codigoTotp(segredo, tarde.getTime()), tarde);
    expect(r.ok).toBe(false);
  });

  it("sessão parada além de SESSION_IDLE_MINUTES expira; uso renova", async () => {
    const r = await confirmar2fa(db, await logar(), codigoTotp(segredo, T0.getTime()), T0);
    if (!r.ok) throw new Error("deveria logar");
    expect(await sessaoAtual(db, r.token, mais(T0, 25 * MIN))).not.toBeNull();
    // renovada aos 25 min → ainda vale aos 50
    expect(await sessaoAtual(db, r.token, mais(T0, 50 * MIN))).not.toBeNull();
    // 31 min sem uso → expira
    expect(await sessaoAtual(db, r.token, mais(T0, 81 * MIN))).toBeNull();
  });

  it("conferir sem renovar não estende o prazo (atualização automática da tela)", async () => {
    const r = await confirmar2fa(db, await logar(), codigoTotp(segredo, T0.getTime()), T0);
    if (!r.ok) throw new Error("deveria logar");
    expect(await sessaoAtual(db, r.token, mais(T0, 20 * MIN), 30, false)).not.toBeNull();
    // não renovou aos 20 min → aos 31 min expira
    expect(await sessaoAtual(db, r.token, mais(T0, 31 * MIN), 30, false)).toBeNull();
  });

  it("sair encerra a sessão", async () => {
    const r = await confirmar2fa(db, await logar(), codigoTotp(segredo, T0.getTime()), T0);
    if (!r.ok) throw new Error("deveria logar");
    await sair(db, r.token);
    expect(await sessaoAtual(db, r.token, T0)).toBeNull();
  });

  it("toda tentativa grava auditoria, com sucesso ou falha", async () => {
    await entrarComSenha(db, EMAIL, "errada", T0);
    const pendente = await logar();
    await confirmar2fa(db, pendente, codigoTotp(segredo, T0.getTime()), T0);
    const linhas = await db.select().from(auditoria);
    const resumo = linhas.map((l) => `${l.acao}:${l.sucesso}`).sort();
    expect(resumo).toEqual(
      ["admin.criar:true", "login.2fa:true", "login.senha:false", "login.senha:true"].sort(),
    );
  });

  it("segredo do código fica cifrado no banco", async () => {
    const [a] = await db.select().from(admins).where(eq(admins.email, EMAIL));
    expect(a.totpSegredoCifrado).not.toContain(segredo);
    expect(a.totpSegredoCifrado.startsWith("v1:")).toBe(true);
  });
});
