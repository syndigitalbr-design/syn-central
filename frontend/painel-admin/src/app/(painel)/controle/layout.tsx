import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Abas } from "@/components/abas";
import { exigirAdmin } from "@/lib/auth/sessao";

const ABAS: [string, string][] = [
  ["", "Conversas"],
  ["grupos", "Grupos"],
  ["numero", "Número da SYN"],
  ["recursos", "Recursos"],
  ["lixeira", "Lixeira"],
];

/**
 * Controle: área interna da SYN (só os sócios). Não é uma clínica e não pode ser excluída.
 * Abre direto no chat, sem título (item D da lista A–L). No computador a área tem a altura da
 * tela: em Conversas só a lista de contatos e o chat rolam, cada um por conta própria.
 * Plano completo: docs/specs/2026-11-18-controle-e-orquestracao.md.
 */
export default async function LayoutControle({ children }: LayoutProps<"/controle">) {
  await exigirAdmin();
  return (
    // 2rem = o respiro de cima e de baixo da área principal (py-4)
    <div className="lg:flex lg:h-[calc(100dvh-2rem)] lg:flex-col">
      <h1 className="sr-only">Controle</h1>
      {/* voltar para Clientes (24/11/2026), na mesma linha das abas */}
      <div className="flex items-center gap-2">
        <Link
          href="/clinicas"
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-sm font-bold text-tinta-suave hover:bg-superficie-2 hover:text-tinta"
          title="Voltar para Clientes"
        >
          <ArrowLeft aria-hidden className="size-5" strokeWidth={2.5} /> Clientes
        </Link>
        <div className="min-w-0 flex-1">
          <Abas base="/controle" itens={ABAS} rotulo="Partes do Controle" />
        </div>
      </div>
      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">{children}</div>
    </div>
  );
}
