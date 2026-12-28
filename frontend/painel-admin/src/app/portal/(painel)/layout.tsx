import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { mostrarBoasVindas } from "@/lib/cliente/recursos";
import { ArrowLeftRight, ShieldCheck } from "lucide-react";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { estiloCliente } from "@/lib/estilo";
import { temAcesso } from "@/lib/cliente/planos";
import { ItensMenu, MenuCelular } from "./menu";
import { LogoSyn } from "./ui";
import { CartaoPlano } from "./cartao-plano";
import { SinoAvisos } from "./avisos";
import { avisosDoCliente } from "@/lib/cliente/avisos-cliente";

/**
 * Moldura do painel do cliente: menu lateral com o logo, os itens (Início, Conversas, CRM,
 * Relatórios, WhatsApp, Configurações) e o cartão do plano embaixo; no celular, barra do topo +
 * menu por cima. Tema CLARO por padrão (28/11/2026); o escuro (cinza) se escolhe em Configurações.
 */
export default async function LayoutPainelCliente({ children }: { children: React.ReactNode }) {
  const c = await exigirCliente();
  const banco = await db();
  const [{ estilo }, cfg] = await Promise.all([estiloCliente(banco, c.clinicaId), configuracaoCliente(banco, c.clinicaId)]);
  // primeira vez, sem WhatsApp: abre as boas-vindas com o QR (dá para pular)
  const pulou = (await cookies()).get("syn_pulou_whatsapp")?.value === c.clinicaId;
  if (mostrarBoasVindas(cfg, pulou, c.admin)) redirect("/boas-vindas");
  // o que o plano não libera fica no menu com cadeado (28/11/2026)
  const bloqueados = [...(temAcesso(cfg?.plano, "bi") ? [] : ["/bi"]), ...(temAcesso(cfg?.plano, "crm") ? [] : ["/crm"])];
  // rodapé do menu: cartão do plano (o tema fica só em Configurações)
  // teste grátis (09/12/2026): o cartão mostra quantos dias faltam
  const { ehTeste, lerDiasTestePadrao, lerTeste, nomeDoPlano, situacaoTeste } = await import("@/lib/teste-gratis");
  const teste = ehTeste(cfg?.plano) ? await lerTeste(banco, c.clinicaId) : null;
  // formulário da SYN (09/12/2026): o item só aparece quando a SYN enviou um
  const { lerFormulario } = await import("@/lib/formulario-cliente");
  // 10/12/2026: o Formulário e a Ficha da agenda; o selo aparece se qualquer um faltar responder
  const forms = (await Promise.all([lerFormulario(banco, c.clinicaId), lerFormulario(banco, c.clinicaId, "agenda")])).filter((f) => f && f.status !== "rascunho");
  const formulario = !forms.length ? null : forms.some((f) => f!.status === "enviado") ? ("pendente" as const) : ("ok" as const);
  // 18/12/2026: o item "Reservas" só aparece com as reservas de mesa ligadas
  const cfgReservas = await (await import("@/lib/reservas")).lerConfigReservas(banco, c.clinicaId);
  const reservas = cfgReservas.ligado || cfgReservas.semAgenda;
  const cardapio = (await import("@/lib/exclusivos")).temExclusiva(c.clinicaNome, "cardapio");
  const catalogos = await (await import("@/lib/catalogos")).catalogosLigados(banco, c.clinicaId);
  // 10/12/2026: sino de avisos (bolinha vermelha até o cliente fazer; popup quando chega algo novo)
  const sino = <SinoAvisos avisos={await avisosDoCliente(banco, c.clinicaId)} />;
  const plano = <CartaoPlano plano={ehTeste(cfg?.plano) ? nomeDoPlano(cfg?.plano, teste?.dias ?? (await lerDiasTestePadrao(banco))) : cfg?.plano} teste={teste ? situacaoTeste(teste).texto : undefined} />;
  return (
    <div data-estilo={estilo} className="syn-fundo min-h-dvh text-tinta">
      {/* o que muda no admin aparece aqui sozinho */}
      <AtualizarSozinho segundos={30} />
      <MenuCelular logo={<LogoSyn tamanho="text-[26px]" />} rodape={plano} bloqueados={bloqueados} formulario={formulario} sino={sino} reservas={reservas} catalogos={catalogos} cardapio={cardapio} />
      <div className="mx-auto flex max-w-[1440px] gap-0 lg:gap-6 lg:p-5">
        <aside className="sticky top-5 hidden h-[calc(100dvh-2.5rem)] w-[210px] shrink-0 flex-col gap-8 overflow-y-auto rounded-[22px] border border-linha bg-superficie px-3 py-6 shadow-[0_10px_30px_-22px_rgb(0_0_0/0.35)] lg:flex">
          <div className="flex items-center justify-between gap-2 pl-3">
            <Link href="/">
              <LogoSyn />
            </Link>
            {sino}
          </div>
          <ItensMenu bloqueados={bloqueados} formulario={formulario} reservas={reservas} catalogos={catalogos} cardapio={cardapio} />
          <div className="mt-auto px-1">{plano}</div>
        </aside>
        {/* relative: textos só para leitor de tela (sr-only) ficam presos aqui; sem isso esticavam a página e ela rolava no vazio (28/12/2026) */}
        <main className="relative min-w-0 flex-1 px-4 py-5 sm:px-6 lg:flex lg:h-[calc(100dvh-2.5rem)] lg:flex-col lg:overflow-y-auto lg:px-6 lg:py-2">
          {c.admin && (
            <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-azul/50 bg-azul/15 px-4 py-2.5 text-sm text-azul-suave">
              <ShieldCheck aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                Modo administrador: você está vendo o painel de <b className="text-tinta">{c.clinicaNome}</b>.
              </span>
              <Link href="/escolher" className="inline-flex items-center gap-1.5 rounded-full border border-azul px-3 py-1 text-xs font-semibold text-tinta hover:bg-marca hover:text-white">
                <ArrowLeftRight className="size-3.5" /> Trocar cliente
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
