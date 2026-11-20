import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { ArrowUpRight, Building2, Check, Headset, MessageCircle } from "lucide-react";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { alertas, enderecoConversas, numerosDoDia, type Urgencia } from "@/lib/inicio";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { FaixaSaude, FaixaSaudeCarregando } from "./saude";

const FUSO = "America/Sao_Paulo";

function saudacao(agora: Date) {
  const hora = Number(agora.toLocaleString("pt-BR", { timeZone: FUSO, hour: "2-digit", hour12: false }));
  return hora < 5 ? "Boa noite" : hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
}

/** No servidor dá para saber se a Cloudflare Access está na frente; no PC, não (null). */
async function acessoProtegido(): Promise<boolean | null> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return null;
  return h.has("cf-access-jwt-assertion");
}

const ESTILO_URGENCIA: Record<Urgencia, { faixa: string; nome: string }> = {
  1: { faixa: "border-l-falha", nome: "Agora" },
  2: { faixa: "border-l-atencao", nome: "Hoje" },
  3: { faixa: "border-l-[#9d8cf0]", nome: "Quando der" },
};


/**
 * Início enxuto (item C da lista A–L): três números grandes do dia e o que precisa de alguém.
 * Os números vêm direto de mensagens e conversas; sem dado, aparece 0 (nunca quebra a tela).
 */
export default async function Inicio() {
  const admin = await exigirAdmin();
  const agora = new Date();
  const [banco, protegido] = await Promise.all([db(), acessoProtegido()]);
  const [numeros, pendencias, conversasHref] = await Promise.all([
    numerosDoDia(banco, agora),
    alertas(banco, { agora, acessoProtegido: protegido }),
    enderecoConversas(banco),
  ]);

  const primeiroNome = admin.nome.trim().split(/\s+/)[0];
  const data = agora.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" });
  const esperando = numeros.humanosEsperando > 0;
  // o pedido de humano mais urgente (se houver) é para onde o cartão leva
  const primeiroPedido = pendencias.find((p) => p.id.startsWith("humano-"));

  const cartoes = [
    {
      nome: "Mensagens hoje",
      valor: numeros.mensagensHoje,
      extra: numeros.mensagensControleHoje ? `recebidas pelos clientes · + ${numeros.mensagensControleHoje.toLocaleString("pt-BR")} no Controle` : "recebidas pelos clientes",
      Icone: MessageCircle,
      href: conversasHref,
      cor: "bg-secundaria",
    },
    {
      nome: "Pedidos de humano",
      valor: numeros.humanosEsperando,
      extra: esperando ? "esperando resposta agora" : "ninguém esperando",
      Icone: Headset,
      href: primeiroPedido?.href ?? conversasHref,
      cor: esperando ? "bg-falha text-white" : "bg-[#9d8cf0]",
      alerta: esperando,
    },
    {
      nome: "Clientes ativos",
      valor: numeros.clinicasAtivas,
      extra: "atendendo pela SYN",
      Icone: Building2,
      href: "/clinicas",
      cor: "bg-acao",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <AtualizarSozinho segundos={30} />

      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-2xl font-extrabold">
          {saudacao(agora)}, {primeiroNome}!
        </h1>
        <p className="text-sm text-tinta-suave first-letter:uppercase">{data}</p>
      </header>

      {/* três números grandes do dia */}
      <div className="grid gap-3 sm:grid-cols-3">
        {cartoes.map(({ nome, valor, extra, Icone, href, cor, alerta }) => (
          <Link key={nome} href={href} className={`cartao group flex flex-col gap-2 p-5 transition-transform hover:-translate-y-0.5 ${alerta ? "border-falha" : ""}`}>
            <span aria-hidden className={`grid size-11 place-items-center rounded-full border-2 border-contorno text-[#211d3a] ${cor}`}>
              <Icone className="size-6" strokeWidth={2.5} />
            </span>
            <span className={`font-titulo text-5xl leading-none font-extrabold tabular-nums ${alerta ? "text-falha" : ""}`}>
              {valor.toLocaleString("pt-BR")}
            </span>
            <span>
              <span className="block text-lg font-extrabold">{nome}</span>
              <span className="block text-sm text-tinta-suave">{extra}</span>
            </span>
          </Link>
        ))}
      </div>

      {/* precisa de você */}
      <Painel
        faixa="amarelo"
        titulo="Precisa de você"
        descricao={pendencias.length ? "O mais urgente primeiro. Clique para ir direto onde resolve." : undefined}
        acoes={
          pendencias.length > 0 && (
            <span className="rounded-full border-2 border-contorno bg-falha px-2 text-sm font-extrabold text-white tabular-nums">
              {pendencias.length}
            </span>
          )
        }
      >
        {pendencias.length === 0 ? (
          <p className="flex items-center gap-2 py-3 text-lg font-extrabold">
            <span aria-hidden className="grid size-8 place-items-center rounded-full border-2 border-contorno bg-ok text-[#211d3a]">
              <Check className="size-5" strokeWidth={3} />
            </span>
            Tudo em dia ✅
          </p>
        ) : (
          <ul className="space-y-2">
            {pendencias.map((a) => {
              const estilo = ESTILO_URGENCIA[a.urgencia];
              const externo = a.href.startsWith("http");
              return (
                <li key={a.id}>
                  <Link
                    href={a.href}
                    {...(externo ? { target: "_blank", rel: "noreferrer" } : {})}
                    className={`item-lista flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-2 border-l-[6px] border-contorno bg-superficie px-3 py-2 ${estilo.faixa}`}
                  >
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-bold">
                        <span className="sr-only">{estilo.nome}: </span>
                        {a.titulo}
                      </p>
                      <p className="text-sm text-tinta-suave">{a.detalhe}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-contorno bg-acao px-3 py-1 text-sm font-extrabold text-acao-texto">
                      {a.acao}
                      {externo && <ArrowUpRight aria-hidden className="size-4" />}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Painel>

      {/* saúde do sistema: faixa fina, carrega por último sem segurar o resto */}
      <Suspense fallback={<FaixaSaudeCarregando />}>
        <FaixaSaude />
      </Suspense>
    </div>
  );
}
