import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import {
  ArrowUpRight,
  Building2,
  Check,
  CircleDollarSign,
  Headset,
  MessageCircle,
  MessagesSquare,
  Plus,
  UserPlus,
  Workflow,
} from "lucide-react";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { haQuanto } from "@/lib/formato";
import {
  alertas,
  enderecoConversas,
  numerosDoDia,
  progressoImplantacao,
  ultimasAtividades,
  type Urgencia,
} from "@/lib/inicio";
import { nomeStatus } from "@/lib/rotulos";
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

const COR_TIPO = { criou: "bg-ok", apagou: "bg-falha", alterou: "bg-atencao" } as const;

export default async function Inicio() {
  const admin = await exigirAdmin();
  const agora = new Date();
  const [banco, protegido] = await Promise.all([db(), acessoProtegido()]);
  const [numeros, pendencias, atividades, implantacao, conversasHref] = await Promise.all([
    numerosDoDia(banco, agora),
    alertas(banco, { agora, acessoProtegido: protegido }),
    ultimasAtividades(banco, 10),
    progressoImplantacao(banco),
    enderecoConversas(banco),
  ]);

  const primeiroNome = admin.nome.trim().split(/\s+/)[0];
  const data = agora.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" });

  const cartoes = [
    { nome: "Mensagens hoje", valor: numeros.mensagensHoje, Icone: MessageCircle, faixa: "border-t-secundaria" },
    { nome: "Leads novos", valor: numeros.leadsHoje, Icone: UserPlus, faixa: "border-t-acao" },
    {
      nome: "Pedidos de humano",
      valor: numeros.humanosPendentes,
      Icone: Headset,
      faixa: numeros.humanosPendentes > 0 ? "border-t-falha" : "border-t-[#9d8cf0]",
      destaque: numeros.humanosPendentes > 0,
    },
    { nome: "Clínicas ativas", valor: numeros.clinicasAtivas, Icone: Building2, faixa: "border-t-secundaria" },
  ];

  const atalhos = [
    { href: "/clinicas/nova", texto: "Nova clínica", Icone: Plus, cor: "bg-acao" },
    { href: conversasHref, texto: "Conversas", Icone: MessagesSquare, cor: "bg-secundaria" },
    { href: "/dashboard/lancamentos", texto: "Lançar receita/despesa", Icone: CircleDollarSign, cor: "bg-[#9d8cf0]" },
    { href: "https://n8n.syngroup.online", texto: "Abrir n8n", Icone: Workflow, cor: "bg-acao", fora: true },
  ];

  return (
    <div className="space-y-4">
      <AtualizarSozinho segundos={30} />

      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-2xl font-extrabold">
          {saudacao(agora)}, {primeiroNome}!
        </h1>
        <p className="text-sm text-tinta-suave first-letter:uppercase">{data}</p>
      </header>

      {/* números do dia */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {cartoes.map(({ nome, valor, Icone, faixa, destaque }) => (
          <div key={nome} className={`cartao flex items-center gap-3 border-t-[6px] p-3 ${faixa}`}>
            <span
              aria-hidden
              className={`hidden size-10 shrink-0 place-items-center rounded-full border-2 border-contorno sm:grid ${destaque ? "bg-falha text-white" : "bg-superficie-2"}`}
            >
              <Icone className="size-5" strokeWidth={2.5} />
            </span>
            <div className="min-w-0">
              <p className={`font-titulo text-2xl leading-tight font-extrabold tabular-nums sm:text-3xl ${destaque ? "text-falha" : ""}`}>
                {valor.toLocaleString("pt-BR")}
              </p>
              <p className="text-sm font-bold text-tinta-suave">{nome}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        {/* precisa de você */}
        <Painel
          faixa="amarelo"
          titulo="Precisa de você"
          descricao="O mais urgente primeiro. Clique para ir direto onde resolve."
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

        <div className="space-y-4">
          {/* saúde do sistema: carrega por último, sem segurar o resto da tela */}
          <Suspense fallback={<FaixaSaudeCarregando />}>
            <FaixaSaude />
          </Suspense>

          {/* atalhos */}
          <nav aria-label="Atalhos" className="grid grid-cols-2 gap-2">
            {atalhos.map(({ href, texto, Icone, cor, fora }) => (
              <Link
                key={texto}
                href={href}
                {...(fora ? { target: "_blank", rel: "noreferrer" } : {})}
                className="cartao flex items-center gap-2 px-3 py-2.5 text-sm font-extrabold transition-transform hover:-translate-y-0.5"
              >
                <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full border-2 border-contorno text-[#211d3a] ${cor}`}>
                  <Icone className="size-4" strokeWidth={2.75} />
                </span>
                <span className="min-w-0 leading-tight">{texto}</span>
                {fora && <ArrowUpRight aria-hidden className="ml-auto size-4 shrink-0 text-tinta-suave" />}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        {/* últimas atividades */}
        <Painel
          faixa="verde"
          titulo="Últimas atividades"
          acoes={
            <Link href="/auditoria" className="text-sm font-bold text-tinta-suave hover:text-tinta">
              Ver tudo
            </Link>
          }
        >
          {atividades.length === 0 ? (
            <p className="text-tinta-suave">Nada feito no painel ainda.</p>
          ) : (
            <ul className="space-y-2">
              {atividades.map((a) => (
                <li key={a.id} className="flex items-start gap-2 text-[15px]">
                  <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-contorno ${COR_TIPO[a.tipo]}`} />
                  <p className="min-w-0 flex-1">
                    <strong>{a.quem}</strong> {a.frase}
                  </p>
                  <time dateTime={a.quando.toISOString()} className="shrink-0 text-xs text-tinta-suave tabular-nums">
                    {haQuanto(a.quando, agora)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Painel>

        {/* implantação */}
        <Painel faixa="roxo" titulo="Implantação das clínicas" descricao="O que falta para cada clínica atender sozinha.">
          {implantacao.length === 0 ? (
            <p className="text-tinta-suave">
              Nenhuma clínica em implantação ou ativa.{" "}
              <Link href="/clinicas/nova" className="font-bold underline-offset-4 hover:underline">
                Cadastrar a primeira
              </Link>
            </p>
          ) : (
            <ul className="divide-y-2 divide-dashed divide-linha">
              {implantacao.map((c) => {
                const feitos = c.passos.filter((p) => p.feito).length;
                const pronta = feitos === c.passos.length;
                return (
                  <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <Link href={`/clinicas/${c.id}`} className="min-w-0 truncate font-bold hover:underline">
                        {c.nome}
                      </Link>
                      <span className="shrink-0 text-xs font-bold text-tinta-suave tabular-nums">
                        {pronta ? "Pronta" : `${feitos} de ${c.passos.length}`} · {nomeStatus(c.status).toLowerCase()}
                      </span>
                    </div>
                    <div
                      className="mb-2 h-2 overflow-hidden rounded-full border border-contorno bg-superficie-2"
                      role="progressbar"
                      aria-label={`Implantação de ${c.nome}`}
                      aria-valuemin={0}
                      aria-valuemax={c.passos.length}
                      aria-valuenow={feitos}
                    >
                      <div className={`h-full ${pronta ? "bg-ok" : "bg-acao"}`} style={{ width: `${(feitos / c.passos.length) * 100}%` }} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {c.passos.map((p) => (
                        <Link
                          key={p.nome}
                          href={p.href}
                          className={`inline-flex items-center gap-1 rounded-full border-2 px-2 text-xs font-bold ${
                            p.feito ? "border-contorno bg-ok/25" : "border-dashed border-linha-forte text-tinta-suave hover:border-contorno hover:text-tinta"
                          }`}
                        >
                          {p.feito ? <Check aria-hidden className="size-3" strokeWidth={3.5} /> : <span aria-hidden>○</span>}
                          {p.nome}
                          <span className="sr-only">{p.feito ? ": feito" : ": falta"}</span>
                        </Link>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Painel>
      </div>
    </div>
  );
}
