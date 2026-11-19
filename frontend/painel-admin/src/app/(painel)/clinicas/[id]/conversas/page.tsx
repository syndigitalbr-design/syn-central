import { PainelConversas } from "@/components/conversas/painel-conversas";
import { clinicaDaRota } from "@/lib/clinica-da-rota";

export default async function AbaConversas({ params, searchParams }: PageProps<"/clinicas/[id]/conversas">) {
  const { id } = await params;
  const { c } = await searchParams;
  const clinica = await clinicaDaRota(id);
  return (
    <PainelConversas
      dono={{ tipo: "clinica", id }}
      nomeDono={clinica.nome}
      selecionado={typeof c === "string" ? c : undefined}
      hrefContato={(contato) => `/clinicas/${id}/conversas?c=${contato}`}
      hrefLista={`/clinicas/${id}/conversas`}
      avisoLigarGeral={`Ligar a IA de ${clinica.nome}? Ela passa a responder sozinha os pacientes no WhatsApp.`}
    />
  );
}
