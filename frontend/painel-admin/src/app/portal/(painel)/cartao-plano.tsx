import Link from "next/link";
import { ArrowRight, Check, Crown, Gem, Rocket, SlidersHorizontal, TrendingUp } from "lucide-react";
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
 * Cartão do plano no menu do painel do cliente (03/12/2026, pedido do Matheus): com plano, fica igual
 * ao cartão do site de vendas (cor e ícone do plano, borda da cor, o que inclui), para parecer o
 * mesmo plano que a pessoa comprou. Sem plano, o cartão simples de antes.
 */
export function CartaoPlano({ plano }: { plano: string | null | undefined }) {
  const nome = plano?.trim() ?? "";
  const p = nome ? planoDoSite(nome) : null;
  if (!p) {
    return (
      <div className="rounded-2xl border border-linha bg-superficie-2 p-4">
        <p className="text-xs text-tinta-suave">Plano Atual</p>
        <p className="mt-1 flex items-center justify-between gap-2 text-[15px] font-semibold text-tinta">
          {nome || "Não definido"}
          <Crown aria-hidden className="size-4 text-[#a9701f]" />
        </p>
        <Link href="/configuracoes?aba=plano" className="mt-3 flex items-center justify-center gap-2 rounded-full border border-linha-forte px-3 py-1.5 text-xs text-tinta-media transition hover:border-azul hover:text-azul">
          Ver detalhes <ArrowRight className="size-3.5" />
        </Link>
      </div>
    );
  }
  const { Icone, cor } = VISUAL[p.id as keyof typeof VISUAL] ?? VISUAL.pro;
  const elite = p.id === "elite";
  const destaques = p.recursos.filter((r): r is string => typeof r === "string").slice(-3);
  return (
    <div className="relative overflow-hidden rounded-2xl border-2 bg-superficie p-4" style={{ borderColor: elite ? "#f5b301" : cor }}>
      {/* a diagonal do N da logo, bem clarinha, como no site */}
      <svg aria-hidden viewBox="0 0 120 120" className="pointer-events-none absolute -top-8 -right-12 size-28 opacity-[0.08]">
        <path d="M28 0H62L120 92V120H96Z" fill={cor} />
      </svg>
      <div className="relative flex items-start justify-between gap-2">
        <span className="grid size-10 place-items-center rounded-xl" style={{ background: `${cor}1f`, color: cor }}>
          <Icone className="size-5" strokeWidth={1.9} />
        </span>
        {elite ? <Crown aria-hidden className="size-5 text-[#e0a100]" fill="#ffd34d" strokeWidth={1.8} /> : <span className="text-[10.5px] font-semibold text-tinta-suave">Seu plano</span>}
      </div>
      <p className="relative mt-3 text-[10.5px] font-bold tracking-[0.12em] uppercase" style={{ color: cor }}>
        {p.selo}
      </p>
      <p className="relative text-[17px] leading-tight font-bold" style={{ color: elite ? "#b07d00" : undefined }}>
        {p.nome}
      </p>
      <ul className="relative mt-3 space-y-1.5">
        {destaques.map((r) => (
          <li key={r} className="flex gap-1.5 text-[11.5px] leading-snug text-tinta-media">
            <Check aria-hidden className="mt-px size-3.5 shrink-0" style={{ color: cor }} strokeWidth={2.4} />
            {r}
          </li>
        ))}
      </ul>
      <Link
        href="/configuracoes?aba=plano"
        className="relative mt-4 flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-white transition hover:brightness-110"
        style={{ background: elite ? "#d99a00" : cor }}
      >
        Ver meu plano <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}
