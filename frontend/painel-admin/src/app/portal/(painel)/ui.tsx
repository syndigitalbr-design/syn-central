import type { ReactNode } from "react";
import { UserRound } from "lucide-react";
import { DesenhoLogoSyn } from "@/components/logo-syn";
import { numeroLegivel } from "@/lib/formato";

/**
 * PEÇAS DO LAYOUT "SYN" DO PAINEL DO CLIENTE (desenho do Matheus, 25/11/2026): logo, gráficos em
 * SVG (sem biblioteca), ícones dos canais e o cabeçalho das telas.
 */

/**
 * Logo oficial "SYN" (desenho em components/logo-syn.tsx). "SY" usa a cor do texto do tema
 * (azul-marinho #171C33 no tema claro, branco no escuro e nas áreas .syn-escuro).
 * `tamanho` continua sendo um "text-[Npx]": a altura das letras acompanha a fonte.
 */
export function LogoSyn({ tamanho = "text-[34px]" }: { tamanho?: string }) {
  return (
    <span className={`inline-flex leading-none select-none ${tamanho}`}>
      <DesenhoLogoSyn className="h-[0.72em] w-auto" classeSY="logo-syn-sy" />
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
          <stop offset="0%" stopColor="#27488f" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#27488f" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-linha`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#27488f" />
          <stop offset="100%" stopColor="#5f7fc0" />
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
    <svg viewBox={`0 0 ${L} ${A}`} className="h-auto max-h-full w-full" role="img" aria-label={pontos.map((p) => `${p.rotulo}: ${p.valor}`).join(", ")}>
      <defs>
        <linearGradient id="area-linha" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#27488f" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#27488f" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line x1={esq} x2={L - 8} y1={y(div * k)} y2={y(div * k)} className="stroke-linha" />
          <text x={esq - 10} y={y(div * k) + 4} textAnchor="end" fontSize="12" className="fill-tinta-suave">
            {(div * k).toLocaleString("pt-BR")}
          </text>
        </g>
      ))}
      <line x1={esq} x2={esq} y1={topo} y2={base} className="stroke-linha-forte" />
      <path className="syn-area" d={`${linha} L${x(pontos.length - 1)},${base} L${x(0)},${base} Z`} fill="url(#area-linha)" />
      <path className="syn-linha stroke-azul" pathLength={1} d={linha} fill="none" strokeWidth="2.5" strokeLinejoin="round" />
      {pontos.map((p, i) => (
        <g key={i}>
          <circle style={{ animationDelay: `${300 + i * (900 / Math.max(1, pontos.length))}ms` }} cx={x(i)} cy={y(p.valor)} r="4.5" className="syn-ponto fill-superficie stroke-azul" strokeWidth="2.5">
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
      <circle cx="60" cy="60" r={R} fill="none" className="stroke-linha" strokeWidth="16" />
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

/** Logo oficial do WhatsApp (telefone no balão), branco no verde da marca. */
export function IconeWhatsapp({ className = "size-9" }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-[26%] bg-[#25d366] text-white ${className}`} role="img" aria-label="WhatsApp">
      <svg viewBox="0 0 24 24" className="size-[62%]" fill="currentColor" aria-hidden>
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
      </svg>
    </span>
  );
}

/** Logo do Instagram: a câmera branca no quadrado com o degradê da marca. */
export function IconeInstagram({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} role="img" aria-label="Instagram">
      <defs>
        <linearGradient id="ig-fundo" x1="0.15" y1="1" x2="0.85" y2="0">
          <stop offset="0" stopColor="#feda75" />
          <stop offset="0.28" stopColor="#fa7e1e" />
          <stop offset="0.55" stopColor="#d62976" />
          <stop offset="0.8" stopColor="#962fbf" />
          <stop offset="1" stopColor="#4f5bd5" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12.5" fill="url(#ig-fundo)" />
      <rect x="11" y="11" width="26" height="26" rx="7.5" fill="none" stroke="#fff" strokeWidth="2.8" />
      <circle cx="24" cy="24" r="6.2" fill="none" stroke="#fff" strokeWidth="2.8" />
      <circle cx="31.4" cy="16.6" r="1.7" fill="#fff" />
    </svg>
  );
}

/**
 * Nome do contato (04/12/2026): sem nome, o número legível ("+44 7710 173736") com o rótulo "sem nome".
 * O rótulo pode ser escondido (`semRotulo`) onde não cabe.
 */
export function NomeContato({ nome, telefone, semRotulo = false }: { nome: string | null; telefone: string; semRotulo?: boolean }) {
  if (nome?.trim()) return <>{nome}</>;
  return (
    <>
      {numeroLegivel(telefone)}
      {!semRotulo && !telefone.endsWith("@g.us") && <span className="ml-1.5 rounded-full bg-superficie-2 px-1.5 py-px align-middle text-[10.5px] font-medium text-tinta-suave">sem nome</span>}
    </>
  );
}
