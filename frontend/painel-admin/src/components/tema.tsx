"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Tema = "escuro" | "claro";

function aplicar(t: Tema) {
  if (t === "claro") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem("syn-tema", t);
  } catch {
    // navegador sem armazenamento: o tema vale só nesta visita
  }
}

/** Alterna entre escuro (padrão) e claro. */
export function BotaoTema({ claro = false, sempreComTexto = false }: { claro?: boolean; sempreComTexto?: boolean }) {
  const [tema, setTema] = useState<Tema>("escuro");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o tema aplicado só depois de montar
    setTema(document.documentElement.dataset.theme === "light" ? "claro" : "escuro");
  }, []);

  const Icone = tema === "escuro" ? Moon : Sun;
  return (
    <button
      type="button"
      onClick={() => {
        const proximo: Tema = tema === "escuro" ? "claro" : "escuro";
        setTema(proximo);
        aplicar(proximo);
      }}
      title="Trocar tema"
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold transition-colors ${
        claro ? "text-lateral-suave hover:bg-lateral-realce hover:text-lateral-tinta" : "text-tinta-suave hover:bg-superficie-2 hover:text-tinta"
      }`}
    >
      <Icone aria-hidden className="size-4" />
      <span className={sempreComTexto ? "" : "max-md:sr-only"}>{tema === "escuro" ? "Tema escuro" : "Tema claro"}</span>
    </button>
  );
}
