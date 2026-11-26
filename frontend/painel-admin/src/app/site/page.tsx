import {
  Check,
  Clock,
  Cpu,
  Gauge,
  Handshake,
  Hourglass,
  MessageCircleMore,
  PhoneMissed,
  Repeat2,
  Sparkles,
  Target,
  TrendingUp,
  UsersRound,
  Workflow,
  Zap,
} from "lucide-react";
import {
  CONTATO,
  EMPRESA,
  linkWhatsapp,
  MENSAGENS,
  NAVEGACAO,
  PLANOS,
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
import { Perguntas } from "./_partes/perguntas";
import { AtivarRevelar } from "./_partes/revelar";

/**
 * SITE DE VENDAS DA SYN (syngroup.online). Textos e dados editáveis: src/lib/site/conteudo.ts.
 * Visual: branco, azul da marca e o canto cortado em diagonal (das pontas da logo) só nas peças-chave.
 */
const caixa = "mx-auto w-full max-w-6xl px-5 sm:px-8";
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

      <main id="conteudo">
        {/* ───────── HERO ───────── */}
        <section
          id="inicio"
          aria-labelledby="titulo-hero"
          className="relative scroll-mt-16 overflow-hidden pt-28 pb-20 sm:pt-36 sm:pb-28"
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
            className={`${caixa} relative grid items-center gap-16 lg:grid-cols-[1.2fr_1fr] lg:gap-12`}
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
                <Botao href="#solucoes">Conheça nossas soluções</Botao>
                <Botao href="#planos" variante="secundario">
                  Conheça nossos planos
                </Botao>
              </div>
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
                  className="revelar rounded-2xl border border-site-linha bg-white p-6 sm:p-7"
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
                    fim de semana. Quando o assunto pede uma pessoa, a sua
                    equipe assume.
                  </p>
                </div>
                <ul className="grid content-center gap-3">
                  {RESPOSTAS.map((r) => (
                    <li
                      key={r}
                      className="flex items-start gap-4 rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgb(23_28_51/0.05)]"
                    >
                      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-site-azul text-white">
                        <Check className="size-4" strokeWidth={2.6} />
                      </span>
                      <span className="text-[16px] leading-relaxed font-medium text-site-marinho">
                        {r}
                      </span>
                    </li>
                  ))}
                </ul>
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
            <div className="revelar">
              <TituloSecao
                id="titulo-beneficios"
                titulo="O que muda no seu atendimento"
                texto="Benefícios que aparecem desde a primeira conversa."
              />
            </div>
            <ul className="mt-12 grid gap-px overflow-hidden rounded-[24px] border border-site-linha bg-site-linha sm:grid-cols-2 lg:grid-cols-3">
              {BENEFICIOS.map(({ icone: Icone, titulo, texto }) => (
                <li
                  key={titulo}
                  className="revelar group bg-white p-7 transition-colors hover:bg-[#fafbff] sm:p-8"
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
          className={`${secao} border-t border-site-linha`}
        >
          <div className={caixa}>
            <div className="revelar">
              <TituloSecao
                id="titulo-como"
                titulo="Como funciona"
                texto="Três passos, do primeiro “oi” do cliente até a resposta. Sem nada técnico do seu lado."
              />
            </div>
            <ol className="relative mt-14 grid gap-12 lg:grid-cols-3 lg:gap-8">
              {/* linha que liga os passos */}
              <span
                aria-hidden
                className="absolute top-6 bottom-6 left-6 w-px bg-gradient-to-b from-site-azul/40 via-site-azul/20 to-transparent lg:top-6 lg:right-[16%] lg:bottom-auto lg:left-[16%] lg:h-px lg:w-auto lg:bg-gradient-to-r"
              />
              {[
                {
                  titulo: "O cliente chama no WhatsApp",
                  texto:
                    "Ele escreve para o número da sua empresa, como sempre fez.",
                  cena: <CenaMensagem />,
                },
                {
                  titulo: "A IA entende e responde",
                  texto:
                    "A inteligência artificial interpreta a mensagem e responde com as informações do seu negócio.",
                  cena: <CenaIa />,
                },
                {
                  titulo: "Sua empresa ganha agilidade",
                  texto:
                    "O cliente é atendido na hora e a sua equipe acompanha tudo, entrando quando precisar.",
                  cena: <CenaResposta />,
                },
              ].map((p, i) => (
                <li
                  key={p.titulo}
                  className="revelar relative pl-16 lg:pl-0"
                  style={{ transitionDelay: `${i * 90}ms` }}
                >
                  <span className="absolute top-0 left-0 grid size-12 place-items-center rounded-full border border-site-azul/25 bg-white font-site-titulo text-[17px] font-semibold text-site-azul shadow-[0_0_0_6px_#fff] lg:relative">
                    {i + 1}
                  </span>
                  <h3 className="mt-1 text-[20px] font-semibold text-site-marinho lg:mt-6">
                    {p.titulo}
                  </h3>
                  <p className="mt-2 max-w-sm text-[15.5px] leading-relaxed text-site-texto">
                    {p.texto}
                  </p>
                  <div className="mt-6">{p.cena}</div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ───────── DEMONSTRAÇÃO ───────── */}
        <section
          id="demonstracao"
          aria-labelledby="titulo-demonstracao"
          className={`${secao} bg-site-fundo`}
        >
          <div className={`${caixa} revelar`}>
            <Demonstracao />
          </div>
        </section>

        {/* ───────── PLANOS ───────── */}
        <section id="planos" aria-labelledby="titulo-planos" className={secao}>
          <div className={caixa}>
            <div className="revelar">
              <TituloSecao
                id="titulo-planos"
                centro
                titulo="Planos para cada momento do seu negócio"
                texto="Assinatura mensal. Valores e recursos de cada plano estão sendo finalizados: fale com a gente e saiba qual combina com a sua empresa."
              />
            </div>
            <ul className="mt-14 grid items-stretch gap-6 lg:grid-cols-3 lg:gap-7">
              {PLANOS.map((p) => (
                <CartaoPlano key={p.id} plano={p} />
              ))}
            </ul>
          </div>
        </section>

        {/* ───────── SOBRE ───────── */}
        <section
          id="sobre"
          aria-labelledby="titulo-sobre"
          className={`${secao} border-t border-site-linha`}
        >
          <div
            className={`${caixa} grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20`}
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
              {CONTATO.email && (
                <li>
                  <a
                    href={`mailto:${CONTATO.email}`}
                    className="text-site-texto transition-colors hover:text-site-azul"
                  >
                    {CONTATO.email}
                  </a>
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

function CartaoPlano({ plano }: { plano: Plano }) {
  const destaque = !!plano.recomendado;
  return (
    <li
      className={`revelar relative flex flex-col rounded-[24px] bg-white p-7 sm:p-8 ${
        destaque
          ? "border-2 border-site-azul shadow-[0_30px_60px_-34px_rgb(26_93_240/0.55)] lg:-my-3 lg:py-11"
          : "border border-site-linha"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[20px] font-semibold text-site-marinho">
          {plano.nome}
        </h3>
        {destaque && (
          <span className="rounded-full bg-site-azul-claro px-3 py-1 text-[12.5px] font-semibold text-site-azul">
            Recomendado
          </span>
        )}
      </div>
      <p className="mt-3 min-h-[3.2em] text-[15.5px] leading-relaxed text-site-texto">
        {plano.descricao}
      </p>

      <div className="mt-7 border-t border-site-linha pt-6">
        {plano.precoMensal === null ? (
          <>
            <p className="font-site-titulo text-[21px] font-semibold text-site-marinho">
              Valor a definir
            </p>
            <p className="mt-1 text-[13.5px] text-site-texto">
              Preço mensal em definição
            </p>
          </>
        ) : (
          <p className="font-site-titulo text-site-marinho">
            <span className="text-[15px] align-top">R$ </span>
            <span className="text-[40px] font-semibold tracking-tight">
              {plano.precoMensal.toLocaleString("pt-BR")}
            </span>
            <span className="text-[15px] text-site-texto">/mês</span>
          </p>
        )}
      </div>

      <div className="mt-6 flex-1">
        {plano.recursos.length > 0 ? (
          <ul className="space-y-3">
            {plano.recursos.map((r) => (
              <li
                key={r}
                className="flex gap-3 text-[15.5px] text-site-marinho"
              >
                <Check
                  className="mt-0.5 size-5 shrink-0 text-site-azul"
                  strokeWidth={2.2}
                />{" "}
                {r}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-3 rounded-xl border border-dashed border-site-linha px-4 py-3.5 text-[14.5px] text-site-texto">
            <MessageCircleMore
              className="size-5 shrink-0 text-site-texto/70"
              strokeWidth={1.8}
            />
            Lista de recursos em definição
          </p>
        )}
      </div>

      <Botao
        href={linkWhatsapp(MENSAGENS.plano(plano.nome))}
        externo
        variante={destaque ? "primario" : "secundario"}
        className="mt-8 w-full"
      >
        Quero o {plano.nome}
      </Botao>
    </li>
  );
}

/* ── cenas pequenas do "Como funciona" (só ilustração) ── */

function CenaMensagem() {
  return (
    <div
      aria-hidden
      className="fundo-conversa max-w-sm rounded-2xl border border-site-linha p-4"
    >
      <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-tr-md bg-[#d9fdd3] px-3.5 py-2.5 text-[14px] text-[#14261b] shadow-[0_1px_1px_rgb(23_28_51/0.06)]">
        Oi! Vocês abrem amanhã de manhã?
        <span className="mt-1 block text-right text-[11px] text-site-texto/80">
          07:48
        </span>
      </div>
    </div>
  );
}

function CenaIa() {
  return (
    <div
      aria-hidden
      className="max-w-sm rounded-2xl border border-site-linha bg-white p-4"
    >
      <p className="flex items-center gap-2 text-[13px] font-semibold text-site-marinho">
        <span className="grid size-6 place-items-center rounded-md bg-site-azul text-white">
          <Cpu className="size-3.5" strokeWidth={2.2} />
        </span>
        A IA entendeu:
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {["Horário de funcionamento", "Amanhã", "Manhã"].map((t) => (
          <span
            key={t}
            className="rounded-full bg-site-azul-claro px-3 py-1 text-[12.5px] font-medium text-site-azul"
          >
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

function CenaResposta() {
  return (
    <div
      aria-hidden
      className="fundo-conversa max-w-sm rounded-2xl border border-site-linha p-4"
    >
      <div className="w-fit max-w-[92%] rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 text-[14px] text-site-marinho shadow-[0_1px_1px_rgb(23_28_51/0.06)]">
        Bom dia! Abrimos amanhã às 8h. Quer que eu já reserve um horário para
        você?
        <span className="mt-1 block text-right text-[11px] text-site-texto/80">
          07:48
        </span>
      </div>
    </div>
  );
}
