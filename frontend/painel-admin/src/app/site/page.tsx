import type { CSSProperties } from "react";
import {
  Check,
  ArrowRight,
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
  linkWhatsapp,
  MENSAGENS,
  NAVEGACAO,
  PLANOS,
  PROMOCAO,
  TESTE_GRATIS,
  descontoPercentual,
  reais,
  type Plano,
} from "@/lib/site/conteudo";
import { Cabecalho } from "./_partes/cabecalho";
import {
  Botao,
  IconeInstagram,
  IconeWhats,
  Logo,
  TituloSecao,
} from "./_partes/comum";
import { ConversaHero } from "./_partes/conversa-hero";
import { Demonstracao } from "./_partes/demonstracao";
import { EmailProtegido } from "./_partes/email-protegido";

/** Embaralha o e-mail no servidor (o navegador desembaralha em EmailProtegido). */
const embaralharEmail = (email: string) => Buffer.from(email).toString("base64").split("").reverse().join("");
import { Perguntas } from "./_partes/perguntas";
import { AtivarRevelar } from "./_partes/revelar";
import { TransicaoSecoes } from "./_partes/transicao-secoes";
import { ConfeteElite } from "./_partes/confete";
import { TrilhoPlanos } from "./_partes/trilho-planos";
import { CenaAgenda, CenaFollowup, CenaIa, CenaMensagem, CenaResposta } from "./_partes/cenas";
import { PassoAPasso } from "./_partes/passo-a-passo";
import { RespostasComCursor } from "./_partes/respostas-cursor";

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
    texto: "A solução melhora continuamente, junto com os nossos clientes.",
  },
];

