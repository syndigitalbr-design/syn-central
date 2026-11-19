import { describe, expect, it } from "vitest";
import { analisarWhatsapp } from "./texto-whatsapp";

describe("formatação do WhatsApp", () => {
  it("negrito, itálico, riscado e mono", () => {
    expect(analisarWhatsapp("Oi *Maria*, _tudo bem?_ ~R$ 200~ `R$ 180`")).toEqual([
      "Oi ",
      { tipo: "negrito", filhos: ["Maria"] },
      ", ",
      { tipo: "italico", filhos: ["tudo bem?"] },
      " ",
      { tipo: "riscado", filhos: ["R$ 200"] },
      " ",
      { tipo: "mono", filhos: ["R$ 180"] },
    ]);
  });

  it("um dentro do outro", () => {
    expect(analisarWhatsapp("*muito _importante_*")).toEqual([
      { tipo: "negrito", filhos: ["muito ", { tipo: "italico", filhos: ["importante"] }] },
    ]);
  });

  it("bloco ```mono``` com várias linhas e sem formatar o que está dentro", () => {
    expect(analisarWhatsapp("Código:\n```linha *1*\nlinha 2```")).toEqual(["Código:\n", { tipo: "mono", filhos: ["linha *1*\nlinha 2"] }]);
  });

  it("não formata o que o WhatsApp também não formata", () => {
    expect(analisarWhatsapp("2*3*4")).toEqual(["2*3*4"]); // no meio da palavra
    expect(analisarWhatsapp("* solto *")).toEqual(["* solto *"]); // com espaço colado no marcador
    expect(analisarWhatsapp("*sem fecho")).toEqual(["*sem fecho"]);
    expect(analisarWhatsapp("*quebra\nde linha*")).toEqual(["*quebra\nde linha*"]);
    expect(analisarWhatsapp("arquivo_do_cliente.pdf")).toEqual(["arquivo_do_cliente.pdf"]);
  });

  it("texto comum e quebras de linha passam como estão", () => {
    expect(analisarWhatsapp("Linha 1\nLinha 2 🤖")).toEqual(["Linha 1\nLinha 2 🤖"]);
  });
});
