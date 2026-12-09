import Link from "next/link";

/** Abas da Operação (plano em docs/specs/2026-11-23-prospeccao.md); as que ainda não existem aparecem apagadas. */
const ABAS: [string, string | null][] = [
  ["Hoje", "/operacao/hoje"],
  ["Pipeline", "/operacao"],
  ["Prospecção", "/operacao/prospeccao"],
  ["Metas e Triagem", "/operacao/metas"],
  ["Prospectar", "/operacao/prospectar"],
  ["Follow-ups", "/operacao/followups"],
  ["Agenda", "/operacao/agenda"],
  ["Reuniões", "/operacao/reunioes"],
  // Cadências saiu do menu em 03/12/2026 (pedido do Matheus); a página e os dados continuam guardados
  ["Relatórios", "/operacao/relatorios"],
];

export function AbasOperacao({ atual }: { atual: string }) {
  return (
    <nav aria-label="Partes da Operação" className="mb-3 flex flex-wrap gap-1.5">
      {ABAS.map(([nome, href]) =>
        href ? (
          <Link key={nome} href={href} aria-current={href === atual ? "page" : undefined} className="pilula shrink-0">
            {nome}
          </Link>
        ) : (
          <span key={nome} className="pilula shrink-0 cursor-not-allowed opacity-50" title="Chega nas próximas etapas da Operação">
            {nome}
          </span>
        ),
      )}
    </nav>
  );
}
