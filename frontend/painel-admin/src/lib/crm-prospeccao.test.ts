import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { admins, crmContatos, crmInteracoes, crmTarefas } from "@/db/schema";
import { criarContato } from "./crm";
import { cadastrarLinhas } from "./crm-hoje";
import { contarProspeccao, desfazerProspeccao, haDias, linkInstagram, linkWhatsapp, listarProspeccao, mandadasHoje, marcarProspeccao } from "./crm-prospeccao";

const AGORA = new Date("2026-12-24T15:00:00Z");
const depois = (dias: number) => new Date(AGORA.getTime() + dias * 86_400_000);

async function montar() {
  const db = await criarDbTeste();
  const [eu, socio] = await db
    .insert(admins)
    .values([
      { nome: "Ana", email: "ana@teste.local", senhaHash: "x", totpSegredoCifrado: "x" },
      { nome: "Beto", email: "beto@teste.local", senhaHash: "x", totpSegredoCifrado: "x" },
    ])
    .returning();
  return { db, eu: eu.id, socio: socio.id };
}
const nomes = (r: { leads: { empresa: string }[] }) => r.leads.map((l) => l.empresa);

describe("prospecção numa tela só", () => {
  it("cada clique leva o lead para a aba certa, com o canal por onde foi", async () => {
    const { db, eu } = await montar();
    const a = await criarContato(db, eu, { empresa: "Alfa", whatsapp: "(15) 99999-0001", responsavelId: eu });
    const b = await criarContato(db, eu, { empresa: "Beta", instagram: "@beta", responsavelId: eu });
    const f = { dono: "meus" as const, euId: eu };
    expect(await contarProspeccao(db, f)).toEqual({ chamar: 2, esperando: 0, responderam: 0, encerrados: 0 });
    expect(nomes(await listarProspeccao(db, "chamar", { ...f, canal: "dm_instagram" }))).toEqual(["Beta"]);

    await marcarProspeccao(db, eu, a, { canal: "whatsapp", resultado: "mandei" }, AGORA);
    await marcarProspeccao(db, eu, b, { canal: "dm_instagram", resultado: "mandei" }, depois(0.01));
    expect(await contarProspeccao(db, f)).toEqual({ chamar: 0, esperando: 2, responderam: 0, encerrados: 0 });
    // quem espera há mais tempo vem primeiro
    expect(nomes(await listarProspeccao(db, "esperando", f))).toEqual(["Alfa", "Beta"]);
    const insta = await listarProspeccao(db, "esperando", { ...f, canal: "dm_instagram" });
    expect(insta.leads.map((l) => [l.empresa, l.ultimoCanal, l.tentativas])).toEqual([["Beta", "dm_instagram", 1]]);
    expect((await mandadasHoje(db, eu, depois(0.02))).map((x) => [x.canal, x.n]).sort()).toEqual([["dm_instagram", 1], ["whatsapp", 1]]);

    await marcarProspeccao(db, eu, a, { canal: "whatsapp", resultado: "respondeu" }, depois(1));
    await marcarProspeccao(db, eu, b, { canal: "dm_instagram", resultado: "nao_interessado" }, depois(1));
    expect(await contarProspeccao(db, f)).toEqual({ chamar: 0, esperando: 0, responderam: 1, encerrados: 1 });

    // reunião marcada sai da prospecção e segue no Pipeline
    await marcarProspeccao(db, eu, a, { canal: "whatsapp", resultado: "agendou", quando: "2026-12-28T10:00" }, depois(1.1));
    expect((await contarProspeccao(db, f)).responderam).toBe(0);
    expect((await db.select().from(crmContatos).where(eq(crmContatos.id, a)))[0].etapa).toBe("reuniao");
  });

  it("mandar de novo não deixa cobrança repetida, e a cobrança fica para daqui a 2 dias", async () => {
    const { db, eu } = await montar();
    const a = await criarContato(db, eu, { empresa: "Alfa", whatsapp: "(15) 99999-0001", responsavelId: eu });
    await marcarProspeccao(db, eu, a, { canal: "whatsapp", resultado: "mandei" }, AGORA);
    await marcarProspeccao(db, eu, a, { canal: "dm_instagram", resultado: "mandei" }, depois(3));
    const abertas = (await db.select().from(crmTarefas)).filter((t) => !t.concluida);
    expect(abertas.map((t) => t.inicio.toISOString())).toEqual(["2026-12-29T12:00:00.000Z"]);
    const { leads } = await listarProspeccao(db, "esperando", { dono: "meus", euId: eu });
    expect(leads.map((l) => [l.tentativas, l.ultimoCanal])).toEqual([[2, "dm_instagram"]]);
  });

  it("desfazer devolve o lead exatamente como estava", async () => {
    const { db, eu } = await montar();
    const a = await criarContato(db, eu, { empresa: "Alfa", whatsapp: "(15) 99999-0001" });
    const ler = async () => {
      const [l] = await db.select().from(crmContatos).where(eq(crmContatos.id, a));
      const { atualizadoEm: _, ...resto } = l;
      return { resto, regs: (await db.select().from(crmInteracoes)).length, tarefas: (await db.select().from(crmTarefas)).map((t) => [t.id, t.concluida]) };
    };
    for (const passo of [
      { canal: "whatsapp", resultado: "mandei" },
      { canal: "whatsapp", resultado: "nao_interessado" },
      { canal: "whatsapp", resultado: "numero_invalido" },
      { canal: "whatsapp", resultado: "agendou", quando: "2026-12-28T10:00" },
    ]) {
      const antes = await ler();
      const volta = await marcarProspeccao(db, eu, a, passo, AGORA);
      expect((await ler()).resto.responsavelId).toBe(eu); // lead sem dono passa a ser de quem clicou
      await desfazerProspeccao(db, eu, volta, AGORA);
      expect(await ler()).toEqual(antes);
    }
    // desfaz também a cobrança antiga que tinha saído do Hoje
    await marcarProspeccao(db, eu, a, { canal: "whatsapp", resultado: "mandei" }, AGORA);
    const antes = await ler();
    const volta = await marcarProspeccao(db, eu, a, { canal: "whatsapp", resultado: "respondeu" }, depois(1));
    await desfazerProspeccao(db, eu, volta, depois(1));
    expect(await ler()).toEqual(antes);
    await expect(desfazerProspeccao(db, eu, volta, depois(1))).rejects.toThrow("já foi desfeito");
  });

  it("não desfaz se passou do tempo ou se alguém mexeu depois", async () => {
    const { db, eu, socio } = await montar();
    const a = await criarContato(db, eu, { empresa: "Alfa", whatsapp: "(15) 99999-0001", responsavelId: eu });
    const v = await marcarProspeccao(db, eu, a, { canal: "whatsapp", resultado: "mandei" }, AGORA);
    await expect(desfazerProspeccao(db, eu, v, depois(1))).rejects.toThrow("Passou do tempo");
    await marcarProspeccao(db, socio, a, { canal: "whatsapp", resultado: "respondeu" }, new Date(AGORA.getTime() + 60_000));
    await expect(desfazerProspeccao(db, eu, v, new Date(AGORA.getTime() + 120_000))).rejects.toThrow("outro contato depois");
  });

  it("dono, busca sem acento e por telefone, e página de 30 em 30", async () => {
    const { db, eu, socio } = await montar();
    await criarContato(db, eu, { empresa: "Estética Água Viva", cidade: "Sorocaba", whatsapp: "(15) 99999-0001", responsavelId: eu });
    await criarContato(db, eu, { empresa: "Do sócio", responsavelId: socio });
    // leads trazidos com a IA já caem com quem trouxe
    await cadastrarLinhas(db, eu, Array.from({ length: 35 }, (_, i) => ({ empresa: `Lead ${i}` })), "google", "crm.minerar", 1, eu);
    await criarContato(db, eu, { empresa: "Sem dono nenhum" });
    const f = { dono: "meus" as const, euId: eu };
    expect((await contarProspeccao(db, f)).chamar).toBe(36);
    expect((await contarProspeccao(db, { ...f, dono: "sem_dono" })).chamar).toBe(1);
    expect((await contarProspeccao(db, { ...f, dono: "todos" })).chamar).toBe(38);
    expect(nomes(await listarProspeccao(db, "chamar", { ...f, busca: "agua sorocaba" }))).toEqual(["Estética Água Viva"]);
    expect(nomes(await listarProspeccao(db, "chamar", { ...f, busca: "99999-0001" }))).toEqual(["Estética Água Viva"]);
    const p1 = await listarProspeccao(db, "chamar", f);
    const p2 = await listarProspeccao(db, "chamar", f, 30);
    expect([p1.leads.length, p1.temMais, p2.leads.length, p2.temMais]).toEqual([30, true, 6, false]);
    expect(new Set([...p1.leads, ...p2.leads].map((l) => l.id)).size).toBe(36);
  });

  it("links e datas", () => {
    for (const v of ["@syn.group", "instagram.com/syn.group/", "https://www.instagram.com/syn.group?igsh=1", "syn.group"]) expect(linkInstagram(v)).toBe("https://www.instagram.com/syn.group/");
    expect(linkInstagram("não tem")).toBeNull();
    expect(linkInstagram("https://outro.com/perfil")).toBeNull();
    expect(linkInstagram(null)).toBeNull();
    expect(linkWhatsapp("(15) 99999-0001", "Oi")).toBe("https://wa.me/5515999990001?text=Oi");
    expect(linkWhatsapp("123")).toBeNull();
    expect(haDias("2026-12-23T23:00:00Z", AGORA.getTime())).toBe("ontem");
  });
});
