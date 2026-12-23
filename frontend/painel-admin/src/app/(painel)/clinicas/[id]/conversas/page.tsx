import Link from "next/link";
import { redirect } from "next/navigation";
import { quantasVer, quantosContatos } from "@/lib/conversas";
import { PainelConversas } from "@/components/conversas/painel-conversas";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { AdicionarGrupo } from "../grupos/criar";
import { AjustesDosGrupos, ControleDoGrupo } from "./grupos";

/**
 * Conversas do cliente (10/12/2026, pedido do Matheus): duas listas no mesmo layout, CONTATOS (os
 * clientes do cliente) e GRUPOS (os da SYN: agenda, alertas, Fale com a IA… e os do WhatsApp do
 * cliente). TUDO de grupos fica aqui: "+ Adicionar grupo", "Quem entra" e, no topo de cada grupo, o
 * controle único da IA dele (ver ./grupos.tsx). A antiga aba Grupos manda para cá.
 */
export default async function AbaConversas({
  params,
  searchParams,
}: PageProps<"/clinicas/[id]/conversas">) {
  const { id } = await params;
  const { c, ver, qt, visao, lista } = await searchParams;
  const clinica = await clinicaDaRota(id);
  if (visao === "grupos") redirect(`/clinicas/${id}/conversas?lista=grupos`);
  if (visao === "config-grupos") redirect(`/clinicas/${id}/conversas?lista=grupos`);
  const grupos = lista === "grupos";
  const base = `/clinicas/${id}/conversas${grupos ? "?lista=grupos" : ""}`;
  const comContato = (contato: string) => `${base}${grupos ? "&" : "?"}c=${contato}`;
  const abas = (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Qual lista" className="flex gap-1 rounded-full border-2 border-contorno bg-superficie-2 p-1">
        {(
          [
            [false, "💬 Contatos"],
            [true, "👥 Grupos"],
          ] as const
        ).map(([g, rotulo]) => (
          <Link
            key={rotulo}
            href={`/clinicas/${id}/conversas${g ? "?lista=grupos" : ""}`}
            aria-current={grupos === g ? "page" : undefined}
            className={`rounded-full px-3.5 py-1 text-sm font-bold ${grupos === g ? "bg-acao text-[#211d3a]" : "text-tinta-suave hover:text-tinta"}`}
          >
            {rotulo}
          </Link>
        ))}
      </nav>
      {grupos && (
        <>
          <AdicionarGrupo clinicaId={id} nomeCliente={clinica.nome} />
          <AjustesDosGrupos clinicaId={id} />
        </>
      )}
    </div>
  );
  return (
    // 03/12/2026: menos rolagem: no computador as conversas cabem na tela e cada lado rola sozinho
    <div className="lg:h-[calc(100dvh-12rem)] lg:min-h-[28rem]">
      <PainelConversas
        alturaFixa
        dono={{ tipo: "clinica", id }}
        nomeDono={clinica.nome}
        selecionado={typeof c === "string" ? c : undefined}
        ver={quantasVer(ver)}
        qt={quantosContatos(qt)}
        hrefContato={comContato}
        hrefLista={base}
        avisoLigarGeral={`Ligar a IA de ${clinica.nome}? Ela passa a responder sozinha os pacientes no WhatsApp.`}
        topo={abas}
        so={grupos ? "grupos" : "contatos"}
        controle={grupos ? (ct) => <ControleDoGrupo clinicaId={id} contato={ct} /> : undefined}
        vazio={
          grupos ? (
            <div className="cartao px-4 py-8 text-center">
              <p className="font-titulo text-lg font-semibold">Nenhum grupo com mensagens ainda</p>
              <p className="mx-auto mt-1 max-w-prose text-tinta-suave">
                Clique em <b>+ Adicionar grupo</b> para criar um. Quando chegar a primeira mensagem nele, a conversa aparece aqui.
              </p>
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
