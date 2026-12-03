import { describe, expect, it } from "vitest";
import {
  campoDoCabecalho,
  lerTabelaColada,
  lerWhatsapp,
  promptDeProspeccao,
} from "./prospeccao-ia";

describe("prospecção com IA: ler o que foi colado", () => {
  it("o formato do Matheus: cabeçalho 'Barbearia' vira nicho, 'Cidade/bairro' é separado", () => {
    const t = [
      "Barbearia\tCidade/bairro\tWhatsApp\tPor quê",
      "WM Vintage Club\tSorocaba, Vila Jardini\t15 99821-2326\t837 avaliações, preço alto, atende homem e mulher",
      "Camerino Alta Barbearia\tSorocaba, Jd. Astro\t15 98132-0792\tPreço alto, 167 avaliações, atende há anos",
    ].join("\n");
    const r = lerTabelaColada(t);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({
      empresa: "WM Vintage Club",
      nicho: "Barbearia",
      cidade: "Sorocaba",
      bairro: "Vila Jardini",
      whatsapp: "15998212326",
      porque: "837 avaliações, preço alto, atende homem e mulher",
      avisos: [],
    });
  });

  it("o formato do nosso prompt, em tabela com | (markdown)", () => {
    const t = [
      "| Nome | Nicho | Cidade | Bairro | WhatsApp | Instagram | Por quê |",
      "|---|---|---|---|---|---|---|",
      "| **Sorriso Lindo** | Odonto | Campinas | Cambuí | +55 (19) 99123-4567 | instagram.com/sorrisolindo/ | 400 avaliações |",
      "| Clínica Fixa | Odonto | Campinas | Centro | (19) 3232-1010 | - | preço alto |",
      "| Sorriso Lindo | Odonto | Campinas | Cambuí | 19 99123-4567 | | repetida |",
    ].join("\n");
    const r = lerTabelaColada(t);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({
      empresa: "Sorriso Lindo",
      whatsapp: "19991234567",
      instagram: "@sorrisolindo",
      bairro: "Cambuí",
    });
    expect(r[1].avisos).toEqual(["parece telefone fixo"]);
  });

  it("sem cabeçalho: usa a ordem do prompt; nicho e cidade de cima completam o que faltar", () => {
    const r = lerTabelaColada(
      "Estética Bela\t\t\tCentro\t11 98888-7777\t@bela\tagenda cheia",
      { nicho: "Estética", cidade: "São Paulo" },
    );
    expect(r[0]).toMatchObject({
      empresa: "Estética Bela",
      nicho: "Estética",
      cidade: "São Paulo",
      bairro: "Centro",
      instagram: "@bela",
    });
  });

  it("nomes de colunas", () => {
    expect(campoDoCabecalho("Por quê")).toBe("porque");
    expect(campoDoCabecalho("WhatsApp")).toBe("whatsapp");
    expect(campoDoCabecalho("Cidade/bairro")).toBe("cidadebairro");
    expect(campoDoCabecalho("Barbearia")).toBeNull();
  });

  it("números: tira o 55, avisa quando não tem ou é estranho", () => {
    expect(lerWhatsapp("+55 15 99821-2326")).toEqual({
      digitos: "15998212326",
      aviso: null,
    });
    expect(lerWhatsapp("").aviso).toBe("sem WhatsApp");
    expect(lerWhatsapp("9988").aviso).toMatch(/estranho/);
  });

  it("o prompt leva nicho, cidade, quantos, as colunas e quem já temos", () => {
    const p = promptDeProspeccao({
      nicho: "Barbearia",
      cidade: "Sorocaba",
      quantos: 40,
      jaTenho: ["WM Vintage Club"],
    });
    expect(p).toContain('40 empresas REAIS do nicho "Barbearia" em Sorocaba');
    expect(p).toContain(
      "Nome | Nicho | Cidade | Bairro | WhatsApp | Instagram | Por quê",
    );
    expect(p).toContain("NÃO coloque de novo: WM Vintage Club");
  });
});
