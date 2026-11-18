import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { mesDe, somarMeses } from "@/lib/financeiro";
import { mesTitulo } from "@/lib/formato";

/** Mês da URL (?mes=2026-11) ou o mês atual. Nunca passa do mês atual. */
export function mesDaUrl(valor: string | string[] | undefined): string {
  const atual = mesDe(new Date());
  return typeof valor === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(valor) && valor <= atual ? valor : atual;
}

export function SeletorMes({ mes, caminho }: { mes: string; caminho: string }) {
  const atual = mesDe(new Date());
  const seta = "grid size-10 place-items-center rounded-full border-2 border-contorno bg-superficie shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5 hover:bg-superficie-2";
  return (
    <div className="flex items-center gap-3">
      <Link href={`${caminho}?mes=${somarMeses(mes, -1)}`} className={seta} aria-label="Mês anterior">
        <ChevronLeft aria-hidden className="size-5" strokeWidth={3} />
      </Link>
      <span className="min-w-44 text-center font-titulo text-xl font-bold">{mesTitulo(mes)}</span>
      {mes < atual ? (
        <Link href={`${caminho}?mes=${somarMeses(mes, 1)}`} className={seta} aria-label="Próximo mês">
          <ChevronRight aria-hidden className="size-5" strokeWidth={3} />
        </Link>
      ) : (
        <span className={`${seta} pointer-events-none opacity-30`} aria-hidden>
          <ChevronRight className="size-5" strokeWidth={3} />
        </span>
      )}
    </div>
  );
}
