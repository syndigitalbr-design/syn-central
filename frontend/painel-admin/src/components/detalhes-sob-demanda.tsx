"use client";

import { useState, type ReactNode } from "react";

/**
 * Um <details> que só monta o conteúdo quando é aberto pela primeira vez (09/12/2026). Nas telas
 * com centenas de formulários escondidos (Comportamento da IA), montar tudo de uma vez deixava a
 * tela lenta e os botões demoravam a responder. Depois de aberto, fica montado (não perde o que
 * foi digitado ao fechar e abrir de novo).
 */
export function DetalhesSobDemanda({ resumo, className, children }: { resumo: ReactNode; className?: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <details className={className} onToggle={(e) => e.currentTarget.open && setAberto(true)}>
      {resumo}
      {aberto && children}
    </details>
  );
}
