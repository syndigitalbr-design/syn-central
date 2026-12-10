import { redirect } from "next/navigation";
import { quantasVer } from "@/lib/conversas";
import { PainelConversas } from "@/components/conversas/painel-conversas";
import { clinicaDaRota } from "@/lib/clinica-da-rota";

/** Conversas com os contatos. Tudo de grupos fica na aba Grupos desde 10/12/2026 (os endereços antigos levam para lá). */
export default async function AbaConversas({
  params,
  searchParams,
}: PageProps<"/clinicas/[id]/conversas">) {
  const { id } = await params;
  const { c, ver, visao, g } = await searchParams;
  const clinica = await clinicaDaRota(id);
  if (visao === "grupos") redirect(`/clinicas/${id}/grupos?ver=mensagens${typeof g === "string" ? `&g=${g}` : ""}#mensagens`);
  if (visao === "config-grupos") redirect(`/clinicas/${id}/grupos`);
  return (
    // 03/12/2026: menos rolagem: no computador as conversas cabem na tela e cada lado rola sozinho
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
