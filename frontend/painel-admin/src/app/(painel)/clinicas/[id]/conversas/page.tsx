import { quantasVer } from "@/lib/conversas";
import { PainelConversas } from "@/components/conversas/painel-conversas";
import { clinicaDaRota } from "@/lib/clinica-da-rota";

export default async function AbaConversas({
  params,
  searchParams,
}: PageProps<"/clinicas/[id]/conversas">) {
  const { id } = await params;
  const { c, ver } = await searchParams;
  const clinica = await clinicaDaRota(id);
  // 03/12/2026: menos rolagem: no computador as conversas cabem na tela e cada lado rola sozinho
  return (
    <div className="lg:h-[calc(100dvh-12rem)] lg:min-h-[28rem]">
      <PainelConversas
        alturaFixa
        dono={{ tipo: "clinica", id }}
        nomeDono={clinica.nome}
        selecionado={typeof c === "string" ? c : undefined}
        ver={quantasVer(ver)}
        hrefContato={(contato) => `/clinicas/${id}/conversas?c=${contato}`}
        hrefLista={`/clinicas/${id}/conversas`}
        avisoLigarGeral={`Ligar a IA de ${clinica.nome}? Ela passa a responder sozinha os pacientes no WhatsApp.`}
      />
    </div>
  );
}
