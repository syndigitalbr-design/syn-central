import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";

const ABAS: [string, string][] = [
  ["", "Conversas"],
  ["recursos", "Recursos"],
  ["lixeira", "Lixeira"],
];

/**
 * Controle: área interna da SYN (só os sócios). Não é uma clínica e não pode ser excluída.
 * Abre limpo, como as outras telas (o destaque roxo fica só no cartão da lista de Clínicas).
 * Plano completo: docs/specs/2026-11-18-controle-e-orquestracao.md.
 */
export default async function LayoutControle({ children }: LayoutProps<"/controle">) {
  await exigirAdmin();
  return (
    <>
      <Cabecalho titulo="Controle" descricao="Interno da SYN: grupos, instâncias de teste e automações." />
      <Abas base="/controle" itens={ABAS} rotulo="Partes do Controle" />
      {children}
    </>
  );
}
