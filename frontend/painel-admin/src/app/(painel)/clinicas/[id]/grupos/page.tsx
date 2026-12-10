import { Suspense } from "react";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { PaginaGrupos } from "./gerenciar";

/**
 * Aba GRUPOS (10/12/2026, pedido do Matheus: "tudo de grupo num lugar só, fácil de entender").
 * De cima para baixo: 1. os grupos (criar) · 2. quem entra · 3. a IA nos grupos (e o modo teste)
 * · 4. as mensagens dos grupos. Nada abre outra tela.
 */
export default async function AbaGrupos({ params, searchParams }: PageProps<"/clinicas/[id]/grupos">) {
  const { id } = await params;
  const { g } = await searchParams;
  await clinicaDaRota(id);
  return (
    <Suspense fallback={<p className="animate-pulse text-sm text-tinta-suave">Carregando grupos…</p>}>
      <PaginaGrupos id={id} grupoId={typeof g === "string" ? g : undefined} />
    </Suspense>
  );
}
