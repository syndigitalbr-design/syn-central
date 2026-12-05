"use client";

import { useEffect, useState } from "react";
import { horaBrasilia, saudacaoDaHora } from "@/lib/hora";
import { useEmojiDoCeu } from "./faixa";

const FUSO = "America/Sao_Paulo";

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
  const doCeu = useEmojiDoCeu();
  const data = agora.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" });
  return (
    <>
      <p className="text-sm font-bold text-tinta-suave first-letter:uppercase sm:text-base">{data}</p>
      {/* nome + emoji nunca se separam; nome comprido diminui a letra em vez de quebrar */}
      <h1 className="font-titulo text-[clamp(1.6rem,7cqw,3.75rem)] leading-tight font-extrabold break-words">
        {s},{" "}
        <span className="whitespace-nowrap">
          {nome}! <span aria-hidden>{doCeu ?? EMOJI[s]}</span>
        </span>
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
      className="vidro-escuro flex shrink-0 flex-col items-center rounded-2xl border-2 px-3 py-2 shadow-[3px_3px_0_var(--sombra)] backdrop-blur-sm sm:px-5 sm:py-3"
      role="timer"
      aria-label={`Agora são ${h}:${m} em Brasília`}
      suppressHydrationWarning
    >
      <p className="font-titulo text-3xl leading-none font-extrabold tabular-nums sm:text-5xl lg:text-6xl" suppressHydrationWarning>
        {h}
        <span className="animate-pulse text-acao">:</span>
        {m}
        <span className="ml-1 align-top text-lg font-bold text-tinta-suave sm:text-xl">{sg}</span>
      </p>
      <p className="mt-1 text-xs font-bold tracking-wide text-tinta-suave uppercase">Brasília</p>
    </div>
  );
}
