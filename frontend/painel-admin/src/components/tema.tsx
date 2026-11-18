"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Tema = "sistema" | "claro" | "escuro";
const ORDEM: Tema[] = ["sistema", "claro", "escuro"];
const ROTULO: Record<Tema, string> = { sistema: "Tema automático", claro: "Tema claro", escuro: "Tema escuro" };
const ICONE = { sistema: Monitor, claro: Sun, escuro: Moon };

function aplicar(t: Tema) {
  const html = document.documentElement;
  if (t === "claro") html.dataset.theme = "light";
  else if (t === "escuro") html.dataset.theme = "dark";
  else delete html.dataset.theme;
  try {
    localStorage.setItem("syn-tema", t);
  } catch {
    // navegador sem armazenamento: o tema vale só nesta visita
  }
}

/** Botão que alterna automático → claro → escuro. */
export function BotaoTema({ claro = false }: { claro?: boolean }) {
  const [tema, setTema] = useState<Tema>("sistema");

  useEffect(() => {
    try {
      const salvo = localStorage.getItem("syn-tema") as Tema | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê a preferência salva só depois de montar
      if (salvo && ORDEM.includes(salvo)) setTema(salvo);
    } catch {
      // sem armazenamento: fica no automático
    }
  }, []);

  const Icone = ICONE[tema];
  return (
    <button
      type="button"
      onClick={() => {
        const proximo = ORDEM[(ORDEM.indexOf(tema) + 1) % ORDEM.length];
        setTema(proximo);
        aplicar(proximo);
      }}
      title={`${ROTULO[tema]} (clique para trocar)`}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold transition-colors ${
        claro ? "text-white/85 hover:bg-white/15 hover:text-white" : "text-tinta-suave hover:bg-superficie-2 hover:text-tinta"
      }`}
    >
      <Icone aria-hidden className="size-4" />
      <span className="max-md:sr-only">{ROTULO[tema]}</span>
    </button>
  );
}
