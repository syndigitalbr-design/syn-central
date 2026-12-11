"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import type { AvisoCliente } from "@/lib/cliente/avisos-cliente";

const CHAVE = "syn-avisos-vistos";
const lerVistos = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? "[]");
  } catch {
    return [];
  }
};

/**
 * SINO DE AVISOS do painel do cliente (10/12/2026): bolinha vermelha com o número enquanto houver
 * algo para fazer (some só quando ele faz); quando chega um aviso novo, abre um popup uma vez.
 */
export function SinoAvisos({ avisos }: { avisos: AvisoCliente[] }) {
  const [aberto, setAberto] = useState(false);
  const [popup, setPopup] = useState<AvisoCliente | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);

  // aviso novo (ainda não visto neste aparelho): popup uma vez
  useEffect(() => {
    // o sino aparece 2 vezes (menu do celular e menu do computador; um fica escondido):
    // só o sino à vista abre o popup, senão saem 2 popups um em cima do outro
    if (!caixa.current?.offsetParent) return;
    const vistos = lerVistos();
    const novo = avisos.find((a) => !vistos.includes(a.id));
    if (!novo) return;
    const t = setTimeout(() => setPopup(novo), 600);
    return () => clearTimeout(t);
  }, [avisos]);

  const marcarVisto = (a: AvisoCliente) => {
    const vistos = lerVistos().filter((id) => avisos.some((x) => x.id === id));
    localStorage.setItem(CHAVE, JSON.stringify([...vistos, a.id]));
    setPopup(null);
  };

  // fecha a lista ao clicar fora
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (caixa.current?.contains(alvo) || lista.current?.contains(alvo)) return;
      setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  return (
    <div ref={caixa}>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-label={avisos.length ? `Avisos: ${avisos.length} para fazer` : "Avisos: nada para fazer"}
        className="relative rounded-xl p-2 text-tinta hover:bg-realce"
      >
        <Bell className="size-6" />
        {avisos.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full border-2 border-superficie bg-[#b4403a] px-1 text-[11px] font-bold text-white">
            {avisos.length}
          </span>
        )}
      </button>

      {/* 11/12/2026: a lista e o popup vão direto no <body> (portal); dentro do menu lateral
          ficavam ATRÁS do conteúdo da página */}
      {aberto &&
        createPortal(
        <div ref={lista} className="fixed top-16 right-3 left-3 z-50 rounded-2xl border border-linha bg-superficie p-3 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.5)] sm:left-auto sm:w-96 lg:top-20 lg:right-auto lg:left-[236px]">
          <p className="mb-2 px-1 font-bold">Avisos</p>
          {avisos.length === 0 ? (
            <p className="px-1 py-3 text-sm text-tinta-media">✓ Tudo em dia. Quando chegar algo para você fazer, aparece aqui.</p>
          ) : (
            <ul className="space-y-2">
              {avisos.map((a) => (
                <li key={a.id}>
                  <Link
                    href={a.href}
                    onClick={() => {
                      marcarVisto(a);
                      setAberto(false);
                    }}
                    className="flex gap-3 rounded-xl border border-[#b4403a]/40 bg-[#b4403a]/5 p-3 hover:bg-[#b4403a]/10"
                  >
                    <span className="text-xl" aria-hidden>
                      {a.emoji}
                    </span>
                    <span className="min-w-0">
                      <b className="block text-sm">{a.titulo}</b>
                      <span className="block text-xs text-tinta-media">{a.texto}</span>
                      <span className="mt-1 block text-xs font-bold text-[#b4403a]">{a.botao} →</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>,
          document.body,
        )}

      {popup &&
        createPortal(
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={popup.titulo}>
          <div className="syn-surgir w-full max-w-sm rounded-3xl border border-linha bg-superficie p-6 text-center shadow-2xl">
            <button type="button" onClick={() => marcarVisto(popup)} aria-label="Fechar" className="float-right -mt-2 -mr-2 rounded-xl p-1.5 hover:bg-realce">
              <X className="size-5" />
            </button>
            <p className="text-4xl" aria-hidden>
              {popup.emoji}
            </p>
            <p className="mt-2 text-xs font-bold tracking-wide text-[#b4403a] uppercase">Chegou algo para você</p>
            <p className="mt-1 text-lg font-bold">{popup.titulo}</p>
            <p className="mt-1 text-sm text-tinta-media">{popup.texto}</p>
            <div className="mt-5 flex flex-col gap-2">
              <Link href={popup.href} onClick={() => marcarVisto(popup)} className="rounded-full bg-marca px-5 py-2.5 font-semibold text-white">
                {popup.botao}
              </Link>
              <button type="button" onClick={() => marcarVisto(popup)} className="rounded-full px-5 py-2 text-sm text-tinta-media hover:bg-realce">
                Depois (fica no sino 🔔)
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
