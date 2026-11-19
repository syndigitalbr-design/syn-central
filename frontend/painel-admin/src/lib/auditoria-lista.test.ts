import { describe, expect, it } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { auditoria } from "@/db/schema";
import { criarAdmin } from "./auth/admins";
import { lerFiltroArquivo, listarArquivo, listarRecentes, RECENTES, semanaDoDia, totalNoArquivo } from "./auditoria-lista";

process.env.APP_SECRET_KEY ??= Buffer.alloc(32, 7).toString("base64");

// quinta, 19/11/2026, 15:00 em Brasília
const agora = new Date("2026-11-19T18:00:00Z");

describe("filtros do Arquivo", () => {
  it("padrão: esta semana (segunda a domingo)", () => {
    const f = lerFiltroArquivo({}, agora);
    expect(f.modo).toBe("semana");
    expect(f.periodo).toEqual({ de: "2026-11-16", ate: "2026-11-22" });
    expect(semanaDoDia("2026-11-19")).toBe("2026-W47");
  });

  it("mês, dia e período", () => {
    expect(lerFiltroArquivo({ modo: "mes", mes: "2026-02" }, agora).periodo).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
    expect(lerFiltroArquivo({ modo: "dia", dia: "2026-11-03" }, agora).periodo).toEqual({ de: "2026-11-03", ate: "2026-11-03" });
    expect(lerFiltroArquivo({ modo: "periodo", de: "2026-10-01", ate: "2026-10-15" }, agora).periodo).toEqual({ de: "2026-10-01", ate: "2026-10-15" });
  });

  it("valor ruim cai no padrão; quem precisa ser um id", () => {
    const f = lerFiltroArquivo({ modo: "periodo", de: "2026-12-01", ate: "2026-01-01", quem: "x'; drop" }, agora);
    expect(f.periodo).toEqual({ de: "2026-11-16", ate: "2026-11-22" });
    expect(f.quem).toBeNull();
    expect(lerFiltroArquivo({ modo: "invasor" }, agora).modo).toBe("semana");
  });
});

describe("Recentes × Arquivo", () => {
  it("recentes = 100 últimos; o resto vai para o arquivo, filtrável por período e por quem fez", async () => {
    const db = await criarDbTeste();
    const breno = (await criarAdmin(db, { nome: "Breno", email: "b@x.com", senha: "senhaforte123" })).id;
    const matheus = (await criarAdmin(db, { nome: "Matheus", email: "m@x.com", senha: "senhaforte123" })).id;
    await db.delete(auditoria); // criarAdmin registra; começa limpo
    // 130 registros, um a cada 30 min (todos nesta semana); os 30 mais antigos são do Breno
    const linhas = Array.from({ length: 130 }, (_, i) => ({
      adminId: i < 30 ? breno : matheus,
      acao: "clinica.atualizar",
      sucesso: true,
      criadoEm: new Date(agora.getTime() - (130 - i) * 1800_000),
    }));
    await db.insert(auditoria).values(linhas);

    const recentes = await listarRecentes(db);
    expect(recentes).toHaveLength(RECENTES);
    expect(await totalNoArquivo(db)).toBe(30);

    const semana = lerFiltroArquivo({ ver: "arquivo" }, agora);
    const r = await listarArquivo(db, semana);
    expect(r.linhas).toHaveLength(30);
    const idsRecentes = new Set(recentes.map((l) => l.id));
    expect(r.linhas.some((l) => idsRecentes.has(l.id))).toBe(false);

    expect((await listarArquivo(db, { ...semana, quem: matheus })).linhas).toHaveLength(0);
    expect((await listarArquivo(db, { ...semana, quem: breno })).linhas).toHaveLength(30);
    const outroMes = lerFiltroArquivo({ modo: "mes", mes: "2026-10" }, agora);
    expect((await listarArquivo(db, outroMes)).linhas).toHaveLength(0);
  });
});
