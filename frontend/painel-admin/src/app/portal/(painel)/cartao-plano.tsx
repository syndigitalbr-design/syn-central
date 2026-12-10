import Link from "next/link";
import { ArrowRight, Crown, Gem, Rocket, SlidersHorizontal, TrendingUp } from "lucide-react";
import { PLANOS } from "@/lib/site/conteudo";

/** O mesmo visual de cada plano no site de vendas (ícone e cor). */
const VISUAL = {
  start: { Icone: Rocket, cor: "#0f9f9a" },
  pro: { Icone: TrendingUp, cor: "#1a5df0" },
  elite: { Icone: Gem, cor: "#d99a00" },
  personalizado: { Icone: SlidersHorizontal, cor: "#6d4aff" },
} as const;

/** Acha o plano do site pelo nome guardado no cliente ("SYN ELITE", "elite", "Professional"…). */
function planoDoSite(nome: string) {
  const t = nome.toLowerCase();
  const id = /personaliz/.test(t) ? "personalizado" : /elite/.test(t) ? "elite" : /\bpro\b|professional/.test(t) ? "pro" : /start/.test(t) ? "start" : null;
  return id ? (PLANOS.find((p) => p.id === id) ?? null) : null;
}

/**
 * Cartão do plano no menu do painel do cliente (03/12/2026, pedido do Matheus): com plano, usa a cor e o
 * ícone do plano do site de vendas, para parecer o mesmo plano que a pessoa comprou.
 * 02/12/2026 (pedido do Breno, "tamanho desajustado"): ficou compacto. O menu tem só 210px de largura e
 * a lista do que o plano inclui quebrava em várias linhas e deixava o cartão alto demais; o que o
 * plano inclui está em "Ver meu plano". Com e sem plano, o cartão tem o mesmo formato.
 */
export function CartaoPlano({ plano, teste }: { plano: string | null | undefined; teste?: string }) {
  const nome = plano?.trim() ?? "";
  const p = nome ? planoDoSite(nome) : null;
  const { Icone, cor } = p ? (VISUAL[p.id as keyof typeof VISUAL] ?? VISUAL.pro) : { Icone: Crown, cor: "#a9701f" };
  const elite = p?.id === "elite";
  return (
    <div className="rounded-2xl border-2 bg-superficie p-3" style={{ borderColor: p ? (elite ? "#f5b301" : cor) : "var(--linha)" }}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `${cor}1f`, color: cor }}>
          <Icone className="size-[18px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-tinta-suave uppercase">Seu plano</p>
          <p className="truncate text-[15px] leading-tight font-bold" style={{ color: elite ? "#b07d00" : undefined }} title={p?.nome ?? (nome || undefined)}>
            {p?.nome ?? (nome || "Não definido")}
          </p>
        </div>
        {elite && <Crown aria-hidden className="size-[18px] shrink-0 text-[#e0a100]" fill="#ffd34d" strokeWidth={1.8} />}
      </div>
      {teste && <p className="mt-2 rounded-lg bg-[#a9701f]/15 px-2 py-1 text-center text-[11.5px] font-semibold text-[#8a5a12]">{teste}</p>}
      <Link
        href="/configuracoes?aba=plano"
        className={`mt-3 flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${p ? "text-white hover:brightness-110" : "border border-linha-forte text-tinta-media hover:border-azul hover:text-azul"}`}
        style={p ? { background: elite ? "#d99a00" : cor } : undefined}
      >
        Ver meu plano <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}
