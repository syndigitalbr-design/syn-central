import type { ReactNode } from "react";
import { UserRound } from "lucide-react";

/**
 * PEÇAS DO LAYOUT "SYN" DO PAINEL DO CLIENTE (desenho do Matheus, 25/11/2026): logo, gráficos em
 * SVG (sem biblioteca), ícones dos canais e o cabeçalho das telas.
 */

/**
 * Logo oficial "SYN" desenhada em vetor (fiel ao arquivo da marca, 26/11/2026): letras geométricas,
 * S com cantos arredondados e pontas cortadas em diagonal, Y com a base em bisel, N azul #1A5DF0.
 * "SY" usa a cor do texto do tema (azul-marinho #171C33 no tema claro, branco no escuro e nas áreas
 * .syn-escuro). `tamanho` continua sendo um "text-[Npx]": a altura das letras acompanha a fonte.
 */
export function LogoSyn({ tamanho = "text-[34px]" }: { tamanho?: string }) {
  return (
    <span className={`inline-flex leading-none select-none ${tamanho}`}>
      <svg viewBox="0 0 301 100" className="h-[0.72em] w-auto" role="img" aria-label="SYN">
        <path
          className="logo-syn-sy"
          fill="var(--tinta)"
          d="M91 0H24A24 24 0 0 0 0 24V33A24 24 0 0 0 24 57H77A10 10 0 0 1 87 67V75A10 10 0 0 1 77 85H11L1 100H78A24 24 0 0 0 102 76V66A24 24 0 0 0 78 42H25A10 10 0 0 1 15 32V25A10 10 0 0 1 25 15H81ZM102 0H121L155.5 37L190 0H209L163.5 48.8V86L147.5 100V48.8Z"
        />
        <path fill="#1a5df0" d="M216 0H225L286 70V0H301V100H294L231 28V100H216Z" />
      </svg>
    </span>
  );
}

/** Cabeçalho de cada tela: título, subtítulo e o que vai à direita. */
export function CabecalhoTela({ titulo, subtitulo, direita }: { titulo: string; subtitulo?: string; direita?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta sm:text-2xl">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-tinta-suave">{subtitulo}</p>}
      </div>
      {direita}
    </div>
  );
}

