import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaWhatsapp, contratos, googleContas, preferencias, usuariosCliente } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { donoCliente } from "./integracoes/google";
import { concluirImplantacaoSePronta, pendenciasDoCliente } from "./pendencias-cliente";

let db: Db;
let cli: string;

beforeEach(async () => {
  db = await criarDbTeste();
  cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
});

const status = async () => (await db.select({ s: clinicas.status }).from(clinicas).where(eq(clinicas.id, cli)))[0].s;

describe("pendências do cliente (borda vermelha + implantação pronta)", () => {
  it("cliente novo: falta tudo e continua Em implantação", async () => {
    const p = await pendenciasDoCliente(db, cli);
    expect(p.map((x) => x.aba)).toEqual(["whatsapp", "agenda", "formulario", "contrato", "acesso", "ia"]);
    await concluirImplantacaoSePronta(db, cli);
    expect(await status()).toBe("implantacao");
  });

  it("tudo feito: sem pendências e vira Ativa sozinho", async () => {
    await db.update(clinicaWhatsapp).set({ status: "conectado" }).where(eq(clinicaWhatsapp.clinicaId, cli));
    await db.update(clinicaIa).set({ prompt: "Você atende a Bella.", ligada: true }).where(eq(clinicaIa.clinicaId, cli));
    await db.insert(googleContas).values({ dono: donoCliente(cli), email: "b@gmail.com", refreshTokenCifrado: "x" });
    await db.insert(contratos).values({ clinicaId: cli, clienteNome: "Bella", numero: "C-1", status: "assinado", modeloCifrado: "x", camposSynCifrado: "x" });
    await db.insert(usuariosCliente).values({ clinicaId: cli, nome: "Ana", email: "ana@bella.com", senhaHash: "x" });
    await db.insert(preferencias).values({ chave: `formulario:${cli}`, valor: { secoes: [], status: "respondido" } });
    expect(await pendenciasDoCliente(db, cli)).toEqual([]);
    await concluirImplantacaoSePronta(db, cli);
    expect(await status()).toBe("ativa");
  });

  it("enviado ao cliente: continua faltando, mas como \"esperando o cliente\" (não fica vermelho)", async () => {
    await db.insert(preferencias).values({ chave: `formulario:${cli}`, valor: { secoes: [], status: "enviado" } });
    await db.insert(contratos).values({ clinicaId: cli, clienteNome: "Bella", numero: "C-2", status: "aguardando_cliente", modeloCifrado: "x", camposSynCifrado: "x" });
    const p = await pendenciasDoCliente(db, cli);
    expect(p.filter((x) => x.esperandoCliente).map((x) => x.aba)).toEqual(["formulario", "contrato"]);
    expect(p.filter((x) => !x.esperandoCliente).map((x) => x.aba)).toEqual(["whatsapp", "agenda", "acesso", "ia"]);
  });

  it("IA com prompt mas desligada aparece como pendência; pausada nunca muda", async () => {
    await db.update(clinicaIa).set({ prompt: "x", ligada: false }).where(eq(clinicaIa.clinicaId, cli));
    expect((await pendenciasDoCliente(db, cli)).find((p) => p.aba === "ia")?.texto).toBe("IA desligada");
    await db.update(clinicas).set({ status: "pausada" }).where(eq(clinicas.id, cli));
    await concluirImplantacaoSePronta(db, cli);
    expect(await status()).toBe("pausada");
  });
});
