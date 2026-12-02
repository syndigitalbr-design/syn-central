"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

/** Sem acento e minúsculo: "Estética" = "estetica". */
export const normalizarBusca = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * BUSCA INTELIGENTE (03/12/2026): filtra na hora os itens da tela marcados com `data-busca="texto"`
 * (nome, nicho, subnichos, descrição, prompt, valor…). Ignora acentos e maiúsculas, aceita várias
 * palavras em qualquer ordem ("alegre emoji") e mostra quantos ficaram. Os blocos que contêm itens
 * (marcados com `data-busca-grupo`) somem quando nenhum item deles bate.
 */
export function BuscaInteligente({
  placeholder = "Buscar…",
  area,
}: {
  placeholder?: string;
  area?: string;
}) {
  const [termo, setTermo] = useState("");
  const [achados, setAchados] = useState<number | null>(null);
  const caixa = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const raiz = (area ? document.querySelector(area) : document) ?? document;
    const palavras = normalizarBusca(termo).split(/\s+/).filter(Boolean);
    const itens = [...raiz.querySelectorAll<HTMLElement>("[data-busca]")];
    let n = 0;
    for (const el of itens) {
      const texto = normalizarBusca(el.dataset.busca ?? "");
      const bate = palavras.every((p) => texto.includes(p));
      el.hidden = !bate;
      if (bate) n++;
    }
    for (const g of raiz.querySelectorAll<HTMLElement>("[data-busca-grupo]")) {
      const proprio = normalizarBusca(g.dataset.buscaGrupo ?? "");
      const grupoBate =
        palavras.length > 0 && palavras.every((p) => proprio.includes(p));
      if (grupoBate)
        for (const el of g.querySelectorAll<HTMLElement>("[data-busca]"))
          el.hidden = false;
      const visiveis = [
        ...g.querySelectorAll<HTMLElement>("[data-busca]"),
      ].some((el) => !el.hidden);
      g.hidden = palavras.length > 0 && !visiveis && !grupoBate;
      // abre os blocos com resultado para a pessoa ver na hora
      if (palavras.length && !g.hidden)
        for (const d of g.querySelectorAll("details")) d.open = true;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- conta o que ficou visível depois de filtrar a tela
    setAchados(palavras.length ? n : null);
  }, [termo, area]);

  return (
    <div className="flex items-center gap-2 rounded-full border-2 border-contorno bg-superficie px-4 py-2 shadow-[3px_3px_0_var(--sombra)]">
      <Search aria-hidden className="size-4 shrink-0 text-tinta-suave" />
      <input
        ref={caixa}
        value={termo}
        onChange={(e) => setTermo(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 bg-transparent outline-none"
      />
      {achados !== null && (
        <span className="shrink-0 text-xs font-bold text-tinta-suave">
          {achados} encontrados
        </span>
      )}
      {termo && (
        <button
          type="button"
          onClick={() => setTermo("")}
          aria-label="Limpar a busca"
          className="rounded-full p-1 hover:bg-superficie-2"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
