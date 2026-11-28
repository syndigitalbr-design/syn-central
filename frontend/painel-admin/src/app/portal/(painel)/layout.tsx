import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { mostrarBoasVindas } from "@/lib/cliente/recursos";
import { ArrowLeftRight, ArrowRight, Crown, ShieldCheck } from "lucide-react";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { estiloCliente } from "@/lib/estilo";
import { NOME_PAINEL, nivelDoPlano, temAcesso } from "@/lib/cliente/planos";
import { ItensMenu, MenuCelular } from "./menu";
import { LogoSyn } from "./ui";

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
  const bloqueados = temAcesso(cfg?.plano, "crm") ? [] : ["/crm"];
  // rodapé do menu: cartão do plano (o tema fica só em Configurações)
  const plano = (
    <div className="rounded-2xl border border-linha bg-superficie-2 p-4">
      <p className="text-xs text-tinta-suave">Plano Atual</p>
      <p className="mt-1 flex items-center justify-between gap-2 text-[15px] font-semibold text-tinta">
        {cfg?.plano?.trim() || "Não definido"}
        <Crown aria-hidden className="size-4 text-[#f5b301]" />
      </p>
      {cfg?.plano?.trim() && <p className="mt-0.5 text-[11.5px] text-tinta-suave">{NOME_PAINEL[nivelDoPlano(cfg.plano)]}</p>}
      <Link href="/configuracoes?aba=plano" className="mt-3 flex items-center justify-center gap-2 rounded-full border border-linha-forte px-3 py-1.5 text-xs text-tinta-media transition hover:border-[#3b82f6] hover:text-azul">
        Ver detalhes <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
  return (
    <div data-estilo={estilo} className="syn-fundo min-h-dvh text-tinta">
      {/* o que muda no admin aparece aqui sozinho */}
      <AtualizarSozinho segundos={30} />
      <MenuCelular logo={<LogoSyn tamanho="text-[26px]" />} rodape={plano} bloqueados={bloqueados} />
      <div className="mx-auto flex max-w-[1440px] gap-0 lg:gap-6 lg:p-5">
        <aside className="sticky top-5 hidden h-[calc(100dvh-2.5rem)] w-[210px] shrink-0 flex-col gap-8 rounded-[22px] border border-linha bg-superficie px-3 py-6 shadow-[0_10px_30px_-22px_rgb(0_0_0/0.35)] lg:flex">
          <Link href="/" className="px-3">
            <LogoSyn />
          </Link>
          <ItensMenu bloqueados={bloqueados} />
          <div className="mt-auto px-1">{plano}</div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:rounded-[22px] lg:border lg:border-linha lg:bg-moldura lg:p-7">
          {c.admin && (
            <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#3b82f6]/50 bg-[#1d4ed8]/15 px-4 py-2.5 text-sm text-azul-suave">
              <ShieldCheck aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                Modo administrador: você está vendo o painel de <b className="text-tinta">{c.clinicaNome}</b>.
              </span>
              <Link href="/escolher" className="inline-flex items-center gap-1.5 rounded-full border border-[#3b82f6] px-3 py-1 text-xs font-semibold text-tinta hover:bg-[#2563eb] hover:text-white">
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