/** Linha pequena com área em degradê azul (cantinho dos cartões do Início). */
export function Sparkline({ valores, className = "" }: { valores: number[]; className?: string }) {
  const L = 120;
  const A = 44;
  const max = Math.max(1, ...valores);
  const pts = valores.length > 1 ? valores.map((v, i) => [(i / (valores.length - 1)) * L, A - 4 - (v / max) * (A - 10)]) : [[0, A - 4], [L, A - 4]];
  // curva suave (cardinal simples)
  const d = pts.reduce((acc, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    return `${acc} C${cx},${py} ${cx},${y} ${x},${y}`;
  }, "");
  const id = `sp${Math.abs(valores.reduce((h, v, i) => h * 31 + v * (i + 7), 7)) % 1e9}`;
  return (
    <svg viewBox={`0 0 ${L} ${A}`} className={className} aria-hidden preserveAspectRatio="none">
      <defs>
        <linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-linha`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#60a5fa" />
        </linearGradient>
      </defs>
      <path className="syn-area" d={`${d} L${L},${A} L0,${A} Z`} fill={`url(#${id}-area)`} />
      <path className="syn-linha" pathLength={1} d={d} fill="none" stroke={`url(#${id}-linha)`} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** Gráfico de linha com pontos, área azul e os eixos (Atendimentos nos últimos 7/30 dias). */
export function GraficoLinha({ pontos }: { pontos: { rotulo: string; valor: number }[] }) {
  const L = 560;
  const A = 230;
  const esq = 44;
  const base = 196;
  const topo = 16;
  const bruto = Math.max(4, ...pontos.map((p) => p.valor));
  // escala "redonda" com 4 divisões
  const passo = Math.pow(10, Math.floor(Math.log10(bruto / 4)));
  const div = Math.ceil(bruto / 4 / passo) * passo;
  const max = div * 4;
  const x = (i: number) => esq + 12 + (i / Math.max(1, pontos.length - 1)) * (L - esq - 28);
  const y = (v: number) => base - (v / max) * (base - topo);
  const linha = pontos.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.valor)}`).join(" ");
  const mostrarRotulo = (i: number) => pontos.length <= 10 || i % Math.ceil(pontos.length / 8) === 0 || i === pontos.length - 1;
  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="h-auto w-full" role="img" aria-label={pontos.map((p) => `${p.rotulo}: ${p.valor}`).join(", ")}>
      <defs>
        <linearGradient id="area-linha" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line x1={esq} x2={L - 8} y1={y(div * k)} y2={y(div * k)} stroke="rgb(70 110 220 / 0.14)" />
          <text x={esq - 10} y={y(div * k) + 4} textAnchor="end" fontSize="12" className="fill-tinta-suave">
            {(div * k).toLocaleString("pt-BR")}
          </text>
        </g>
      ))}
      <line x1={esq} x2={esq} y1={topo} y2={base} stroke="rgb(70 110 220 / 0.2)" />
      <path className="syn-area" d={`${linha} L${x(pontos.length - 1)},${base} L${x(0)},${base} Z`} fill="url(#area-linha)" />
      <path className="syn-linha" pathLength={1} d={linha} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 6px rgb(59 130 246 / 0.6))" }} />
      {pontos.map((p, i) => (
        <g key={i}>
          <circle style={{ animationDelay: `${300 + i * (900 / Math.max(1, pontos.length))}ms` }} cx={x(i)} cy={y(p.valor)} r="4.5" className="syn-ponto fill-superficie" stroke="#60a5fa" strokeWidth="2.5">
            <title>{`${p.rotulo}: ${p.valor}`}</title>
          </circle>
          {mostrarRotulo(i) && (
            <text x={x(i)} y={base + 22} textAnchor="middle" fontSize="12" className="fill-tinta-media">
              {p.rotulo}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** Rosca dos canais (azul forte = WhatsApp, roxo = Instagram). */
export function Rosca({ itens }: { itens: { nome: string; pct: number; cor: string }[] }) {
  const R = 46;
  const C = 2 * Math.PI * R;
  let acumulado = 0;
  const total = itens.reduce((t, i) => t + i.pct, 0);
  return (
    <svg viewBox="0 0 120 120" className="syn-rosca mx-auto size-36" role="img" aria-label={itens.map((i) => `${i.nome} ${i.pct}%`).join(", ")}>
      <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(70 110 220 / 0.14)" strokeWidth="16" />
      {total > 0 &&
        itens
          .filter((i) => i.pct > 0)
          .map((i) => {
            const tam = (i.pct / 100) * C;
            const el = (
              <circle
                key={i.nome}
                cx="60"
                cy="60"
                r={R}
                fill="none"
                stroke={i.cor}
                strokeWidth="16"
                strokeDasharray={`${tam} ${C - tam}`}
                strokeDashoffset={-acumulado}
                transform="rotate(-90 60 60)"
                style={{ filter: "drop-shadow(0 0 6px rgb(37 99 235 / 0.55))" }}
              />
            );
            acumulado += tam;
            return el;
          })}
    </svg>
  );
}

/**
 * Foto do perfil do contato (a do WhatsApp) ou, sem foto, o bonequinho azul. A MESMA em Clientes,
 * Conversas, Atendimentos e no topo da conversa.
 */
export function FotoContato({ foto, className = "size-10" }: { foto: string | null; className?: string }) {
  if (foto) {
    // eslint-disable-next-line @next/next/no-img-element -- foto pequena do contato
    return <img src={foto} alt="" className={`shrink-0 rounded-full border border-linha object-cover ${className}`} />;
  }
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full border border-linha bg-superficie-2 text-azul ${className}`}>
      <UserRound className="size-[45%]" />
    </span>
  );
}

/** Ícone do WhatsApp (balão verde com telefone, desenhado aqui). */
export function IconeWhatsapp({ className = "size-9" }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-[#22c55e] text-white ${className}`} aria-label="WhatsApp">
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3.5 20.5l1.4-4.2A8.5 8.5 0 1 1 8 19.4z" />
        <path d="M9 9.2c.2 2.3 2.4 4.6 4.8 5l1-1.1 1.8.8-.3 1.5c-3.6.4-7.7-3.6-7.3-7.3l1.5-.3.8 1.8z" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

/** Ícone do Instagram (quadrado em degradê com a câmera, desenhado aqui). */
export function IconeInstagram({ className = "size-9" }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-[conic-gradient(from_200deg,#f9ce34,#ee2a7b,#6228d7,#f9ce34)] text-white ${className}`} aria-label="Instagram">
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <rect x="4" y="4" width="16" height="16" rx="5" />
        <circle cx="12" cy="12" r="3.6" />
        <circle cx="16.8" cy="7.2" r="0.6" fill="currentColor" />
      </svg>
    </span>
  );
}

/** Faixas diagonais azuis dos cantos (cartão da IA, WhatsApp, entrada). */
export function FaixasDiagonais({ canto = "direita" }: { canto?: "direita" | "esquerda" }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${canto === "esquerda" ? "-scale-x-100" : ""}`}>
      <span className="absolute -right-10 -bottom-10 h-[70%] w-[55%] bg-gradient-to-tl from-[#2563eb] via-[#1d4ed8]/50 to-transparent [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
      <span className="absolute -right-4 bottom-[18%] h-[45%] w-[30%] bg-gradient-to-tl from-[#3b82f6]/70 to-transparent [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
    </span>
  );
}
