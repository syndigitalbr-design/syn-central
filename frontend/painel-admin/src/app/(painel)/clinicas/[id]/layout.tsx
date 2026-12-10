import Link from "next/link";
import { after } from "next/server";
import { ArrowLeft } from "lucide-react";
import { Abas } from "@/components/abas";
import { Sinal } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { nomeStatus, sinalModo, sinalWhatsapp } from "@/lib/rotulos";
import { db } from "@/db";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { concluirImplantacaoSePronta, pendenciasDoCliente } from "@/lib/pendencias-cliente";

const ABAS: [string, string][] = [
  ["", "Visão geral"],
  ["whatsapp", "WhatsApp"],
  ["ia", "IA"],
  ["agenda", "Agenda"],
  ["base", "Base de dados"],
  ["followup", "Follow-up"],
  ["formulario", "Formulário"],
  ["regras", "Horário da IA"],
  ["conversas", "Conversas"],
  ["grupos", "Grupos"],
  ["numeros", "Números"],
  ["acesso", "Acesso do cliente"],
  ["contrato", "Contrato"],
  ["historico", "Histórico"],
  ["excluir", "Excluir"],
];

const COR_STATUS: Record<string, string> = {
  ativa: "bg-secundaria",
  implantacao: "bg-acao",
  pausada: "bg-apagado",
};

/** Topo discreto (item E da lista A–L): uma linha com voltar, nome, área, situação e os sinais. */
export default async function LayoutClinica({ children, params }: LayoutProps<"/clinicas/[id]">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const banco = await db();
  const [nomesOpcoes, pendencias] = await Promise.all([
    nomesDasOpcoes(banco),
    c.status === "pausada" ? Promise.resolve([]) : pendenciasDoCliente(banco, id).catch(() => []),
  ]);
  const nomeNicho = nomesOpcoes.area;
  // abas com borda vermelha: o que o cliente ainda não fez
  const alertas: Record<string, string> = {};
  // 10/12/2026: o que já foi enviado e espera o cliente NÃO fica vermelho (a vez é dele)
  const nossas = pendencias.filter((p) => !p.esperandoCliente);
  const doCliente = pendencias.filter((p) => p.esperandoCliente);
  for (const p of nossas) alertas[p.aba] = alertas[p.aba] ? `${alertas[p.aba]}; ${p.texto}` : p.texto;
  // tudo pronto e ainda "Em implantação": vira "Ativa" sozinho
  if (c.status === "implantacao" && !pendencias.length) {
    after(async () => {
      try {
        await concluirImplantacaoSePronta(await db(), id);
      } catch (e) {
        console.error("[implantação pronta]", e instanceof Error ? e.message : e);
      }
    });
  }
  const [estadoWa, textoWa] = sinalWhatsapp[c.whatsapp.status];
  // foto do WhatsApp: se tiver mais de 6 h, busca de novo depois de mostrar a tela
  if (c.whatsapp.status === "conectado") {
    after(async () => {
      try {
        const { db } = await import("@/db");
        const { evolution } = await import("@/lib/integracoes/evolution");
        const { atualizarPerfilWhatsapp } = await import("@/lib/whatsapp");
        await atualizarPerfilWhatsapp(await db(), await evolution(), id, { seVencida: true });
      } catch (e) {
        console.error("[foto whatsapp]", e instanceof Error ? e.message : e);
      }
    });
  }


  return (
    <>
      <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href="/clinicas" className="grid size-8 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2 hover:text-tinta" title="Voltar para clientes">
          <ArrowLeft aria-hidden className="size-5" strokeWidth={2.5} />
        </Link>
        <h1 className="truncate font-titulo text-xl font-extrabold">{c.nome}</h1>
        <span className="flex items-center gap-2 text-sm text-tinta-suave">
          {nomeNicho(c.nicho)}
          <span className={`rounded-full border border-contorno px-2 text-xs font-bold text-[#211d3a] ${COR_STATUS[c.status]}`}>{nomeStatus(c.status)}</span>
        </span>
        <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs lg:ml-auto">
          <Sinal estado={estadoWa} rotulo={`WhatsApp: ${textoWa.toLowerCase()}`} />
          <Sinal estado={sinalModo[c.ia.modoResposta][0]} rotulo={sinalModo[c.ia.modoResposta][1]} />
        </span>
      </header>
      {nossas.length > 0 && (
        <p className="mb-2 rounded-xl border-2 border-[#b4403a] bg-[#b4403a]/10 px-3 py-1.5 text-sm font-semibold text-[#8f2f2a]">
          Falta para a implantação ficar pronta: {nossas.map((p) => p.texto).join(" · ")}. Quando tudo estiver feito, o
          cliente passa para <b>Ativa</b> sozinho.
        </p>
      )}
      {doCliente.length > 0 && (
        <p className="mb-2 text-sm text-tinta-suave">⏳ Esperando o cliente responder: {doCliente.map((p) => p.texto).join(" · ")}.</p>
      )}
      <Abas base={`/clinicas/${id}`} itens={ABAS} alertas={alertas} />
      {children}
    </>
  );
}