export default function SiteSyn() {
  const whatsGeral = linkWhatsapp(MENSAGENS.geral);
  const ano = new Date().getFullYear();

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
      <TransicaoSecoes paradas={["como-funciona", "sobre", "demonstracao", { id: "secao-planos", ajuste: 80 }]} />
      {/* véu que deixa o site levemente borrado quando o mouse está num problema (só computador) */}
      <div aria-hidden className="veu-foco" />

      <main id="conteudo">
        {/* ───────── HERO ───────── */}
        <section
          id="inicio"
          aria-labelledby="titulo-hero"
          className="relative scroll-mt-16 overflow-hidden pt-24 pb-20 sm:pt-28 sm:pb-24 lg:flex lg:min-h-[100svh] lg:items-center lg:pt-[4.5rem] lg:pb-8"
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
          <div
            className={`${caixa} relative grid items-center gap-16 lg:grid-cols-[1.15fr_1fr] lg:gap-12`}
          >
            <div>
              <p className="text-[12.5px] font-semibold tracking-[0.14em] text-site-azul">
                INTELIGÊNCIA ARTIFICIAL PARA EMPRESAS
              </p>
              <h1
                id="titulo-hero"
                className="mt-5 text-[40px] font-semibold text-site-marinho sm:text-[54px] lg:text-[52px] xl:text-[58px]"
              >
                <span className="block">Seu cliente não espera.</span>{" "}
                <span className="block">Sua IA também não.</span>
              </h1>
              <p className="mt-6 max-w-[34rem] text-[17.5px] leading-relaxed text-site-texto sm:text-[19px]">
                Transformamos o atendimento da sua empresa com inteligência
                artificial, automatizando conversas e proporcionando mais
                agilidade para seus clientes.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Botao href="#solucoes" className="botao-neon">
                  Conheça nossas soluções
                </Botao>
                <Botao href="#planos" variante="secundario" className="botao-neon-sec">
                  Conheça nossos planos
                </Botao>
              </div>
              {TESTE_GRATIS.ativo && (
                <a
                  href={linkWhatsapp(MENSAGENS.testeGratis)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="teste-gratis-link group mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14.5px] font-semibold text-[#0b7a43]"
                >
                  <Gift className="size-4.5 shrink-0" strokeWidth={2} aria-hidden />
                  {TESTE_GRATIS.titulo}: fale com a gente e teste a SYN sem pagar nada
                  <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </a>
              )}
              <p className="mt-8 flex items-center gap-2.5 text-[14.5px] text-site-texto">
                <span className="grid size-7 place-items-center rounded-full bg-[#e8f8ee] text-site-whats">
                  <IconeWhats className="size-4" />
                </span>
                No WhatsApp que os seus clientes já usam, no número da sua
                empresa.
              </p>
            </div>
            <ConversaHero />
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
              {PROBLEMAS.map(({ icone: Icone, titulo, texto }, i) => (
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
                    <span className="frase-viva">Quando o assunto pede uma pessoa, a sua equipe assume.</span>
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
          className="secao-whats scroll-mt-0 pt-14 pb-20 sm:pt-16 sm:pb-28"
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
                  destaques: ["Mesmo número da sua empresa", "Nada novo para o cliente instalar"],
                  texto: "Ele manda mensagem para o número da sua empresa, como sempre fez. Para ele, nada muda.",
                  cena: <CenaMensagem />,
                },
                {
                  titulo: "A IA entende o pedido",
                  destaques: ["Entende o jeito de cada um escrever", "Usa as informações do seu negócio"],
                  texto: "A inteligência artificial lê a mensagem, entende o que o cliente quer e busca as informações do seu negócio.",
                  cena: <CenaIa />,
                },
                {
                  titulo: "A resposta chega na hora",
                  destaques: ["Em segundos, 24 horas", "Sua equipe vê tudo no painel"],
                  texto: "O cliente é atendido em segundos, a qualquer hora. A sua equipe acompanha tudo e entra na conversa quando quiser.",
                  cena: <CenaResposta />,
                },
                {
                  titulo: "A IA marca na sua agenda",
                  destaques: ["Google Agenda", "Agenda do painel SYN", "Lembrete antes do horário"],
                  texto: "Quando o cliente quer um horário, a IA confere o que está livre e já marca: no Google Agenda da sua empresa ou na agenda do painel da SYN.",
                  cena: <CenaAgenda />,
                },
                {
                  titulo: "A IA retoma a conversa na hora certa",
                  destaques: ["No dia e na hora certos", "Para quando o cliente responde"],
                  texto: "Se o cliente some, a IA volta a falar com ele no dia e no horário certos, com uma mensagem gentil, para a venda não esfriar.",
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
          className="secao-simulacao scroll-mt-0 py-16 sm:py-24 lg:flex lg:min-h-[100svh] lg:items-center lg:py-6"
        >
          <div className={`${caixa} revelar w-full`}>
            <div className="area-simulacao relative overflow-hidden rounded-[36px] p-5 sm:p-10 lg:p-8">
              <span aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-96 rounded-full bg-site-azul/15 blur-3xl" />
              <span aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 size-96 rounded-full bg-[#00a884]/10 blur-3xl" />
              <div className="relative">
                <Demonstracao />
              </div>
            </div>
          </div>
        </section>

        {/* ───────── PLANOS ───────── */}
        <section id="secao-planos" aria-labelledby="titulo-planos" className={`${secao} scroll-mt-0`}>
          <div className={caixaLarga}>
            <div className="revelar">
              <TituloSecao
                id="titulo-planos"
                centro
                titulo="Planos para cada momento do seu negócio"
                texto="Mensalidade do plano + implantação paga uma única vez. Fale com a gente e saiba qual combina com a sua empresa."
              />
            </div>
            {/* "Ver planos" e todo link #planos param aqui: só os cartões na tela, sem o título */}
            {PROMOCAO.ativa && (
              <p className="faixa-promo revelar mx-auto mt-8 flex w-fit flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full px-4 py-2 text-center text-[14px] font-semibold text-[#b42330]">
                <span className="ponto size-2 rounded-full bg-[#e5484d]" aria-hidden />
                🎉 {PROMOCAO.nome}
                <span className="font-medium text-site-texto">· {PROMOCAO.validade}</span>
              </p>
            )}
            {TESTE_GRATIS.ativo && (
              <div className="teste-gratis-faixa revelar mx-auto mt-5 flex max-w-3xl flex-col items-center gap-4 rounded-2xl px-5 py-4 text-center sm:flex-row sm:text-left">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#0b7a43]">
                  <Gift className="size-6" strokeWidth={1.9} aria-hidden />
                </span>
                <div className="flex-1">
                  <p className="font-semibold text-site-marinho">{TESTE_GRATIS.titulo}</p>
                  <p className="mt-0.5 text-[14.5px] text-site-texto">{TESTE_GRATIS.texto}</p>
                </div>
                <Botao href={linkWhatsapp(MENSAGENS.testeGratis)} externo variante="whats" className="w-full shrink-0 sm:w-auto">
                  {TESTE_GRATIS.botao}
                </Botao>
              </div>
            )}
            <div id="planos" className="mt-10 scroll-mt-10 lg:mt-12">
              <TrilhoPlanos
                rotulos={PLANOS.filter((p) => p.id !== "personalizado").map((p) => ({ nome: p.nome.replace("SYN ", ""), cor: VISUAL_PLANO[p.id]?.cor ?? "#1a5df0" }))}
                className="planos-trilho wa-sem-barra -mx-5 flex snap-x snap-mandatory items-stretch gap-4 overflow-x-auto px-5 pt-6 pb-8 sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-4 2xl:gap-6 lg:overflow-visible lg:px-0 lg:pt-0 lg:pb-0">
                {PLANOS.filter((p) => p.id !== "personalizado").map((p) => (
                  <CartaoPlano key={p.id} plano={p} />
                ))}
              </TrilhoPlanos>
            </div>

            {/* embaixo dos 3 planos: o PERSONALIZADO (1 coluna) e "Como funciona o valor" (2 colunas) */}
            <div className="mt-10 grid items-stretch gap-6 lg:grid-cols-3 lg:gap-4 2xl:gap-6">
              {PLANOS.filter((p) => p.id === "personalizado").map((p) => (
                <CartaoPlano key={p.id} plano={p} como="div" />
              ))}
            {/* Como o valor é cobrado: mensalidade + implantação única (não mensal) */}
            <div className="quadro-valor revelar flex flex-col rounded-[24px] p-6 sm:p-8 lg:col-span-2">
              <h3 className="text-center text-[20px] font-semibold text-site-marinho">Como funciona o valor</h3>
              <div className="mt-6 grid flex-1 items-stretch gap-4 sm:grid-cols-[1fr_auto_1fr] lg:grid-cols-1 lg:grid-rows-[1fr_auto_1fr] lg:gap-3">
                <div className="valor-item flex items-center gap-4 rounded-2xl bg-white p-5 lg:p-7">
                  <span className="valor-icone grid size-11 shrink-0 place-items-center rounded-xl text-site-azul">
                    <Repeat2 className="size-6" strokeWidth={1.9} />
                  </span>
                  <div>
                    <p className="font-semibold text-site-marinho">Mensalidade do plano</p>
                    <p className="mt-1 text-[15px] leading-relaxed text-site-texto">
                      Cobrada <strong className="text-site-marinho">todo mês</strong>, enquanto o plano estiver ativo.
                    </p>
                  </div>
                </div>
                <span aria-hidden className="self-center text-center text-[28px] font-semibold text-site-azul">+</span>
                <div className="valor-item flex items-center gap-4 rounded-2xl bg-white p-5 lg:p-7">
                  <span className="valor-icone grid size-11 shrink-0 place-items-center rounded-xl text-site-azul">
                    <Rocket className="size-6" strokeWidth={1.9} />
                  </span>
                  <div>
                    <p className="font-semibold text-site-marinho">Implantação</p>
                    <p className="mt-1 text-[15px] leading-relaxed text-site-texto">
                      Paga <strong className="text-site-marinho">uma única vez</strong>, no começo. Montamos a IA com
                      as informações da sua empresa e conectamos ao seu WhatsApp.
                    </p>
                  </div>
                </div>
              </div>
              <p className="mt-5 text-center text-[14.5px] font-medium text-site-marinho">
                A implantação não é mensal: depois dela, você paga só a mensalidade do plano.
              </p>
            </div>
            </div>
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

        {/* ───────── CTA FINAL ───────── */}
        <section
          id="contato"
          aria-labelledby="titulo-cta"
          className="scroll-mt-16 py-16 sm:py-24"
        >
          <div className={caixa}>
            <div className="revelar corte relative overflow-hidden rounded-[30px] bg-site-azul px-7 py-14 text-white [--corte:48px] sm:px-14 sm:py-20">
              <svg
                aria-hidden
                viewBox="0 0 600 400"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-y-0 right-0 h-full w-[70%] opacity-[0.14]"
              >
                <path d="M180 0H330L600 300V400H500L180 0Z" fill="#fff" />
              </svg>
              <div className="relative max-w-2xl">
                <h2
                  id="titulo-cta"
                  className="text-[30px] font-semibold sm:text-[42px]"
                >
                  Sua empresa está pronta para evoluir o atendimento?
                </h2>
                <p className="mt-5 text-[17.5px] leading-relaxed text-white/85">
                  Descubra como a inteligência artificial pode transformar a
                  maneira como você atende seus clientes.
                </p>
                <a
                  href={whatsGeral}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="botao-site mt-9 inline-flex min-h-13 w-full items-center justify-center gap-2.5 rounded-xl bg-white px-7 text-[16px] font-semibold text-site-azul shadow-[0_14px_30px_-14px_rgb(0_0_0/0.45)] hover:bg-[#f3f6ff] sm:w-auto"
                >
                  <IconeWhats className="size-5 text-site-whats" /> Quero
                  conhecer a SYN
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ───────── RODAPÉ ───────── */}
      <footer className="border-t border-site-linha bg-white pt-16 pb-28 sm:pb-12">
        <div
          className={`${caixa} grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-[1.4fr_1fr_1fr]`}
        >
          <div className="col-span-2 md:col-span-1">
            <Logo className="h-6 w-auto" />
            <p className="mt-5 max-w-xs text-[15px] leading-relaxed text-site-texto">
              {EMPRESA.descricaoCurta}
            </p>
            <p className="mt-3 text-[15px] font-medium text-site-marinho">
              {EMPRESA.slogan}
            </p>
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
                  <EmailProtegido codigo={embaralharEmail(CONTATO.email)} className="text-site-texto transition-colors hover:text-site-azul" />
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
const VISUAL_PLANO: Record<string, { icone: typeof Check; cor: string; claro: string; sombra: string; nivel: number | null }> = {
  start: { icone: Rocket, cor: "#0f9f9a", claro: "#e3f6f5", sombra: "rgb(15 159 154 / 0.35)", nivel: 1 },
  pro: { icone: TrendingUp, cor: "#1a5df0", claro: "#edf2fe", sombra: "rgb(26 93 240 / 0.35)", nivel: 2 },
  elite: { icone: Gem, cor: "#d99a00", claro: "#fff4cc", sombra: "rgb(224 161 0 / 0.4)", nivel: 3 },
  personalizado: { icone: SlidersHorizontal, cor: "#6d4aff", claro: "#f1edff", sombra: "rgb(109 74 255 / 0.35)", nivel: null },
};

function CartaoPlano({ plano, como = "li" }: { plano: Plano; como?: "li" | "div" }) {
  const Raiz = como;
  const destaque = !!plano.recomendado;
  const v = VISUAL_PLANO[plano.id] ?? VISUAL_PLANO.pro;
  const Icone = v.icone;
  return (
    <Raiz
      style={{ "--plano": v.cor, "--plano-claro": v.claro, "--plano-sombra": v.sombra } as CSSProperties}
      className={`plano-card revelar relative flex shrink-0 snap-center flex-col rounded-[24px] bg-white p-5 sm:p-8 lg:p-6 2xl:p-7 ${
        como === "div" ? "w-full" : "w-[88%] max-w-[24rem] sm:w-[58%] sm:max-w-[26rem] lg:w-auto lg:max-w-none"
      } ${
        destaque ? "plano-destaque border-2 border-[#f5b301] lg:-my-3 lg:py-9" : "border border-site-linha"
      }`}
    >
      {/* fundo: brilho da cor do plano e a diagonal do N da logo, bem clarinhos */}
      <span aria-hidden className="plano-deco pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <svg viewBox="0 0 120 120" className="plano-diagonal absolute -top-10 -right-16 size-40">
          <path d="M28 0H62L120 92V120H96Z" fill="var(--plano)" />
        </svg>
      </span>
      {destaque && (
        <span aria-hidden className="coroa absolute -top-6 left-1/2 z-10 grid size-12 -translate-x-1/2 place-items-center rounded-full bg-white">
          <Crown className="size-7 text-[#e0a100]" fill="#ffd34d" strokeWidth={1.8} />
        </span>
      )}

      <div className="relative flex items-start justify-between gap-3">
        <span className="plano-icone grid size-12 place-items-center rounded-2xl">
          <Icone className="size-6" strokeWidth={1.9} />
        </span>
        {destaque ? (
          <span className="rounded-full bg-[#fff4cc] px-3 py-1 text-[12.5px] font-semibold text-[#8a5a00]">Recomendado</span>
        ) : (
          <Nivel nivel={v.nivel} />
        )}
      </div>

      <p className="relative mt-5 text-[12px] font-bold tracking-[0.12em] text-[var(--plano)] uppercase">{plano.selo}</p>
      <h3 className={`relative mt-1 text-[21px] font-semibold lg:text-[17.5px] xl:text-[19px] ${destaque ? "texto-ouro font-bold" : "text-site-marinho"}`}>{plano.nome}</h3>
      {destaque && <ConfeteElite />}
      <p className="relative mt-2.5 min-h-[3.2em] text-[15px] leading-relaxed text-site-texto">{plano.descricao}</p>

      <div className="plano-preco relative mt-6 rounded-2xl px-4 py-3.5">
        {plano.precoMensal === null ? (
          <>
            <p className="font-site-titulo text-[19px] font-semibold text-site-marinho">Valor sob consulta</p>
            <p className="mt-0.5 text-[13px] text-site-texto">Montado junto com a sua empresa</p>
          </>
        ) : (
          <>
            {plano.precoCheio && (
              <p className="flex items-center justify-between gap-2">
                <span className="preco-riscado text-[14.5px] font-semibold">R$ {reais(plano.precoCheio)}</span>
                <span className="selo-desconto rounded-full px-2.5 py-0.5 text-[12.5px] font-bold">
                  -{descontoPercentual(plano.precoCheio, plano.precoMensal)}%
                </span>
              </p>
            )}
            <p className="mt-0.5 font-site-titulo whitespace-nowrap text-site-marinho">
              <span className="align-top text-[14px] font-semibold">R$ </span>
              <span className="text-[34px] font-bold tracking-tight lg:text-[30px] xl:text-[34px]">{reais(plano.precoMensal).split(",")[0]}</span>
              <span className="text-[18px] font-bold">,{reais(plano.precoMensal).split(",")[1]}</span>
              <span className="text-[14px] text-site-texto">/mês</span>
            </p>
            {plano.precoCheio && PROMOCAO.ativa && <p className="mt-0.5 text-[12px] font-medium text-[#b42330]">{PROMOCAO.nome}</p>}
          </>
        )}
        <p className="mt-1.5 text-[12.5px] text-site-texto">+ implantação, paga uma única vez</p>
      </div>

      <div className="relative mt-5 flex-1">
        {plano.recursos.length > 0 ? (
          <ul className="space-y-2.5 lg:space-y-2">
            {plano.recursos.map((r) =>
              typeof r === "string" ? (
                <li key={r} className="flex gap-2.5 text-[15px] leading-snug text-site-marinho 2xl:text-[15.5px]">
                  <Check className="mt-px size-5 shrink-0 text-[var(--plano)]" strokeWidth={2.2} /> {r}
                </li>
              ) : "emBreve" in r ? (
                <li key={r.emBreve} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] leading-snug text-site-marinho 2xl:text-[15.5px]">
                  <Hourglass className="size-5 shrink-0 text-[var(--plano)]" strokeWidth={2} aria-hidden />
                  <span>
                    <span className="sr-only">Em breve: </span>
                    {r.emBreve}
                  </span>
                  <span aria-hidden className="selo-em-breve rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase">
                    Em breve
                  </span>
                </li>
              ) : (
                <li key={r.nao} className="flex gap-2.5 text-[15px] leading-snug text-site-texto/60 2xl:text-[15.5px]">
                  <X className="mt-px size-5 shrink-0 text-[#e5484d]/70" strokeWidth={2.2} />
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
            <MessageCircleMore className="size-5 shrink-0 text-[var(--plano)]" strokeWidth={1.8} />
            Lista de recursos em definição
          </p>
        )}
      </div>

      {destaque ? (
        <Botao href={linkWhatsapp(MENSAGENS.plano(plano.nome))} externo className="relative mt-7 w-full">
          {plano.textoBotao ?? `Quero o ${plano.nome}`}
        </Botao>
      ) : (
        <a
          href={linkWhatsapp(MENSAGENS.plano(plano.nome))}
          target="_blank"
          rel="noopener noreferrer"
          className="plano-botao botao-site relative mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-3 text-[15px] font-semibold whitespace-nowrap lg:text-[14.5px]"
        >
          {plano.textoBotao ?? `Quero o ${plano.nome}`}
          <ArrowRight className="plano-seta size-4.5 shrink-0 lg:max-xl:hidden" strokeWidth={2.2} />
        </a>
      )}
    </Raiz>
  );
}

/** Barrinhas de "estrutura" (1 a 3). Sem nível (plano sob medida): um selo "do seu jeito". */
function Nivel({ nivel }: { nivel: number | null }) {
  if (nivel === null) {
    return (
      <span className="mt-1 rounded-full bg-[var(--plano-claro)] px-3 py-1 text-[12px] font-semibold text-[var(--plano)]">Do seu jeito</span>
    );
  }
  return (
    <span className="mt-1.5 flex flex-col items-end gap-1" title={`Estrutura: ${nivel} de 3`}>
      <span className="flex items-end gap-1" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={`w-1.5 rounded-full ${n <= nivel ? "bg-[var(--plano)]" : "bg-site-linha"}`}
            style={{ height: `${6 + n * 5}px` }}
          />
        ))}
      </span>
      <span className="text-[10.5px] font-semibold tracking-wide text-site-texto/80 uppercase">Estrutura</span>
    </span>
  );
}
