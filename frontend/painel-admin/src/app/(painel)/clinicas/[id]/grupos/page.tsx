import { redirect } from "next/navigation";
import { clinicaDaRota } from "@/lib/clinica-da-rota";

/** 10/12/2026: tudo de grupos mudou para Conversas → Grupos (a aba Grupos saiu). Links antigos caem lá. */
export default async function AbaGrupos({ params }: PageProps<"/clinicas/[id]/grupos">) {
  const { id } = await params;
  await clinicaDaRota(id); // confere o login (e se o cliente existe) antes de mandar para lá
  redirect(`/clinicas/${id}/conversas?lista=grupos`);
}
