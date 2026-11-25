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

/** "Agora" que anda sozinho a cada segundo (começa com a hora do servidor, sem piscar). */
function useAgora(inicio: string) {
  const [agora, setAgora] = useState(() => new Date(inicio));
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return agora;
}

/** Data + saudação; troca sozinha na virada (meia-noite "Bom dia", meio-dia "Boa tarde", 19h "Boa noite"). */
export function Saudacao({ nome, inicio }: { nome: string; inicio: string }) {
  const agora = useAgora(inicio);
  const s = saudacaoDaHora(horaBrasilia(agora));
  const data = agora.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" });
  return (
    <>
      <p className="text-sm font-bold text-tinta-suave first-letter:uppercase sm:text-base">{data}</p>
      <h1 className="font-titulo text-4xl leading-tight font-extrabold sm:text-6xl">
        {s}, {nome}! <span aria-hidden>{EMOJI[s]}</span>
      </h1>
    </>
  );
}

/** Relógio do canto da faixa de boas-vindas (horário de Brasília), com os segundos pequenos. */
export function Relogio({ inicio }: { inicio: string }) {
  const agora = useAgora(inicio);
  const [h, m, sg] = agora
    .toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .split(":");
  return (
    <div
      className="flex shrink-0 flex-col items-center rounded-2xl border-2 border-contorno bg-superficie/75 px-5 py-3 shadow-[3px_3px_0_var(--sombra)] backdrop-blur-sm"
      role="timer"
      aria-label={`Agora são ${h}:${m} em Brasília`}
      suppressHydrationWarning
    >
      <p className="font-titulo text-5xl leading-none font-extrabold tabular-nums sm:text-6xl" suppressHydrationWarning>
        {h}
        <span className="animate-pulse text-acao">:</span>
        {m}
        <span className="ml-1 align-top text-lg font-bold text-tinta-suave sm:text-xl">{sg}</span>
      </p>
      <p className="mt-1 text-xs font-bold tracking-wide text-tinta-suave uppercase">Brasília</p>
    </div>
  );
}
