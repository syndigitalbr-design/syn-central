import { Lock, ShieldCheck } from "lucide-react";
import { Abas } from "@/components/abas";
import { exigirAdmin } from "@/lib/auth/sessao";

const ABAS: [string, string][] = [
  ["", "Conversas"],
  ["recursos", "Recursos"],
];

/**
 * Controle: área interna da SYN (só os sócios). Não é uma clínica e não pode ser excluída.
 * Visual próprio ("sala de máquinas"): roxo profundo com borda turquesa.
 * Plano completo: docs/specs/2026-11-18-controle-e-orquestracao.md (Recursos e Modelo padrão
 * ganham criação/edição na fase 4).
 */
export default async function LayoutControle({ children }: LayoutProps<"/controle">) {
  await exigirAdmin();
  return (
    <>
      <section className="relative mb-3 overflow-hidden rounded-painel border-[3px] border-[#35d6b0] bg-[#211d3a] text-white shadow-[4px_4px_0_var(--sombra)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-[#35d6b0] bg-[#2d2752] text-[#35d6b0]">
            <ShieldCheck className="size-7" strokeWidth={2.5} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold sm:text-2xl">Controle</h1>
            <p className="text-sm text-white/75">Interno da SYN: grupos, instâncias de teste e automações. Não pode ser excluído.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#35d6b0] px-3 py-1 text-xs font-extrabold text-[#35d6b0]">
            <Lock aria-hidden className="size-3.5" strokeWidth={3} /> só sócios
          </span>
        </div>
      </section>
      <Abas base="/controle" itens={ABAS} rotulo="Partes do Controle" />
      {children}
    </>
  );
}
