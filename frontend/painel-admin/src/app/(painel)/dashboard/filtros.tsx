import Link from "next/link";
import { ATALHOS, type Agrupamento, type Atalho, type Periodo } from "@/lib/periodo";

const AGRUPAMENTOS: [Agrupamento | "auto", string][] = [
  ["auto", "Automático"],
  ["dia", "Por dia"],
  ["semana", "Por semana"],
  ["mes", "Por mês"],
];

/** Barra de filtros numa linha: atalhos de período, datas livres e agrupamento. Funciona sem JavaScript. */
export function Filtros({
  atalho,
  periodo,
  agrupamento,
}: {
  atalho: Atalho | null;
  periodo: Periodo;
  agrupamento: Agrupamento | "auto";
}) {
  const g = agrupamento === "auto" ? "" : `&g=${agrupamento}`;
  return (
    <div className="cartao flex flex-wrap items-center gap-x-4 gap-y-3 p-3">
      <nav aria-label="Períodos prontos" className="flex flex-wrap gap-1">
        {ATALHOS.map(([k, nome]) => (
          <Link key={k} href={`?atalho=${k}${g}`} aria-current={atalho === k ? "true" : undefined} className="pilula py-1 text-sm">
            {nome}
          </Link>
        ))}
      </nav>
      <form method="get" className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-1.5 font-bold">
          De
          <input
            type="date"
            name="de"
            defaultValue={periodo.de}
            className="rounded-campo border-2 border-contorno bg-superficie-2 px-2 py-1 font-normal"
          />
        </label>
        <label className="flex items-center gap-1.5 font-bold">
          até
          <input
            type="date"
            name="ate"
            defaultValue={periodo.ate}
            className="rounded-campo border-2 border-contorno bg-superficie-2 px-2 py-1 font-normal"
          />
        </label>
        <select
          name="g"
          defaultValue={agrupamento}
          aria-label="Agrupar"
          className="cursor-pointer rounded-campo border-2 border-contorno bg-superficie-2 px-2 py-1"
        >
          {AGRUPAMENTOS.map(([v, t]) => (
            <option key={v} value={v}>{t}</option>
          ))}
        </select>
        <button className="botao botao-primario px-3 py-1 text-sm">Aplicar</button>
      </form>
    </div>
  );
}
