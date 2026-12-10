import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { admins, clinicaWhatsapp, contratos } from "@/db/schema";
import { criarClinica } from "../clinicas";
import { enviarFichaAgenda, responder } from "../formulario-cliente";
import { avisosDoCliente } from "./avisos-cliente";

describe("avisos do painel do cliente (sino)", () => {
  it("mostra o que falta fazer e some quando o cliente faz", async () => {
    const db = await criarDbTeste();
    const cli = await criarClinica(db, null, { nome: "Bella", nicho: "estetica" });
    const [a] = await db.insert(admins).values({ nome: "M", email: "m@syn.com", senhaHash: "x", totpSegredoCifrado: "x" }).returning();
    expect(await avisosDoCliente(db, cli)).toEqual([]);

    await enviarFichaAgenda(db, a.id, cli, "Bella");
    await db.insert(contratos).values({ clinicaId: cli, clienteNome: "Bella", numero: "C-7", status: "aguardando_cliente", modeloCifrado: "x", camposSynCifrado: "x" });
    await db.update(clinicaWhatsapp).set({ status: "desconectado" }).where(eq(clinicaWhatsapp.clinicaId, cli));
    const avisos = await avisosDoCliente(db, cli);
    expect(avisos.map((x) => x.href)).toEqual(["/formulario?qual=agenda", "/contrato", "/whatsapp"]);

    // respondeu a ficha: o aviso dela some
    await responder(db, cli, {}, { finalizar: true, quem: "Ana", qual: "agenda" });
    expect((await avisosDoCliente(db, cli)).map((x) => x.href)).toEqual(["/contrato", "/whatsapp"]);
  });
});
