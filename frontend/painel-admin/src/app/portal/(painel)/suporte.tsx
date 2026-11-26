import type { ReactNode } from "react";
import { db } from "@/db";
import { linkWhatsapp, suporteSyn } from "@/lib/cliente/recursos";

/**
 * "Falar com a SYN" (26/11/2026): abre o WhatsApp de suporte da SYN (número escolhido no admin,
 * Configurações → Painel do cliente) com a mensagem já escrita. Sem número cadastrado, mostra só o texto.
 */
export async function FalarComSyn({
  mensagem,
  children = "Falar com a SYN",
  className = "inline-flex items-center gap-2 rounded-full border border-[#3b82f6]/70 bg-superficie/60 px-4 py-2 text-[13px] font-semibold text-tinta transition hover:border-[#60a5fa] hover:bg-superficie-2",
}: {
  mensagem: string;
  children?: ReactNode;
  className?: string;
}) {
  const link = linkWhatsapp(await suporteSyn(await db()), mensagem);
  if (!link) return <span className="text-xs text-tinta-suave">Fale com a SYN pelo WhatsApp de sempre.</span>;
  return (
    <a href={link} target="_blank" rel="noreferrer" className={className}>
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3.5 20.5l1.4-4.2A8.5 8.5 0 1 1 8 19.4z" />
      </svg>
      {children}
    </a>
  );
}
