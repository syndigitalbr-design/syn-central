import Link from "next/link";
import { Inbox, PhoneCall, Sparkles } from "lucide-react";

const PASSOS = [
  ["trazer", "1. Trazer leads", "/operacao/prospeccao", Sparkles, "com a IA"],
  ["triagem", "2. Triagem", "/operacao/prospeccao/triagem", Inbox, "puxar os seus"],
  ["prospectar", "3. Prospectar", "/operacao/prospectar", PhoneCall, "falar e marcar"],
] as const;
export type PassoProspeccao = (typeof PASSOS)[number][0];

/**
 * Os 3 passos da Prospecção, sempre no topo (09/12/2026, pedido do Matheus: "prospecção e prospectar
 * confunde, triagem abre a aba de outro"). Tudo fica dentro da aba Prospecção; troca de passo aqui.
 */
export function PassosProspeccao({ atual, naTriagem }: { atual: PassoProspeccao; naTriagem?: number }) {
  return (
    <nav aria-label="Passos da prospecção" className="mb-4 grid gap-2 sm:grid-cols-3">
      {PASSOS.map(([k, nome, href, Icone, dica]) => (
        <Link
          key={k}
          href={href}
          aria-current={atual === k ? "page" : undefined}
          className={`rounded-2xl border-2 px-4 py-2.5 ${atual === k ? "border-contorno bg-acao text-acao-texto shadow-[3px_3px_0_var(--sombra)]" : "border-linha bg-superficie hover:border-contorno"}`}
        >
          <span className="flex items-center gap-2 font-titulo text-lg font-extrabold">
            <Icone aria-hidden className="size-5" /> {nome}
          </span>
          <span className="text-xs opacity-80">
            {k === "triagem" && naTriagem !== undefined ? `${naTriagem} ${naTriagem === 1 ? "lead esperando" : "leads esperando"}` : dica}
          </span>
        </Link>
      ))}
    </nav>
  );
}

