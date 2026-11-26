import { CircleCheck, CircleDot } from "lucide-react";
import { NOMES_STATUS, type StatusConversa } from "@/lib/cliente/painel";

/** Selo da situação da conversa (cores do layout SYN). */
export function SeloStatus({ status }: { status: StatusConversa }) {
  const estilo: Record<StatusConversa, string> = {
    em_atendimento: "border-[#3b82f6]/60 bg-[#1d4ed8]/15 text-azul-suave",
    nova: "border-[#f97316]/50 bg-[#f97316]/10 text-laranja-suave",
    resolvida: "border-[#22c55e]/50 bg-[#22c55e]/10 text-verde-suave",
    ia: "border-[#8b5cf6]/50 bg-[#8b5cf6]/10 text-roxo-suave",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${estilo[status]}`}>
      {status === "resolvida" && <CircleCheck className="size-3" />}
      {status === "nova" && <CircleDot className="size-3" />}
      {NOMES_STATUS[status]}
    </span>
  );
}
