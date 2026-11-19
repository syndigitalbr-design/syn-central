import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { db } from "@/db";
import { usoDoServidor } from "@/lib/integracoes/easypanel";
import { checarServicos, SERVICOS_SYN } from "@/lib/saude";

const LIMITE_MS = 3_000;

/** Espera no máximo `ms`; se passar, segue sem o dado (a faixa não pode travar a tela). */
const noMaximo = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p.catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), ms))]);

const corDoUso = (pct: number) => (pct >= 90 ? "bg-falha" : pct >= 75 ? "bg-atencao" : "bg-ok");

/** Faixa compacta: cada serviço com sua bolinha + memória e disco. Clicar abre /servidor. */
export async function FaixaSaude() {
  const [servicos, uso] = await Promise.all([
    checarServicos(SERVICOS_SYN, { timeoutMs: LIMITE_MS }),
    noMaximo(db().then((d) => usoDoServidor(d)), LIMITE_MS),
  ]);
  const fora = servicos.filter((s) => !s.ok);

  return (
    <Link
      href="/servidor"
      className="cartao group block px-4 py-3 transition-transform hover:-translate-y-0.5"
      aria-label={`Saúde do sistema: ${fora.length ? `${fora.length} com problema` : "tudo no ar"}. Abrir Servidor.`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-extrabold">
          {fora.length === 0 ? "Sistema no ar" : `${fora.length} ${fora.length === 1 ? "serviço" : "serviços"} com problema`}
        </p>
        <span className="inline-flex items-center gap-0.5 text-sm font-bold text-tinta-suave group-hover:text-tinta">
          Servidor <ChevronRight aria-hidden className="size-4" strokeWidth={3} />
        </span>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {servicos.map((s) => (
          <li key={s.nome} className="inline-flex items-center gap-1.5" title={s.detalhe}>
            <span aria-hidden className={`size-2.5 rounded-full border-2 border-contorno ${s.ok ? "bg-ok" : "bg-falha"}`} />
            <span className={s.ok ? "" : "font-bold text-falha"}>{s.nome}</span>
            <span className="sr-only">: {s.detalhe}</span>
          </li>
        ))}
      </ul>
      {uso && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          {(
            [
              ["Memória", uso.maquina.memPct],
              ["Disco", uso.maquina.discoPct],
            ] as const
          ).map(([nome, pct]) => (
            <div key={nome}>
              <div className="mb-1 flex justify-between font-bold">
                <span>{nome}</span>
                <span className="tabular-nums">{Math.round(pct)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full border border-contorno bg-superficie-2">
                <div className={`h-full ${corDoUso(pct)}`} style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Link>
  );
}

export function FaixaSaudeCarregando() {
  return (
    <div className="cartao px-4 py-3" aria-busy="true">
      <p className="font-extrabold">Conferindo o sistema…</p>
      <div className="mt-2 h-4 w-3/4 animate-pulse rounded-full bg-superficie-2" />
    </div>
  );
}
