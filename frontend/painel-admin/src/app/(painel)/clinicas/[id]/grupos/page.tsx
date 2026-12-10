import { redirect } from "next/navigation";
import { clinicaDaRota } from "@/lib/clinica-da-rota";

/** Os grupos ficam em Conversas → Configurar grupos (09/12/2026). Endereço antigo leva para lá. */
export default async function AbaGrupos({ params }: PageProps<"/clinicas/[id]/grupos">) {
  const { id } = await params;
  await clinicaDaRota(id);
  redirect(`/clinicas/${id}/conversas?visao=config-grupos`);
}
