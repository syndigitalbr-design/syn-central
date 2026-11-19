import type { Situacao } from "@/lib/financeiro-clinica";

const ESTILO: Record<Situacao, [string, string]> = {
  em_dia: ["bg-ok text-[#211d3a]", "Em dia"],
  atrasada: ["bg-falha text-white", "Atrasada"],
  sem_cobranca: ["bg-superficie-2 text-tinta-suave", "Sem cobrança"],
};

/** Selo "Em dia" / "Atrasada" / "Sem cobrança". */
export function SeloSituacao({ situacao, emAtraso = 0 }: { situacao: Situacao; emAtraso?: number }) {
  const [cor, nome] = ESTILO[situacao];
  return (
    <span className={`inline-block rounded-full border-2 border-contorno px-2 text-xs font-extrabold whitespace-nowrap ${cor}`}>
      {nome}
      {situacao === "atrasada" && emAtraso > 1 ? ` (${emAtraso} meses)` : ""}
    </span>
  );
}

export const dataBr = (dia: string | null) => (dia ? dia.split("-").reverse().join("/") : "—");
