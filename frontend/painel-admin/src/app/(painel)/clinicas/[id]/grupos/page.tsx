import { redirect } from "next/navigation";

/** 10/12/2026: tudo de grupos mudou para Conversas → Grupos (a aba Grupos saiu). Links antigos caem lá. */
export default async function AbaGrupos({ params }: PageProps<"/clinicas/[id]/grupos">) {
  const { id } = await params;
  redirect(`/clinicas/${id}/conversas?lista=grupos`);
}
