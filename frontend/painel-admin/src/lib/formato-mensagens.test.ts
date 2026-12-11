import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, preferencias } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { NICHO_FORMATO, removerFormatoMensagens } from "./formato-mensagens";
import { instalarCatalogo, lerComportamento, type Categoria } from "./ia-contexto";

let db: Db;
let cli: string;
beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Oficina", nicho: "outro" });
  await instalarCatalogo(db);
});

describe("o nicho Mensagens picotadas saiu (11/12/2026)", () => {
  it("tira o nicho e as 3 opções do catálogo e das marcações do cliente; o resto fica igual; rodar de novo não muda nada", async () => {
    const antes = await lerComportamento(db);
    const picotadas: Categoria[] = [
      { id: NICHO_FORMATO, nome: "Mensagens picotadas", texto: "", ativo: true, escolha: "uma" },
      { id: `${NICHO_FORMATO}:tudo-junto`, nichoId: NICHO_FORMATO, nome: "Tudo junto", texto: "x", ativo: false },
      { id: `${NICHO_FORMATO}:pouco-picotada`, nichoId: NICHO_FORMATO, nome: "Pouco", texto: "x", ativo: false },
      { id: `${NICHO_FORMATO}:picotada`, nichoId: NICHO_FORMATO, nome: "Picotada", texto: "x", ativo: false },
    ];
    await db
      .insert(preferencias)
      .values({ chave: "ia.comportamento", valor: [...antes, ...picotadas] })
      .onConflictDoUpdate({ target: preferencias.chave, set: { valor: [...antes, ...picotadas] } });
    const outro = antes.find((c) => c.nichoId)!.id;
    await db.update(clinicaIa).set({ comportamentoIds: [outro, `${NICHO_FORMATO}:picotada`] }).where(eq(clinicaIa.clinicaId, cli));

    expect(await removerFormatoMensagens(db)).toBe(true);
    const depois = await lerComportamento(db);
    expect(depois.some((c) => c.id.startsWith(NICHO_FORMATO))).toBe(false);
    expect(depois.map((c) => c.id)).toEqual(antes.map((c) => c.id));
    const [ia] = await db.select({ ids: clinicaIa.comportamentoIds }).from(clinicaIa).where(eq(clinicaIa.clinicaId, cli));
    expect(ia.ids).toEqual([outro]);

    expect(await removerFormatoMensagens(db)).toBe(false);
  });

  it("sem o nicho instalado: não mexe em nada", async () => {
    expect(await removerFormatoMensagens(db)).toBe(false);
  });
});

describe("partes da resposta: só o Ritmo (o máximo e a pausa voltaram para o Ritmo)", () => {
  it("salvar o Ritmo com partes e pausa grava; sem eles, mantém o que estava", async () => {
    const { salvarRitmo } = await import("./ia");
    const { lerRitmo } = await import("./ritmo-ia");
    const ritmoDe = async () => lerRitmo((await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, cli)))[0].ritmo);
    await salvarRitmo(db, null, cli, { modo: "realista", segundos: "10", ritmo: { janelaRapida: { de: 0, ate: 40 }, maxPartes: 5, pausaEntrePartesSeg: 2.5 } });
    expect(await ritmoDe()).toMatchObject({ maxPartes: 5, pausaEntrePartesSeg: 2.5 });
    await salvarRitmo(db, null, cli, { modo: "padrao", segundos: "10", ritmo: { janelaRapida: { de: 0, ate: 40 } } });
    expect(await ritmoDe()).toMatchObject({ maxPartes: 5, pausaEntrePartesSeg: 2.5 });
  });
});
