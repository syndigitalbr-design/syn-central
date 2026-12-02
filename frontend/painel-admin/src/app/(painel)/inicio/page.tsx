import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { ArrowUpRight, Bot, Building2, Check, Headset, MessageCircle } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { QuadroGastoIa } from "@/components/gasto-ia";
import { resumoGastoIa, usd } from "@/lib/gasto-ia";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { alertas, enderecoConversas, numerosDoDia, type Urgencia } from "@/lib/inicio";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { FaixaSaude, FaixaSaudeCarregando } from "./saude";
import { Relogio, Saudacao } from "./saudacao";
import { horaBrasilia } from "@/lib/hora";
import { FaixaBoasVindas } from "./faixa";
import { NOMES_META, NOMES_PERIODO_META, resumoMetas } from "@/lib/crm-metas";
import { fraseDoDia } from "@/lib/frase-do-dia";
import { and, count, gte, inArray } from "drizzle-orm";
import { admins as tabelaAdmins, crmContatos } from "@/db/schema";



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
  const [numeros, pendencias, conversasHref, gasto, metas] = await Promise.all([
    numerosDoDia(banco, agora),
    alertas(banco, { agora, acessoProtegido: protegido }),
    enderecoConversas(banco),
    resumoGastoIa(banco, { agora }),
    resumoMetas(banco, agora).catch(() => []),
  ]);

  const primeiroNome = admin.nome.trim().split(/\s+/)[0];
  // frase do dia (02/12/2026): aniversário, feriado, meta de hoje, conversão do mês ou motivação
  const inicioMes = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1) + 3 * 3600_000);
  const [aniversarios, decididos] = await Promise.all([
    banco.select({ nome: tabelaAdmins.nome, diaMes: tabelaAdmins.aniversario }).from(tabelaAdmins),
    banco
      .select({ etapa: crmContatos.etapa, n: count() })
      .from(crmContatos)
      .where(and(inArray(crmContatos.etapa, ["fechado", "perdido"]), gte(crmContatos.atualizadoEm, inicioMes)))
      .groupBy(crmContatos.etapa),
  ]);
  const frase = fraseDoDia({
    agora,
    aniversarios,
    metasHoje: metas.filter((m) => m.periodo === "dia").map((m) => ({ nome: NOMES_META[m.tipo], falta: m.alvo - m.feito })),
    fechadosMes: Number(decididos.find((x) => x.etapa === "fechado")?.n ?? 0),
    perdidosMes: Number(decididos.find((x) => x.etapa === "perdido")?.n ?? 0),
  });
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

      {/* boas-vindas: fundo muda com a hora e com o clima (sol, estrelas, nuvens, chuva) */}
      <FaixaBoasVindas hora={horaBrasilia(agora)} direita={<Relogio inicio={agora.toISOString()} />}>
          <Avatar nome={admin.nome} foto={admin.fotoUrl} tamanho="size-16 sm:size-24 text-3xl sm:text-4xl" />
          <div className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:row-start-auto sm:flex-1">
            <Saudacao nome={primeiroNome} inicio={agora.toISOString()} />
            <p className="mt-1 text-sm font-bold text-tinta-suave">{frase}</p>
            <p className="mt-2 text-base text-tinta-suave sm:text-lg">
              {esperando
                ? `${numeros.humanosEsperando === 1 ? "Tem 1 pessoa esperando" : `Tem ${numeros.humanosEsperando} pessoas esperando`} um humano. Bora lá?`
                : pendencias.length
                  ? `Tudo rodando. ${pendencias.length === 1 ? "Só 1 coisa" : `${pendencias.length} coisas`} para olhar quando der.`
                  : "Tudo rodando e em dia. Bom trabalho! 🎉"}{" "}
              {gasto.respostasHoje > 0 && `A IA já respondeu ${gasto.respostasHoje.toLocaleString("pt-BR")} ${gasto.respostasHoje === 1 ? "vez" : "vezes"} hoje (${usd(gasto.hojeMicro)}).`}
            </p>
          </div>
      </FaixaBoasVindas>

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

      {/* metas da equipe (hoje e semana): o completo fica em Operação → Metas */}
      {metas.length > 0 && (
        <Painel
          faixa="amarelo"
          titulo="Metas da equipe"
          acoes={
            <Link href="/operacao/metas" className="text-sm font-bold underline">
              Ver tudo
            </Link>
          }
        >
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {metas.map((m) => {
              const bateu = m.feito >= m.alvo;
              return (
                <li key={m.id}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-bold">
                      {NOMES_META[m.tipo]} <span className="font-normal text-tinta-suave">{NOMES_PERIODO_META[m.periodo]}</span>
                    </span>
                    <span className="tabular-nums">
                      <b>{m.feito}</b> / {m.alvo} {bateu && <span className="font-bold text-ok">✓</span>}
                    </span>
                  </div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2">
                    <div className={`h-full ${bateu ? "bg-ok" : "bg-acao"}`} style={{ width: `${Math.min(100, Math.round((m.feito / m.alvo) * 100))}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Painel>
      )}

      {/* IA: o que gastou e quanto falta, de bater o olho */}
      <Painel
        faixa="verde"
        titulo="IA neste mês"
        descricao="Todos os clientes juntos, ao vivo. O limite é a soma dos limites de cada cliente (se algum não tem limite, aparece “sem limite”)."
        acoes={<Bot aria-hidden className="size-6 text-tinta-suave" />}
      >
        <QuadroGastoIa g={gasto} />
      </Painel>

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
