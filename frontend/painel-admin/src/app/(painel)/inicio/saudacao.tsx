"use client";

import { useEffect, useState } from "react";

const FUSO = "America/Sao_Paulo";

/** Hora (0–23) em Brasília. */
export const horaBrasilia = (d: Date) => Number(d.toLocaleString("pt-BR", { timeZone: FUSO, hour: "2-digit", hour12: false })) % 24;

/** 0h–11h59 bom dia · 12h–18h59 boa tarde · 19h–23h59 boa noite (horário de Brasília). */
export function saudacaoDaHora(hora: number) {
  return hora < 12 ? "Bom dia" : hora < 19 ? "Boa tarde" : "Boa noite";
}
const EMOJI: Record<string, string> = { "Bom dia": "☀️", "Boa tarde": "🌤️", "Boa noite": "🌙" };

/**
 * Saudação + relógio ao vivo (horário de Brasília). A saudação troca sozinha na virada
 * (meia-noite vira "Bom dia", meio-dia "Boa tarde", 19h "Boa noite"), sem precisar recarregar.
 */
export function Saudacao({ nome, inicio }: { nome: string; inicio: string }) {
  const [agora, setAgora] = useState(() => new Date(inicio));
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = saudacaoDaHora(horaBrasilia(agora));
  const data = agora.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" });
  const relogio = agora.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return (
    <>
      <p className="flex flex-wrap items-baseline gap-x-3 text-sm font-bold text-tinta-suave sm:text-base">
        <span className="first-letter:uppercase">{data}</span>
        <span className="rounded-full border-2 border-contorno bg-superficie px-2.5 py-0.5 font-titulo text-base text-tinta tabular-nums sm:text-lg" suppressHydrationWarning>
          🕒 {relogio}
        </span>
      </p>
      <h1 className="font-titulo text-4xl leading-tight font-extrabold sm:text-6xl">
        {s}, {nome}! <span aria-hidden>{EMOJI[s]}</span>
      </h1>
    </>
  );
}
