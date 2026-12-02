"use client";

import { useEffect, useState } from "react";
import { linkWhatsapp, MENSAGENS, NAVEGACAO } from "@/lib/site/conteudo";
import { Botao, IconeWhats, Logo } from "./comum";

/**
 * Cabeçalho fixo e baixo (64px), acompanha a página inteira. No computador: menu na linha, com a
 * seção atual sublinhada em azul (o sublinhado cresce e brilha) e "Planos" num botão separado. No
 * celular: botão de menu que abre a lista por cima da página (fecha ao escolher, ao tocar fora,
 * com Esc e ao alargar a tela).
 */

/** Qual seção está na tela agora: a última cujo topo já passou de ~35% da altura da janela. */
function useSecaoAtual(ids: string[]) {
  const [atual, setAtual] = useState(ids[0]);
  useEffect(() => {
    const calcular = () => {
      const linha = window.innerHeight * 0.35;
      let achou = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= linha) achou = id;
      }
      // no fim da página, a última seção
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) achou = ids[ids.length - 1];
      setAtual(achou);
    };
    calcular();
    window.addEventListener("scroll", calcular, { passive: true });
    window.addEventListener("resize", calcular);
    return () => {
      window.removeEventListener("scroll", calcular);
      window.removeEventListener("resize", calcular);
    };
  }, [ids]);
  return atual;
}

const IDS = NAVEGACAO.map((n) => n.id);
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
  const atual = useSecaoAtual(IDS);
  // nos planos, o menu sobe e sai da frente (mais destaque para os cartões)
  const [nosPlanos, setNosPlanos] = useState(false);
  // com o menu escondido, levar o mouse ao topo da tela mostra ele de novo (e tirar esconde)
  const [mouseNoTopo, setMouseNoTopo] = useState(false);
  useEffect(() => {
    const mover = (e: MouseEvent) => setMouseNoTopo((antes) => (antes ? e.clientY < 96 : e.clientY < 48));
    const sair = () => setMouseNoTopo(false);
    window.addEventListener("mousemove", mover, { passive: true });
    document.documentElement.addEventListener("mouseleave", sair);
    return () => {
      window.removeEventListener("mousemove", mover);
      document.documentElement.removeEventListener("mouseleave", sair);
    };
  }, []);
  useEffect(() => {
    const conferir = () => {
      const h = window.innerHeight;
      // some no "Como funciona" (imersão) e nos planos: já quando o TÍTULO dos planos chega na metade da tela
      const como = document.getElementById("como-funciona")?.getBoundingClientRect();
      const sim = document.getElementById("demonstracao")?.getBoundingClientRect();
      const tituloPlanos = document.getElementById("titulo-planos");
      const planos = tituloPlanos?.closest("section")?.getBoundingClientRect();
      const t = tituloPlanos?.getBoundingClientRect();
      const dentro =
        (!!como && como.top < h * 0.55 && como.bottom > h * 0.35) ||
        (!!sim && sim.top < h * 0.55 && sim.bottom > h * 0.45) || (!!t && !!planos && t.top < h * 0.5 && planos.bottom > h * 0.35);
      setNosPlanos(dentro);
    };
    conferir();
    window.addEventListener("scroll", conferir, { passive: true });
    window.addEventListener("resize", conferir);
    return () => {
      window.removeEventListener("scroll", conferir);
      window.removeEventListener("resize", conferir);
    };
  }, []);

  return (
    <header
      data-escondido={nosPlanos && !aberto && !mouseNoTopo ? "" : undefined}
      className={`cabecalho-site fixed inset-x-0 top-0 z-[60] ${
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
            {NAVEGACAO.filter((item) => item.id !== "planos").map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={atual === item.id ? "true" : undefined}
                  className={`link-menu block rounded-lg px-3 py-2 text-[14.5px] font-medium transition-colors hover:text-site-marinho ${
                    atual === item.id ? "text-site-marinho" : "text-site-texto"
                  }`}
                >
                  {item.nome}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="#planos"
            aria-current={atual === "planos" ? "true" : undefined}
            className="botao-site botao-planos hidden min-h-10 items-center rounded-lg px-4 text-[14px] font-semibold lg:inline-flex"
          >
            Ver planos
          </a>
          {/* 02/12/2026: abre o formulário do teste grátis (o WhatsApp direto fica no botão flutuante e no menu do celular) */}
          <Botao
            href="#contato"
            contato="teste"
            className="min-h-10! rounded-lg! px-3.5! text-[14px] sm:px-4!"
          >
            Testar grátis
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
                  aria-current={atual === item.id ? "true" : undefined}
                  className={`flex min-h-13 items-center gap-3 rounded-xl px-3 text-[19px] font-medium transition-colors hover:bg-site-fundo ${
                    item.id === "planos" ? "botao-planos my-1" : atual === item.id ? "text-site-azul" : "text-site-marinho"
                  }`}
                >
                  {atual === item.id && item.id !== "planos" && <span aria-hidden className="h-5 w-[3px] rounded-full bg-site-azul" />}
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
