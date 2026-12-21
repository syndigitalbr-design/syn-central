import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { clinicaIa, clinicaRegras } from "@/db/schema";
import { criarClinica } from "./clinicas";
import * as conversa from "./conversa-teste";
import { responderTeste } from "./teste-ia";
import { avisoForaDoHorarioNoTeste, horarioValeNoTeste, salvarHorarioNoTeste } from "./regras";

// domingo, 20/12/2026, 23h30 em Brasília (02h30 de segunda em UTC)
const NOITE = new Date(Date.UTC(2026, 11, 21, 2, 30));
// domingo, 20/12/2026, 10h em Brasília
const MANHA = new Date(Date.UTC(2026, 11, 20, 13, 0));

async function preparar() {
  const db = await criarDbTeste();
  const id = await criarClinica(db, null, { nome: "Rock's Pizzaria", nicho: "estetica" });
  await db.update(clinicaRegras).set({ horarios: { dom: [["06:00", "17:30"]] } }).where(eq(clinicaRegras.clinicaId, id));
  return { db, id };
}

describe("Horário da IA também na conversa de teste", () => {
  it("desligado (padrão): o teste responde a qualquer hora", async () => {
    const { db, id } = await preparar();
    expect(await horarioValeNoTeste(db, id)).toBe(false);
    expect(await avisoForaDoHorarioNoTeste(db, id, NOITE)).toBeNull();
  });

  it("ligado: fora do horário avisa, dentro do horário responde", async () => {
    const { db, id } = await preparar();
    await salvarHorarioNoTeste(db, null, id, true);
    expect(await horarioValeNoTeste(db, id)).toBe(true);
    const aviso = await avisoForaDoHorarioNoTeste(db, id, NOITE);
    expect(aviso).toContain("Fora do horário da IA");
    expect(aviso).toContain("06:00 às 17:30");
    expect(await avisoForaDoHorarioNoTeste(db, id, MANHA)).toBeNull();
  });

  it("ligado, mas o cliente responde fora do horário: o teste responde também", async () => {
    const { db, id } = await preparar();
    await salvarHorarioNoTeste(db, null, id, true);
    await db.update(clinicaRegras).set({ responderForaHorario: true }).where(eq(clinicaRegras.clinicaId, id));
    expect(await avisoForaDoHorarioNoTeste(db, id, NOITE)).toBeNull();
  });

  it("na conversa de teste: fora do horário a IA não é chamada e aparece o aviso", async () => {
    const { db, id } = await preparar();
    await db.update(clinicaIa).set({ esperaSegundos: 0, ritmoModo: "padrao" }).where(eq(clinicaIa.clinicaId, id));
    await salvarHorarioNoTeste(db, null, id, true);
    const chave = `horario:${id}`;
    conversa.adicionarFala(chave, { de: "cliente", texto: "oi", em: NOITE.toISOString() });
    let chamou = 0;
    await responderTeste(db, id, conversa.novaRodada(chave), { prompt: "p", versaoPrompt: "publicado", quem: "Teste", chave }, {
      agora: () => NOITE,
      esperar: async () => {},
      avisar: () => {},
      simular: async () => {
        chamou++;
        throw new Error("não devia chamar a IA");
      },
    });
    expect(chamou).toBe(0);
    const falas = conversa.lerConversaTeste(chave).falas;
    expect(falas.at(-1)).toMatchObject({ de: "ia", sistema: true });
    expect(falas.at(-1)?.texto).toContain("Fora do horário");
    // a mensagem do contato ficou respondida: não volta para a IA depois
    expect(conversa.pendentesDoTeste(chave).pendentes).toHaveLength(0);
  });
});
