import Link from "next/link";
import { quantasVer } from "@/lib/conversas";
import { PainelConversas } from "@/components/conversas/painel-conversas";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { ConversaDosGrupos } from "./grupos";
import { GerenciarGrupos } from "../grupos/gerenciar";

export default async function AbaConversas({
  params,
  searchParams,
}: PageProps<"/clinicas/[id]/conversas">) {
  const { id } = await params;
  const { c, ver, visao, g } = await searchParams;
  const clinica = await clinicaDaRota(id);
  const soGrupos = visao === "grupos";
  const configGrupos = visao === "config-grupos";
  // 09/12/2026: em cima, escolhe entre as conversas com contatos e a conversa dos grupos de aviso
  const opcao = (ativo: boolean) =>
    `rounded-full border-2 border-contorno px-4 py-1.5 text-sm font-bold ${ativo ? "bg-acao" : "bg-superficie hover:bg-superficie-2"}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/clinicas/${id}/conversas`}
          className={opcao(!soGrupos && !configGrupos)}
        >
          💬 Contatos
        </Link>
        <Link
          href={`/clinicas/${id}/conversas?visao=grupos`}
          className={opcao(soGrupos)}
        >
          🔔 Conversa dos grupos
        </Link>
        <Link
          href={`/clinicas/${id}/conversas?visao=config-grupos`}
          className={opcao(configGrupos)}
        >
          ⚙️ Configurar grupos
        </Link>
      </div>
      {/* 03/12/2026: menos rolagem: no computador as conversas cabem na tela e cada lado rola sozinho */}
      {configGrupos ? (
        <GerenciarGrupos id={id} />
      ) : (
        <div className="lg:h-[calc(100dvh-15rem)] lg:min-h-[28rem]">
          {soGrupos ? (
            <ConversaDosGrupos
              clinicaId={id}
              grupoId={typeof g === "string" ? g : undefined}
            />
          ) : (
            <PainelConversas
              alturaFixa
              dono={{ tipo: "clinica", id }}
              nomeDono={clinica.nome}
              selecionado={typeof c === "string" ? c : undefined}
              ver={quantasVer(ver)}
              hrefContato={(contato) =>
                `/clinicas/${id}/conversas?c=${contato}`
              }
              hrefLista={`/clinicas/${id}/conversas`}
              avisoLigarGeral={`Ligar a IA de ${clinica.nome}? Ela passa a responder sozinha os pacientes no WhatsApp.`}
            />
          )}
        </div>
      )}
    </div>
  );
}
