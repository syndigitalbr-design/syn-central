import { LinkRapido } from "@/components/link-rapido";

/** Abas da Operação (plano em docs/specs/2026-11-23-prospeccao.md); as que ainda não existem aparecem apagadas. */
const ABAS: [string, string | null][] = [
  ["Hoje", "/operacao/hoje"],
  ["Pipeline", "/operacao"],
  ["Prospecção", "/operacao/prospeccao"],
  ["Metas", "/operacao/metas"],
  ["Follow-ups", "/operacao/followups"],
  ["Agenda", "/operacao/agenda"],
  ["Reuniões", "/operacao/reunioes"],
  // Cadências saiu do menu em 03/12/2026 (pedido do Matheus); a página e os dados continuam guardados
  ["Relatórios", "/operacao/relatorios"],
];

/** Prospecção: tudo numa tela só desde 24/12/2026 (antes eram Trazer leads, Triagem e Prospectar). */
export function AbasOperacao({ atual }: { atual: string }) {
  return (
    <nav aria-label="Partes da Operação" className="mb-3 flex flex-wrap gap-1.5">
      {ABAS.map(([nome, href]) =>
        href ? (
          <LinkRapido key={nome} href={href} aria-current={href === atual ? "page" : undefined} className="pilula aba-botao shrink-0">
            {nome}
          </LinkRapido>
        ) : (
          <span key={nome} className="pilula aba-botao shrink-0 cursor-not-allowed opacity-50" title="Chega nas próximas etapas da Operação">
            {nome}
          </span>
        ),
      )}
    </nav>
  );
}
