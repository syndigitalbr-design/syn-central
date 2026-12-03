import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import { crmContatos } from "@/db/schema";
import { cadastrarLinhas } from "./crm-hoje";
import {
  funilDeProspeccao,
  registrarRapido,
  situacaoDoLead,
} from "./crm-funil";
import { lerTabelaColada } from "./prospeccao-ia";

const AGORA = new Date("2026-12-03T15:00:00Z");
const atras = (dias: number) => new Date(AGORA.getTime() - dias * 86_400_000);

describe("funil de prospecção", () => {
  it("situação de cada lead pela etapa e pelos contatos", () => {
    const l = (etapa: string, motivoPerda: string | null = null) =>
      ({ etapa, motivoPerda }) as never;
    expect(situacaoDoLead(l("lead_frio"), [], AGORA)).toBe("novo");
    expect(
      situacaoDoLead(
        l("primeiro_contato"),
        [{ resultado: "sem_resposta", data: atras(1) }],
        AGORA,
      ),
    ).toBe("enviado");
    expect(
      situacaoDoLead(
        l("primeiro_contato"),
        [{ resultado: "sem_resposta", data: atras(3) }],
        AGORA,
      ),
    ).toBe("nao_respondeu");
    expect(
      situacaoDoLead(
        l("primeiro_contato"),
        [{ resultado: "nao_atendeu", data: atras(5) }],
        AGORA,
      ),
    ).toBe("nao_respondeu");
    expect(
      situacaoDoLead(
        l("respondeu"),
        [{ resultado: "respondeu", data: atras(1) }],
        AGORA,
      ),
    ).toBe("respondeu");
    expect(
      situacaoDoLead(
        l("respondeu"),
        [{ resultado: "interessado", data: atras(1) }],
        AGORA,
      ),
    ).toBe("interessado");
    expect(situacaoDoLead(l("reuniao"), [], AGORA)).toBe("reuniao");
    expect(situacaoDoLead(l("proposta"), [], AGORA)).toBe("negociando");
    expect(situacaoDoLead(l("fechado"), [], AGORA)).toBe("fechado");
    expect(situacaoDoLead(l("perdido", "Sem interesse"), [], AGORA)).toBe(
      "sem_interesse",
    );
    expect(situacaoDoLead(l("perdido", "Número errado"), [], AGORA)).toBe(
      "numero_errado",
    );
    expect(situacaoDoLead(l("perdido", "Preço"), [], AGORA)).toBe("perdido");
  });

  it("do colar da IA até os números por nicho e por canal", async () => {
    const db = await criarDbTeste();
    const linhas = lerTabelaColada(
      [
        "Barbearia\tCidade/bairro\tWhatsApp\tPor quê",
        "WM Vintage Club\tSorocaba, Vila Jardini\t15 99821-2326\t837 avaliações",
        "Camerino\tSorocaba, Jd. Astro\t15 98132-0792\tPreço alto",
        "Brothers\tSorocaba, Campolim\t15 99840-3612\tbairro nobre",
      ].join("\n"),
    );
    const r = await cadastrarLinhas(
      db,
      null,
      linhas.map((l) => ({
        empresa: l.empresa,
        nicho: l.nicho,
        cidade: l.cidade,
        bairro: l.bairro,
        whatsapp: l.whatsapp,
        porque: l.porque,
        origem: "Barbearia Sorocaba",
      })),
      "google",
    );
    expect(r.criados).toBe(3);
    await cadastrarLinhas(
      db,
      null,
      [{ empresa: "Sorriso", nicho: "Odonto", cidade: "Campinas" }],
      "google",
    );
    const leads = await db.select().from(crmContatos);
    const id = (n: string) => leads.find((l) => l.empresa === n)!.id;
    expect(leads.find((l) => l.empresa === "WM Vintage Club")).toMatchObject({
      bairro: "Vila Jardini",
      porque: "837 avaliações",
      cidade: "Sorocaba",
    });

    // WM: WhatsApp sem resposta há 3 dias; Camerino: ligação, atendeu e interessado; Brothers: número errado
    await registrarRapido(
      db,
      null,
      id("WM Vintage Club"),
      { canal: "whatsapp", resultado: "sem_resposta" },
      atras(3),
    );
    await registrarRapido(
      db,
      null,
      id("Camerino"),
      { canal: "ligacao", resultado: "nao_atendeu" },
      atras(2),
    );
    await registrarRapido(
      db,
      null,
      id("Camerino"),
      { canal: "ligacao", resultado: "interessado" },
      atras(1),
    );
    await registrarRapido(
      db,
      null,
      id("Brothers"),
      { canal: "whatsapp", resultado: "numero_invalido" },
      atras(1),
    );
    expect(
      (
        await db
          .select()
          .from(crmContatos)
          .where(eq(crmContatos.id, id("Brothers")))
      )[0],
    ).toMatchObject({ etapa: "perdido", motivoPerda: "Número errado" });

    const f = await funilDeProspeccao(db, {}, AGORA);
    const sit = Object.fromEntries(f.lista.map((l) => [l.empresa, l.situacao]));
    expect(sit).toEqual({
      "WM Vintage Club": "nao_respondeu",
      Camerino: "interessado",
      Brothers: "numero_errado",
      Sorriso: "novo",
    });
    expect(f.contagem).toMatchObject({
      novo: 1,
      nao_respondeu: 1,
      interessado: 1,
      numero_errado: 1,
    });
    expect(f.lista[0].empresa).toBe("Camerino"); // quem precisa de ação primeiro

    const barb = f.porNicho.find((n) => n.chave === "Barbearia")!;
    expect(barb).toMatchObject({
      leads: 3,
      contatados: 3,
      interessados: 1,
      tentativas: 4,
    });
    const lig = f.porCanal.find((c) => c.chave === "ligacao")!;
    expect(lig).toMatchObject({
      leads: 1,
      tentativas: 2,
      responderam: 1,
      interessados: 1,
    });
    expect(f.porCanal.find((c) => c.chave === "whatsapp")).toMatchObject({
      leads: 2,
      responderam: 0,
    });

    // filtros: nicho e situação
    const so = await funilDeProspeccao(
      db,
      { nicho: "barbearia", situacao: "interessado" },
      AGORA,
    );
    expect(so.lista.map((l) => l.empresa)).toEqual(["Camerino"]);
    expect(so.total).toBe(3);
    // por canal: só quem foi contatado por ligação
    expect(
      (await funilDeProspeccao(db, { canal: "ligacao" }, AGORA)).lista.map(
        (l) => l.empresa,
      ),
    ).toEqual(["Camerino"]);
  });

  it("canal desconhecido não grava", async () => {
    const db = await criarDbTeste();
    await expect(
      registrarRapido(db, null, "00000000-0000-0000-0000-000000000000", {
        canal: "pombo",
        resultado: "sem_resposta",
      }),
    ).rejects.toThrow(/canal/);
  });
});
