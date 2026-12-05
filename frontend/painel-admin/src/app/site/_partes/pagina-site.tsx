import type { CSSProperties } from "react";
import {
  BadgePercent,
  BellRing,
  CalendarCheck,
  Check,
  ArrowRight,
  Phone,
  Clock,
  Crown,
  Gem,
  Gift,
  Cpu,
  Gauge,
  Handshake,
  Hourglass,
  MessageCircleMore,
  PhoneMissed,
  Repeat2,
  Rocket,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  UsersRound,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import {
  CONTATO,
  EMPRESA,
  INDIQUE,
  linkWhatsapp,
  MENSAGENS,
  NAVEGACAO,
  PLANOS,
  TESTE_GRATIS,
  type Plano,
} from "@/lib/site/conteudo";
import type { Nicho } from "@/lib/site/nichos";
import { Cabecalho } from "./cabecalho";
import {
  Botao,
  IconeInstagram,
  IconeWhats,
  Logo,
  TituloSecao,
} from "./comum";
import { ConversaHero } from "./conversa-hero";
import { Demonstracao } from "./demonstracao";
import { EmailProtegido } from "./email-protegido";
import { FormularioContato } from "./formulario-contato";

/** Embaralha o e-mail no servidor (o navegador desembaralha em EmailProtegido). */
const embaralharEmail = (email: string) =>
  Buffer.from(email).toString("base64").split("").reverse().join("");
import { Perguntas } from "./perguntas";
import { AtivarRevelar } from "./revelar";
import { ConfeteElite } from "./confete";
import { TrilhoPlanos } from "./trilho-planos";
import {
  CenaAgenda,
  CenaFollowup,
  CenaIa,
  CenaMensagem,
  CenaResposta,
} from "./cenas";
import { PassoAPasso } from "./passo-a-passo";
import { RespostasComCursor } from "./respostas-cursor";

/**
 * SITE DE VENDAS DA SYN (syngroup.online). Textos e dados editáveis: src/lib/site/conteudo.ts.
 * Visual: branco, azul da marca e o canto cortado em diagonal (das pontas da logo) só nas peças-chave.
 */
const caixa = "mx-auto w-full max-w-6xl px-5 sm:px-8";
/** Caixa mais larga, só para os planos: cartões largos, com cada recurso numa linha só. */
const caixaLarga = "mx-auto w-full max-w-[86rem] px-5 sm:px-8 lg:px-5";
const secao = "scroll-mt-16 py-20 sm:py-28";

const PROBLEMAS = [
  {
    icone: Hourglass,
    titulo: "Clientes esperando",
    texto:
      "A mensagem chega fora do horário ou no meio do movimento, e a resposta demora horas.",
  },
  {
    icone: PhoneMissed,
    titulo: "Vendas que escapam",
    texto:
      "Quem não recebe resposta logo procura outra empresa. A oportunidade vai embora sem aviso.",
  },
  {
    icone: Repeat2,
    titulo: "Equipe sobrecarregada",
    texto:
      "As mesmas perguntas, todos os dias, tomam o tempo de quem deveria estar vendendo e atendendo.",
  },
];

const RESPOSTAS = [
  "Resposta na hora, a qualquer hora do dia ou da noite.",
  "Cada cliente que chama é atendido, sem ficar no vácuo.",
  "As perguntas repetidas são respondidas pela IA, e a sua equipe cuida do resto.",
];

const BENEFICIOS = [
  {
    icone: Clock,
    titulo: "Disponível 24 horas",
    texto:
      "Seus clientes recebem resposta de madrugada, no fim de semana e no feriado.",
  },
  {
    icone: Zap,
    titulo: "Respostas rápidas e inteligentes",
    texto:
      "A IA entende a pergunta e responde em segundos, com as informações da sua empresa.",
  },
  {
    icone: Handshake,
    titulo: "Atendimento humanizado",
    texto:
      "Conversa natural, no tom da sua marca, para o cliente se sentir bem atendido.",
  },
  {
    icone: Workflow,
    titulo: "Tarefas repetitivas no automático",
    texto:
      "Horário, endereço, serviços e valores: o que se repete todo dia é respondido sozinho.",
  },
  {
    icone: Gauge,
    titulo: "Mais eficiência",
    texto:
      "Menos espera e um atendimento organizado, mesmo nos horários de maior movimento.",
  },
  {
    icone: UsersRound,
    titulo: "Mais tempo para a sua equipe",
    texto:
      "Sua equipe fica livre para o que precisa de uma pessoa: vender, atender e resolver.",
  },
];

const VALORES = [
  {
    icone: Sparkles,
    nome: "Inovação",
    texto:
      "Usamos o que há de mais atual em inteligência artificial a favor do atendimento.",
  },
  {
    icone: Target,
    nome: "Comprometimento",
    texto:
      "Cada empresa tem um atendimento pensado para o jeito dela de trabalhar.",
  },
  {
    icone: Cpu,
    nome: "Tecnologia",
    texto:
      "Uma plataforma própria, feita para conversar pelo WhatsApp com naturalidade.",
  },
  {
    icone: Gauge,
    nome: "Eficiência",
    texto:
      "Menos espera para o cliente e menos trabalho repetido para a equipe.",
  },
  {
    icone: TrendingUp,
    nome: "Evolução constante",
    texto:
      "A SYN não para de evoluir: ganha melhorias o tempo todo, com base no que os nossos clientes precisam.",
  },
];

/** A página do site: a principal (sem `nicho`) ou a de um nicho (/contabilidade, /clinicas…, 04/12/2026). */
export function PaginaSite({ nicho }: { nicho?: Nicho } = {}) {
  const whatsGeral = linkWhatsapp(MENSAGENS.geral);
  const ano = new Date().getFullYear();
  const problemas = nicho?.dores ?? PROBLEMAS;

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only z-[60] rounded-lg bg-site-azul px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>
      <Cabecalho />
      <AtivarRevelar />
      {/* planos: para um pouco abaixo do começo da seção, sem o vão branco em cima do título */}
      {/* 01/12/2026: as paradas entre seções viraram encaixe nativo do navegador (site.css, "Encaixe entre seções"); a transição por JS dava trancos na rolagem rápida */}
      {/* véu que deixa o site levemente borrado quando o mouse está num problema (só computador) */}
      <div aria-hidden className="veu-foco" />

      <main id="conteudo">
        {/* ───────── HERO ───────── */}
        <section
          id="inicio"
          aria-labelledby="titulo-hero"
          className="relative scroll-mt-16 overflow-hidden pt-24 pb-20 sm:pt-28 sm:pb-24 lg:flex lg:h-[100svh] lg:min-h-[600px] lg:items-center lg:pt-[4.5rem] lg:pb-2"
        >
          {/* a diagonal do N da logo, bem clara, atrás da cena */}
          <svg
            aria-hidden
            viewBox="0 0 600 700"
            preserveAspectRatio="none"
            className="pointer-events-none absolute top-0 -right-40 h-full w-[640px] max-lg:opacity-60 sm:-right-24 lg:right-0"
          >
            <path d="M120 0H330L600 470V700H520L120 0Z" fill="#edf2fe" />
          </svg>
          {/* 05/12/2026 ("aproveita o lado direito"): o texto fica alinhado com a logo e a coluna do
              celular vai até a beirada direita da tela, com os cartões do que a IA faz ao redor */}
          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-16 px-5 sm:px-8 lg:max-w-none lg:grid-cols-[minmax(0,34rem)_1fr] lg:gap-8 lg:pr-[3vw] lg:pl-[max(2rem,calc((100vw-72rem)/2+2rem))]">
            <div>
              <p className="text-[12.5px] font-semibold tracking-[0.14em] text-site-azul">
                INTELIGÊNCIA ARTIFICIAL PARA EMPRESAS
              </p>
              <h1
                id="titulo-hero"
                className="mt-4 text-[40px] font-semibold text-site-marinho sm:text-[54px] lg:text-[clamp(40px,7.6svh,84px)]"
              >
                <span className="block">Seu cliente não espera.</span>{" "}
                <span className="block">Sua IA também não.</span>
              </h1>
              {/* 04/12/2026: o subtítulo diz o que a IA faz, sem rodeio */}
              <p className="mt-6 max-w-[34rem] text-[17.5px] leading-relaxed text-site-texto sm:text-[19px] lg:mt-[2.5svh] lg:max-w-[40rem] lg:text-[clamp(17px,2.1svh,23px)]">
                {nicho?.subtitulo ??
                  "Sua IA responde os clientes no WhatsApp em segundos, de dia, de noite e no fim de semana, e já marca o horário sozinha."}
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row lg:mt-[4svh]">
                <Botao href="#contato" contato="teste" className="botao-neon">
                  <Gift className="size-5" strokeWidth={2} aria-hidden />{" "}
                  Testar grátis {TESTE_GRATIS.dias} dias
                </Botao>
                <Botao
                  href="#demonstracao"
                  variante="secundario"
                  className="botao-neon-sec"
                >
                  Ver a IA respondendo
                </Botao>
              </div>
              {TESTE_GRATIS.ativo && (
                <a
                  href="#contato"
                  data-contato="teste"
                  className="teste-gratis-link group mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14.5px] font-semibold text-[#0b7a43]"
                >
                  <Gift
                    className="size-4.5 shrink-0"
                    strokeWidth={2}
                    aria-hidden
                  />
                  {TESTE_GRATIS.titulo}: veja a IA atendendo seus clientes sem
                  pagar nada
                  <ArrowRight
                    className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </a>
              )}
            </div>
            <div className="relative lg:flex lg:items-center lg:justify-center lg:gap-6 2xl:gap-10">
              <div className="lg:w-[clamp(360px,44svh,520px)] lg:flex-none">
                <ConversaHero
                  conversas={nicho ? [nicho.conversaHero] : undefined}
                />
              </div>
              {/* o que a IA faz, numa coluna ao lado do celular (só no computador; sem números inventados) */}
              <ul aria-label="O que a IA faz" className="hidden w-[12.5rem] flex-none flex-col gap-4 xl:flex 2xl:w-[17rem] 2xl:gap-5">
                {[
                  { icone: Zap, titulo: "Responde em segundos", texto: "de dia, de noite e no fim de semana", cor: "#f59e0b" },
                  { icone: CalendarCheck, titulo: "Marca o horário", texto: "direto no Google Agenda", cor: "#1a5df0" },
                  { icone: BellRing, titulo: "Retoma a conversa", texto: "com quem parou de responder", cor: "#8b5cf6" },
                  { icone: UsersRound, titulo: "Chama a sua equipe", texto: "quando precisa de uma pessoa", cor: "#16a34a" },
                ].map((c, i) => (
                  <li
                    key={c.titulo}
                    className={`flex items-center gap-3 rounded-2xl border border-site-linha bg-white px-4 py-3.5 shadow-[0_18px_40px_-22px_rgb(11_20_26/0.35)] 2xl:px-5 2xl:py-4 ${i % 2 ? "xl:translate-x-4" : ""}`}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl 2xl:size-12" style={{ background: `${c.cor}1a`, color: c.cor }}>
                      <c.icone className="size-5 2xl:size-6" strokeWidth={2} aria-hidden />
                    </span>
                    <span className="leading-tight">
                      <span className="block text-[14.5px] font-semibold text-site-marinho 2xl:text-[16px]">{c.titulo}</span>
                      <span className="mt-0.5 block text-[12.5px] text-site-texto 2xl:text-[13.5px]">{c.texto}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ───────── PROBLEMA E SOLUÇÃO ───────── */}
        <section
          id="solucoes"
          aria-labelledby="titulo-problema"
          className={`${secao} border-t border-site-linha`}
        >
          <div className={caixa}>
            <div className="revelar">
              <TituloSecao
                id="titulo-problema"
                titulo="Seu atendimento está acompanhando o ritmo dos seus clientes?"
              />
            </div>
            <ul className="mt-12 grid gap-4 md:grid-cols-3 md:gap-6">
              {problemas.map(({ icone: Icone, titulo, texto }, i) => (
                <li
                  key={titulo}
                  className="revelar problema borda-viva borda-vermelha rounded-2xl border border-site-linha bg-white p-6 sm:p-7"
                  style={{ transitionDelay: `${i * 70}ms` }}
                >
                  <Icone className="size-6 text-[#d1495b]" strokeWidth={1.8} />
                  <h3 className="mt-5 text-[19px] font-semibold text-site-marinho">
                    {titulo}
                  </h3>
                  <p className="mt-2 text-[15.5px] leading-relaxed text-site-texto">
                    {texto}
                  </p>
                </li>
              ))}
            </ul>

            {/* a resposta da SYN */}
            <div className="revelar corte mt-10 rounded-[28px] bg-site-fundo p-7 [--corte:40px] sm:mt-14 sm:p-12 lg:p-14">
              <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
                <div>
                  <Logo className="h-5 w-auto" />
                  <h2 className="mt-6 text-[26px] font-semibold text-site-marinho sm:text-[34px]">
                    A tecnologia trabalha enquanto você cuida do seu negócio.
                  </h2>
                  <p className="mt-4 text-[17px] leading-relaxed text-site-texto">
                    A IA da SYN atende pelo WhatsApp da sua empresa. Ela entende
                    o que o cliente escreveu, responde com as informações do seu
                    negócio e mantém a conversa andando, de dia, de noite e no
                    fim de semana.{" "}
                    <span className="frase-viva">
                      Quando o assunto pede uma pessoa, a sua equipe assume.
                    </span>
                  </p>
                </div>
                <RespostasComCursor itens={RESPOSTAS} />
              </div>
            </div>
          </div>
        </section>

        {/* ───────── BENEFÍCIOS ───────── */}
        <section
          aria-labelledby="titulo-beneficios"
          className={`${secao} pt-0 sm:pt-0`}
        >
          <div className={caixa}>
            <div className="revelar lg:pt-14">
              <TituloSecao
                id="titulo-beneficios"
                titulo="O que muda no seu atendimento"
                texto="Benefícios que aparecem desde a primeira conversa."
              />
            </div>
            <ul className="grade-beneficios mt-12 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:mt-7 lg:grid-cols-3 lg:gap-px lg:overflow-hidden lg:rounded-[24px] lg:border lg:border-site-linha lg:bg-site-linha">
              {BENEFICIOS.map(({ icone: Icone, titulo, texto }) => (
                <li
                  key={titulo}
                  className="revelar borda-viva borda-azul group bg-white p-7 transition-colors hover:bg-[#fafbff] sm:p-8"
                >
                  <span className="grid size-12 place-items-center rounded-xl bg-site-azul-claro text-site-azul transition-transform duration-300 group-hover:-translate-y-0.5">
                    <Icone className="size-6" strokeWidth={1.8} />
                  </span>
                  <h3 className="mt-6 text-[18.5px] font-semibold text-site-marinho">
                    {titulo}
                  </h3>
                  <p className="mt-2 text-[15.5px] leading-relaxed text-site-texto">
                    {texto}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ───────── COMO FUNCIONA ───────── */}
        <section
          id="como-funciona"
          aria-labelledby="titulo-como"
          className="secao-como scroll-mt-0 pt-14 pb-20 sm:pt-16 sm:pb-28"
        >
          <div className={caixa}>
            <div className="revelar">
              <TituloSecao
                claro
                centro
                id="titulo-como"
                titulo="Como funciona"
                texto="Cinco passos, do primeiro “oi” do cliente até o horário marcado. Sem nada técnico do seu lado."
              />
            </div>
            <PassoAPasso
              passos={[
                {
                  titulo: "O cliente chama no WhatsApp",
                  destaques: [
                    "Mesmo número da sua empresa",
                    "Nada novo para o cliente instalar",
                  ],
                  texto:
                    "Ele manda mensagem para o número da sua empresa, como sempre fez. Para ele, nada muda.",
                  cena: <CenaMensagem />,
                },
                {
                  titulo: "A IA entende o pedido",
                  destaques: [
                    "Entende o jeito de cada um escrever",
                    "Usa as informações do seu negócio",
                  ],
                  texto:
                    "A inteligência artificial lê a mensagem, entende o que o cliente quer e busca as informações do seu negócio.",
                  cena: <CenaIa />,
                },
                {
                  titulo: "A resposta chega na hora",
                  destaques: [
                    "Em segundos, 24 horas",
                    "Sua equipe vê tudo no painel",
                  ],
                  texto:
                    "O cliente é atendido em segundos, a qualquer hora. A sua equipe acompanha tudo e entra na conversa quando quiser.",
                  cena: <CenaResposta />,
                },
                {
                  titulo: "A IA marca na sua agenda",
                  destaques: [
                    "Google Agenda",
                    "Agenda do painel SYN",
                    "Lembrete antes do horário",
                  ],
                  texto:
                    "Quando o cliente quer um horário, a IA confere o que está livre e já marca: no Google Agenda da sua empresa ou na agenda do painel da SYN.",
                  cena: <CenaAgenda />,
                },
                {
                  titulo: "A IA retoma a conversa na hora certa",
                  destaques: [
                    "No dia e na hora certos",
                    "Para quando o cliente responde",
                  ],
                  texto:
                    "Se o cliente some, a IA volta a falar com ele no dia e no horário certos, com uma mensagem gentil, para a venda não esfriar.",
                  cena: <CenaFollowup />,
                },
              ]}
            />
          </div>
        </section>

        {/* ───────── SOBRE ───────── */}
        <section
          id="sobre"
          aria-labelledby="titulo-sobre"
          className={`${secao} scroll-mt-0 border-t border-site-linha lg:flex lg:min-h-[100svh] lg:items-center lg:py-10`}
        >
          <div
            className={`${caixa} grid w-full gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-20`}
          >
            <div className="revelar">
              <TituloSecao
                id="titulo-sobre"
                titulo="Mais do que automação. Uma nova forma de atender."
              />
              <div className="mt-6 space-y-4 text-[17px] leading-relaxed text-site-texto">
                <p>
                  A SYN Group é uma empresa de tecnologia que desenvolve
                  soluções inteligentes para transformar a relação entre
                  empresas e os seus clientes.
                </p>
                <p>
                  Acreditamos que atender bem é responder rápido, com clareza e
                  com cuidado. Por isso juntamos inteligência artificial e o
                  canal que as pessoas mais usam, o WhatsApp, para que nenhum
                  cliente fique esperando.
                </p>
              </div>
            </div>
            <ul className="revelar divide-y divide-site-linha border-y border-site-linha">
              {VALORES.map(({ icone: Icone, nome, texto }) => (
                <li key={nome} className="flex gap-5 py-5">
                  <Icone
                    className="mt-0.5 size-6 shrink-0 text-site-azul"
                    strokeWidth={1.8}
                  />
                  <div>
                    <h3 className="text-[17.5px] font-semibold text-site-marinho">
                      {nome}
                    </h3>
                    <p className="mt-1 text-[15.5px] leading-relaxed text-site-texto">
                      {texto}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ───────── DEMONSTRAÇÃO ───────── */}
        <section
          id="demonstracao"
          aria-labelledby="titulo-demonstracao"
          className="secao-simulacao scroll-mt-0 flex min-h-[100svh] items-center py-24 sm:py-28 lg:py-32"
        >
          <div className={`${caixa} revelar w-full`}>
            <div className="area-simulacao relative overflow-hidden rounded-[36px] p-5 sm:p-10 lg:p-8">
              <div className="relative">
                <Demonstracao
                  inicial={nicho?.demo}
                  categoriaInicial={nicho?.categoriaDemo}
                />
              </div>
            </div>
          </div>
        </section>

        {/* ───────── PLANOS ───────── */}
        <section
          id="secao-planos"
          aria-labelledby="titulo-planos"
          className={`${secao} scroll-mt-0`}
        >
          <div className={caixaLarga}>
            <div className="revelar">
              <TituloSecao
                id="titulo-planos"
                centro
                titulo="Planos para cada momento do seu negócio"
                texto="Do pequeno negócio à operação completa."
              />
            </div>
            {/* 03/12/2026: o preço acessível dito de outro jeito, fora dos cartões */}
            <ul className="revelar mx-auto mt-5 flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-2 text-[14.5px] font-medium text-site-marinho">
              {[
                "Melhor custo-benefício do mercado",
                "Atende 24 horas por menos que um funcionário",
              ].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <BadgePercent
                    aria-hidden
                    className="size-4.5 text-[#1e8e3e]"
                    strokeWidth={2.2}
                  />{" "}
                  {t}
                </li>
              ))}
            </ul>
            {/* "Ver planos" e todo link #planos param aqui: só os cartões na tela, sem o título */}
            {TESTE_GRATIS.ativo && (
              <div className="teste-gratis-faixa revelar mx-auto mt-5 flex max-w-3xl flex-col items-center gap-4 rounded-2xl px-5 py-4 text-center sm:flex-row sm:text-left">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#0b7a43]">
                  <Gift className="size-6" strokeWidth={1.9} aria-hidden />
                </span>
                <div className="flex-1">
                  <p className="font-semibold text-white">
                    {TESTE_GRATIS.titulo}
                  </p>
                  <p className="mt-0.5 text-[14.5px] text-[#c7d2fe]">
                    {TESTE_GRATIS.texto}
                  </p>
                </div>
                <Botao
                  href="#contato"
                  contato="teste"
                  variante="whats"
                  className="w-full shrink-0 sm:w-auto"
                >
                  {TESTE_GRATIS.botao}
                </Botao>
              </div>
            )}
            {/* 04/12/2026: uma linha só, no lugar de "Valor com o nosso time" em cada cartão */}
            <p className="revelar mx-auto mt-8 max-w-3xl text-center text-[16px] leading-relaxed font-medium text-site-marinho">
              Os valores são montados com o nosso time, de acordo com o seu
              negócio. Antes de decidir, você testa grátis.
            </p>
            <div id="planos" className="mx-auto mt-8 scroll-mt-10 lg:mt-10 lg:max-w-[1180px]">
              <TrilhoPlanos
                rotulos={PLANOS.filter((p) => p.id !== "personalizado").map(
                  (p) => ({
                    nome: p.nome.replace("SYN ", ""),
                    cor: VISUAL_PLANO[p.id]?.cor ?? "#1a5df0",
                  }),
                )}
                className="planos-trilho wa-sem-barra -mx-5 flex snap-x snap-mandatory items-stretch gap-4 overflow-x-auto px-5 pt-6 pb-8 sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-4 2xl:gap-6 lg:overflow-visible lg:px-0 lg:pt-0 lg:pb-0"
              >
                {PLANOS.filter((p) => p.id !== "personalizado").map((p) => (
                  <CartaoPlano key={p.id} plano={p} />
                ))}
              </TrilhoPlanos>
            </div>

            {/* embaixo dos 3 planos: o PERSONALIZADO (1 coluna) e "Como funciona o valor" (2 colunas) */}
            <div className="mx-auto mt-10 grid items-stretch gap-6 lg:max-w-[1180px] lg:grid-cols-3 lg:gap-4 2xl:gap-6">
              {PLANOS.filter((p) => p.id === "personalizado").map((p) => (
                <CartaoPlano key={p.id} plano={p} como="div" />
              ))}
              {/* Teste grátis em 3 passos (02/12/2026): no lugar do antigo "Como funciona o valor" (preço só com o time) */}
              <div className="quadro-valor revelar flex flex-col justify-center rounded-[24px] p-6 sm:p-8 lg:col-span-2">
                <h3 className="text-center text-[22px] font-semibold text-white">
                  Como funciona o teste grátis
                </h3>
                <p className="mx-auto mt-2 max-w-lg text-center text-[15px] leading-relaxed text-[#c7d2fe]">
                  A melhor forma de conhecer a SYN é ver a IA atendendo os
                  clientes da sua empresa.
                </p>
                <ol className="mt-6 grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      icone: Handshake,
                      titulo: "Você deixa seus dados",
                      texto:
                        "Nome, negócio e WhatsApp. Leva menos de 1 minuto.",
                    },
                    {
                      icone: SlidersHorizontal,
                      titulo: "A gente prepara a sua IA",
                      texto:
                        "O nosso time te chama, entende o seu negócio e configura tudo.",
                    },
                    {
                      icone: Gift,
                      titulo: `${TESTE_GRATIS.dias} dias atendendo`,
                      texto:
                        "A IA atende os seus clientes de verdade. Sem pagar nada e sem compromisso.",
                    },
                  ].map(({ icone: I, titulo, texto }, n) => (
                    <li
                      key={titulo}
                      className="valor-item flex flex-col gap-3 rounded-2xl bg-white p-5"
                    >
                      <span className="flex items-center gap-3">
                        <span className="valor-icone grid size-11 shrink-0 place-items-center rounded-xl text-site-azul">
                          <I className="size-6" strokeWidth={1.9} />
                        </span>
                        <span className="text-[13px] font-bold tracking-[0.12em] text-site-azul">
                          PASSO {n + 1}
                        </span>
                      </span>
                      <p className="font-semibold text-site-marinho">
                        {titulo}
                      </p>
                      <p className="text-[14.5px] leading-relaxed text-site-texto">
                        {texto}
                      </p>
                    </li>
                  ))}
                </ol>
                <Botao
                  href="#contato"
                  contato="teste"
                  variante="whats"
                  className="mx-auto mt-6 w-full sm:w-auto"
                >
                  <Gift className="size-5" strokeWidth={2} aria-hidden />{" "}
                  {TESTE_GRATIS.botao}
                </Botao>
              </div>
            </div>
          </div>
        </section>

        {/* ───────── INDIQUE E GANHE (04/12/2026) ───────── */}
        <section
          id="indique"
          aria-labelledby="titulo-indique"
          className="scroll-mt-16 border-t border-site-linha py-14 sm:py-16"
        >
          <div
            className={`${caixa} revelar flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between`}
          >
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-site-azul-claro text-site-azul">
                <Gift className="size-6" strokeWidth={1.9} aria-hidden />
              </span>
              <div>
                <h2
                  id="titulo-indique"
                  className="text-[22px] font-semibold text-site-marinho sm:text-[26px]"
                >
                  Indique e ganhe
                </h2>
                <p className="mt-1.5 max-w-2xl text-[16.5px] leading-relaxed text-site-texto">
                  Conhece alguém que perde cliente no WhatsApp? Indique a SYN e
                  ganhe {INDIQUE.beneficio}.
                </p>
              </div>
            </div>
            <Botao
              href={linkWhatsapp(INDIQUE.mensagem)}
              externo
              variante="whats"
              className="w-full shrink-0 sm:w-auto"
            >
              <IconeWhats className="size-5" /> Indicar uma empresa
            </Botao>
          </div>
        </section>

        {/* ───────── FAQ ───────── */}
        <section
          id="faq"
          aria-labelledby="titulo-faq"
          className={`${secao} bg-site-fundo`}
        >
          <div
            className={`${caixa} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}
          >
            <div className="revelar">
              <TituloSecao
                id="titulo-faq"
                titulo="Perguntas frequentes"
                texto="Não encontrou a sua dúvida? A gente responde pelo WhatsApp."
              />
              <a
                href={whatsGeral}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 font-semibold text-site-azul hover:underline"
              >
                <IconeWhats className="size-5" /> Tirar uma dúvida
              </a>
            </div>
            <div className="revelar">
              <Perguntas />
            </div>
          </div>
        </section>

        {/* ───────── CTA FINAL (03/12/2026: visual novo, claro e em duas colunas) ───────── */}
        <section
          id="contato"
          aria-labelledby="titulo-cta"
          className="contato-final scroll-mt-16 py-16 sm:py-24"
        >
          <div className={caixa}>
            <div className="revelar grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-16">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-[#e9f9ef] px-3.5 py-1.5 text-[13px] font-semibold text-[#128a43]">
                  <span aria-hidden className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#25d366] opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-[#25d366]" />
                  </span>
                  Time online para te atender
                </p>
                <h2
                  id="titulo-cta"
                  className="mt-5 text-[32px] leading-[1.1] font-semibold text-site-marinho sm:text-[46px]"
                >
                  Sua empresa está pronta para{" "}
                  <span className="text-site-azul">evoluir o atendimento?</span>
                </h2>
                <p className="mt-5 max-w-xl text-[17.5px] leading-relaxed text-site-texto">
                  Teste a SYN grátis por {TESTE_GRATIS.dias} dias e veja a IA
                  atendendo os clientes da sua empresa. Deixe seus dados e o
                  nosso time te chama no WhatsApp.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <a
                    href="#contato"
                    data-contato="teste"
                    className="botao-site inline-flex min-h-13 w-full items-center justify-center gap-2.5 rounded-xl bg-site-azul px-7 text-[16px] font-semibold text-white shadow-[0_14px_30px_-14px_rgb(26_93_240/0.6)] hover:bg-[#164fd0] sm:w-auto"
                  >
                    <Gift className="size-5" strokeWidth={2} aria-hidden />{" "}
                    {TESTE_GRATIS.botao}
                  </a>
                  <a
                    href="#contato"
                    data-contato="conversar"
                    className="botao-site inline-flex min-h-13 w-full items-center justify-center gap-2.5 rounded-xl border border-site-linha bg-white px-7 text-[16px] font-semibold text-site-marinho hover:border-site-azul hover:text-site-azul sm:w-auto"
                  >
                    Falar com o time
                  </a>
                </div>
                {/* como começa, em 3 passos curtos */}
                <ol className="mt-10 grid gap-4 sm:grid-cols-3">
                  {[
                    ["Você chama a gente", "pelo botão ou no WhatsApp"],
                    [
                      "Montamos a IA com você",
                      "com as informações do seu negócio",
                    ],
                    [
                      `${TESTE_GRATIS.dias} dias grátis`,
                      "a IA atendendo de verdade",
                    ],
                  ].map(([titulo, texto], n) => (
                    <li key={titulo} className="flex items-start gap-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-site-marinho font-site-titulo text-[14px] font-semibold text-white">
                        {n + 1}
                      </span>
                      <span className="leading-tight">
                        <span className="block text-[15px] font-semibold text-site-marinho">
                          {titulo}
                        </span>
                        <span className="mt-0.5 block text-[13.5px] text-site-texto">
                          {texto}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* os canais, um cartão para cada */}
              <div className="contato-canais relative rounded-[28px] p-3 sm:p-4">
                <ul className="space-y-3">
                  <li>
                    <a
                      href={whatsGeral}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="contato-canal group flex items-center gap-4 rounded-2xl bg-white p-4 sm:p-5"
                    >
                      <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-[#25d366] text-white">
                        <IconeWhats className="size-7" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-semibold text-site-marinho">
                          WhatsApp
                        </span>
                        <span className="block text-[14px] text-site-texto">
                          Resposta rápida com o nosso time
                        </span>
                      </span>
                      <ArrowRight
                        aria-hidden
                        className="size-5 shrink-0 text-site-texto transition group-hover:translate-x-1 group-hover:text-site-azul"
                      />
                    </a>
                  </li>
                  <li>
                    <a
                      href={CONTATO.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="contato-canal group flex items-center gap-4 rounded-2xl bg-white p-4 sm:p-5"
                    >
                      <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(135deg,#feda75,#fa7e1e_30%,#d62976_60%,#962fbf_85%,#4f5bd5)] text-white">
                        <IconeInstagram className="size-7" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-semibold text-site-marinho">
                          Instagram
                        </span>
                        <span className="block truncate text-[14px] text-site-texto">
                          {CONTATO.instagramUsuario}
                        </span>
                      </span>
                      <ArrowRight
                        aria-hidden
                        className="size-5 shrink-0 text-site-texto transition group-hover:translate-x-1 group-hover:text-site-azul"
                      />
                    </a>
                  </li>
                  <li>
                    <a
                      href={`tel:+${CONTATO.telefoneDigitos}`}
                      className="contato-canal group flex items-center gap-4 rounded-2xl bg-white p-4 sm:p-5"
                    >
                      <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-site-azul text-white">
                        <Phone className="size-6" strokeWidth={2} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-semibold text-site-marinho">
                          Telefone
                        </span>
                        <span className="block text-[14px] text-site-texto">
                          {CONTATO.telefone}
                        </span>
                      </span>
                      <ArrowRight
                        aria-hidden
                        className="size-5 shrink-0 text-site-texto transition group-hover:translate-x-1 group-hover:text-site-azul"
                      />
                    </a>
                  </li>
                </ul>
                <p className="mt-4 px-2 pb-1 text-center text-[13px] text-site-texto">
                  Sem compromisso · sem cartão de crédito · cancela quando
                  quiser
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ───────── RODAPÉ ───────── */}
      <footer className="rodape-escuro pt-16 pb-28 sm:pb-12">
        <div
          className={`${caixa} grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-[1.4fr_1fr_1fr]`}
        >
          <div className="col-span-2 md:col-span-1">
            <Logo className="h-6 w-auto" corSY="#ffffff" />
            <p className="mt-5 max-w-xs text-[15px] leading-relaxed text-site-texto">
              {EMPRESA.descricaoCurta}
            </p>
            <p className="mt-3 text-[15px] font-medium text-site-marinho">
              {EMPRESA.slogan}
            </p>
            {/* 05/12/2026: os ícones das redes saíram (repetiam a coluna Contato ao lado) */}
          </div>
          <nav aria-label="Seções do site (rodapé)">
            <h2 className="text-[13px] font-semibold text-site-marinho">
              Navegação
            </h2>
            <ul className="mt-4 space-y-2.5">
              {NAVEGACAO.map((n) => (
                <li key={n.id}>
                  <a
                    href={`#${n.id}`}
                    className="text-[15px] text-site-texto transition-colors hover:text-site-azul"
                  >
                    {n.nome}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <h2 className="text-[13px] font-semibold text-site-marinho">
              Contato
            </h2>
            <ul className="mt-4 space-y-2.5 text-[15px]">
              <li>
                <a
                  href={whatsGeral}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-site-texto transition-colors hover:text-site-azul"
                >
                  <IconeWhats className="size-4.5" /> WhatsApp
                </a>
              </li>
              <li>
                <a
                  href={CONTATO.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-site-texto transition-colors hover:text-site-azul"
                >
                  <IconeInstagram className="size-4.5" />{" "}
                  {CONTATO.instagramUsuario}
                </a>
              </li>
              <li>
                <a
                  href={`tel:+${CONTATO.telefoneDigitos}`}
                  className="text-site-texto transition-colors hover:text-site-azul"
                >
                  {CONTATO.telefone}
                </a>
              </li>
              {CONTATO.email && (
                <li>
                  <EmailProtegido
                    codigo={embaralharEmail(CONTATO.email)}
                    className="text-site-texto transition-colors hover:text-site-azul"
                  />
                </li>
              )}
              <li>
                <a
                  href={EMPRESA.areaDoCliente}
                  className="text-site-texto transition-colors hover:text-site-azul"
                >
                  Área do cliente
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div
          className={`${caixa} mt-14 flex flex-col gap-3 border-t border-site-linha pt-6 text-[13.5px] text-site-texto sm:flex-row sm:items-center sm:justify-between`}
        >
          <p>
            © {ano} {EMPRESA.nome}. Todos os direitos reservados.
          </p>
          <p className="flex gap-5">
            <a href="/privacidade" className="hover:text-site-azul">
              Política de privacidade
            </a>
            <a href="/privacidade#cookies" className="hover:text-site-azul">
              Política de cookies
            </a>
            <a href="/termos" className="hover:text-site-azul">
              Termos de uso
            </a>
          </p>
        </div>
      </footer>

      {/* formulário "Fale com o time": abre com qualquer link data-contato */}
      <FormularioContato />

      {/* WhatsApp flutuante */}
      <a
        href={whatsGeral}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Falar com a SYN no WhatsApp"
        className="botao-site fixed right-4 bottom-4 z-40 grid size-14 place-items-center rounded-full bg-site-whats text-white shadow-[0_12px_28px_-10px_rgb(31_168_85/0.8)] hover:bg-[#178a45] sm:right-6 sm:bottom-6"
      >
        <IconeWhats className="size-7" />
      </a>
    </>
  );
}

/** Identidade visual de cada plano: ícone, cor e o "nível" (barrinhas). Só aparência. */
const VISUAL_PLANO: Record<
  string,
  {
    icone: typeof Check;
    cor: string;
    claro: string;
    sombra: string;
    nivel: number | null;
  }
> = {
  start: {
    icone: Rocket,
    cor: "#0f9f9a",
    claro: "#e3f6f5",
    sombra: "rgb(15 159 154 / 0.35)",
    nivel: 1,
  },
  pro: {
    icone: TrendingUp,
    cor: "#1a5df0",
    claro: "#edf2fe",
    sombra: "rgb(26 93 240 / 0.35)",
    nivel: 2,
  },
  elite: {
    icone: Gem,
    cor: "#d99a00",
    claro: "#fff4cc",
    sombra: "rgb(224 161 0 / 0.4)",
    nivel: 3,
  },
  personalizado: {
    icone: SlidersHorizontal,
    cor: "#6d4aff",
    claro: "#f1edff",
    sombra: "rgb(109 74 255 / 0.35)",
    nivel: null,
  },
};

/** No máximo 2 itens de "Não inclui" por cartão (04/12/2026); o resto da lista fica como está. */
function recursosDoCartao(recursos: Plano["recursos"]) {
  let nao = 0;
  return recursos.filter(
    (r) => typeof r === "string" || !("nao" in r) || ++nao <= 2,
  );
}

function CartaoPlano({
  plano,
  como = "li",
}: {
  plano: Plano;
  como?: "li" | "div";
}) {
  const Raiz = como;
  const destaque = !!plano.recomendado;
  const v = VISUAL_PLANO[plano.id] ?? VISUAL_PLANO.pro;
  const Icone = v.icone;
  return (
    <Raiz
      style={
        {
          "--plano": v.cor,
          "--plano-claro": v.claro,
          "--plano-sombra": v.sombra,
        } as CSSProperties
      }
      className={`plano-card revelar relative flex shrink-0 snap-center flex-col rounded-[24px] bg-white p-5 sm:p-8 lg:p-6 2xl:p-7 ${
        como === "div"
          ? "w-full"
          : "w-[88%] max-w-[24rem] sm:w-[58%] sm:max-w-[26rem] lg:w-auto lg:max-w-none"
      } ${
        destaque
          ? "plano-destaque border-2 border-[#f5b301]"
          : "border border-site-linha"
      }`}
    >
      {/* fundo: brilho da cor do plano e a diagonal do N da logo, bem clarinhos */}
      <span
        aria-hidden
        className="plano-deco pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        <svg
          viewBox="0 0 120 120"
          className="plano-diagonal absolute -top-10 -right-16 size-40"
        >
          <path d="M28 0H62L120 92V120H96Z" fill="var(--plano)" />
        </svg>
      </span>
      {destaque && (
        <span
          aria-hidden
          className="coroa absolute -top-6 left-1/2 z-10 grid size-12 -translate-x-1/2 place-items-center rounded-full bg-white"
        >
          <Crown
            className="size-7 text-[#e0a100]"
            fill="#ffd34d"
            strokeWidth={1.8}
          />
        </span>
      )}

      <div className="relative flex items-start justify-between gap-3">
        <span className="plano-icone grid size-12 place-items-center rounded-2xl">
          <Icone className="size-6" strokeWidth={1.9} />
        </span>
        {destaque ? (
          <span className="rounded-full bg-[#fff4cc] px-3 py-1 text-[12.5px] font-semibold text-[#8a5a00]">
            Recomendado
          </span>
        ) : v.nivel === null ? (
          <span className="mt-1 rounded-full bg-[var(--plano-claro)] px-3 py-1 text-[12px] font-semibold text-[var(--plano)]">
            Do seu jeito
          </span>
        ) : (
          <span className="mt-1 rounded-full bg-[var(--plano-claro)] px-3 py-1 text-[12px] font-semibold text-[var(--plano)]">
            {TESTE_GRATIS.dias} dias grátis
          </span>
        )}
      </div>

      <p className="relative mt-5 text-[12px] font-bold tracking-[0.12em] text-[var(--plano)] uppercase">
        {plano.selo}
      </p>
      {/* 03/12/2026: o nome do plano grande (START, PRO, ELITE), com "SYN" pequeno em cima */}
      <h3 className="relative mt-1 leading-none">
        {/* 04/12/2026: "SYN" um pouco maior (13 → 16 px), sem competir com o nome do plano */}
        <span className="block text-[16px] font-semibold tracking-[0.2em] text-site-texto">
          SYN
        </span>
        <span
          className={`mt-0.5 block font-site-titulo font-bold tracking-tight break-words ${plano.nome.length > 12 ? "text-[30px] lg:text-[21px] xl:text-[24px]" : "text-[40px] lg:text-[34px] xl:text-[40px]"} ${destaque ? "texto-ouro" : "text-site-marinho"}`}
        >
          {plano.nome.replace(/^SYN\s+/i, "")}
        </span>
      </h3>
      {destaque && <ConfeteElite />}
      <p className="relative mt-2.5 min-h-[3.2em] text-[15px] leading-relaxed text-site-texto">
        {plano.descricao}
      </p>

      {/* sem preço no site (02/12/2026); desde 04/12/2026 o "valor com o nosso time" é uma linha só, acima dos planos */}
      <div className="relative mt-5 flex-1">
        {plano.recursos.length > 0 ? (
          <ul className="space-y-2.5 lg:space-y-2">
            {recursosDoCartao(plano.recursos).map((r) =>
              typeof r === "string" ? (
                <li
                  key={r}
                  className="flex gap-2.5 text-[15px] leading-snug text-site-marinho 2xl:text-[15.5px]"
                >
                  <Check
                    className="mt-px size-5 shrink-0 text-[var(--plano)]"
                    strokeWidth={2.2}
                  />{" "}
                  {r}
                </li>
              ) : "emBreve" in r ? (
                <li
                  key={r.emBreve}
                  className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] leading-snug text-site-marinho 2xl:text-[15.5px]"
                >
                  <Hourglass
                    className="size-5 shrink-0 text-[var(--plano)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                  <span>
                    <span className="sr-only">Em breve: </span>
                    {r.emBreve}
                  </span>
                  <span
                    aria-hidden
                    className="selo-em-breve rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase"
                  >
                    Em breve
                  </span>
                </li>
              ) : (
                <li
                  key={r.nao}
                  className="flex gap-2.5 text-[14px] leading-snug text-site-texto/55 2xl:text-[14.5px]"
                >
                  <X
                    className="mt-px size-5 shrink-0 text-site-texto/40"
                    strokeWidth={2.2}
                  />
                  <span>
                    <span className="sr-only">Não inclui: </span>
                    {r.nao}
                  </span>
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--plano)]/30 px-4 py-3 text-[14px] text-site-texto">
            <MessageCircleMore
              className="size-5 shrink-0 text-[var(--plano)]"
              strokeWidth={1.8}
            />
            Lista de recursos em definição
          </p>
        )}
      </div>

      {destaque ? (
        <Botao
          href="#contato"
          contato={`plano:${plano.nome}`}
          className="relative mt-7 w-full"
        >
          {plano.textoBotao ?? `Quero o ${plano.nome}`}
        </Botao>
      ) : (
        <a
          href="#contato"
          data-contato={`plano:${plano.nome}`}
          className="plano-botao botao-site relative mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-3 text-[15px] font-semibold whitespace-nowrap lg:text-[14.5px]"
        >
          {plano.textoBotao ?? `Quero o ${plano.nome}`}
          <ArrowRight
            className="plano-seta size-4.5 shrink-0 lg:max-xl:hidden"
            strokeWidth={2.2}
          />
        </a>
      )}
    </Raiz>
  );
}
