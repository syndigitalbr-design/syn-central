"use client";

import { useEffect, useState } from "react";
import { linkWhatsapp, MENSAGENS, NAVEGACAO } from "@/lib/site/conteudo";
import { Botao, IconeWhats, Logo } from "./comum";

/**
 * Cabeçalho fixo e baixo (64px). No computador: menu na linha. No celular: botão de menu que abre
 * a lista por cima da página (fecha ao escolher, ao tocar fora, com Esc e ao alargar a tela).
 */
export function Cabecalho() {
  const [aberto, setAberto] = useState(false);
  const [rolou, setRolou] = useState(false);

  useEffect(() => {
    const aoRolar = () => setRolou(window.scrollY > 8);
    aoRolar();
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) =>
      e.key === "Escape" && setAberto(false);
    const largura = window.matchMedia("(min-width: 1024px)");
    const aoAlargar = () => largura.matches && setAberto(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", aoTeclar);
    largura.addEventListener("change", aoAlargar);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", aoTeclar);
      largura.removeEventListener("change", aoAlargar);
    };
  }, [aberto]);

  const whats = linkWhatsapp(MENSAGENS.geral);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,border-color] duration-300 ${
        rolou || aberto
          ? "border-b border-site-linha bg-white/90 backdrop-blur-md"
          : "border-b border-transparent bg-white/0"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <a
          href="#inicio"
          aria-label="SYN Group, voltar ao início"
          className="shrink-0"
          onClick={() => setAberto(false)}
        >
          <Logo className="h-[22px] w-auto sm:h-6" />
        </a>

        <nav aria-label="Seções do site" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAVEGACAO.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className="rounded-lg px-3 py-2 text-[14.5px] font-medium text-site-texto transition-colors hover:text-site-marinho"
                >
                  {item.nome}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Botao
            href={whats}
            externo
            className="min-h-10! rounded-lg! px-3.5! text-[14px] sm:px-4!"
          >
            Fale com a SYN
          </Botao>
          <button
            type="button"
            onClick={() => setAberto((v) => !v)}
            aria-expanded={aberto}
            aria-controls="menu-celular"
            aria-label={aberto ? "Fechar menu" : "Abrir menu"}
            className="relative grid size-11 place-items-center rounded-xl text-site-marinho transition-colors hover:bg-site-fundo lg:hidden"
          >
            <span
              aria-hidden
              className={`absolute h-[2px] w-5 rounded-full bg-current transition-transform duration-300 ${aberto ? "rotate-45" : "-translate-y-[4px]"}`}
            />
            <span
              aria-hidden
              className={`absolute h-[2px] w-5 rounded-full bg-current transition-transform duration-300 ${aberto ? "-rotate-45" : "translate-y-[4px]"}`}
            />
          </button>
        </div>
      </div>

      {/* menu do celular */}
      <div
        id="menu-celular"
        hidden={!aberto}
        className="h-[calc(100dvh-4rem)] overflow-y-auto border-t border-site-linha bg-white px-5 pt-4 pb-8 sm:px-8 lg:hidden"
      >
        <nav aria-label="Seções do site (menu)">
          <ul className="space-y-1">
            {NAVEGACAO.map((item, i) => (
              <li
                key={item.id}
                className="bolha-entra"
                style={{ animationDelay: `${i * 35}ms` }}
              >
                <a
                  href={`#${item.id}`}
                  onClick={() => setAberto(false)}
                  className="flex min-h-13 items-center rounded-xl px-3 text-[19px] font-medium text-site-marinho transition-colors hover:bg-site-fundo"
                >
                  {item.nome}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Botao
          href={whats}
          externo
          variante="whats"
          className="bolha-entra mt-6 w-full [animation-delay:220ms]"
        >
          <IconeWhats /> Fale com a SYN
        </Botao>
      </div>
    </header>
  );
}
