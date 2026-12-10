import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { resumoFollowups } from "@/lib/ia-followup";
import { PainelFollowup } from "../base/followup";

/** Cliente → FOLLOW-UP (09/12/2026: saiu da Base de dados e ganhou aba própria, pedido do Matheus). */
export default async function AbaFollowup({ params }: PageProps<"/clinicas/[id]/followup">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const resumo = await resumoFollowups(await db(), id);
  return <PainelFollowup id={id} ia={c.ia} resumo={resumo} />;
}
