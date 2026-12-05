"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Camera,
  Check,
  CheckCheck,
  Clock3,
  EllipsisVertical,
  Mic,
  Paperclip,
  Phone,
  Video,
} from "lucide-react";
import { FotoPerfil } from "./foto-perfil";

type Msg = { de: "cliente" | "ia"; texto: string; hora: string };
type Conversa = {
  id: string;
  nome: string;
  foto?: { emoji: string; de: string; ate: string };
  relogio: string;
  mensagens: Msg[];
};

/**
 * A conversa do topo (03/12/2026, pedido do Matheus): 5 conversas de exemplo, de negócios diferentes,
 * que rodam em sequência e voltam ao começo. Entre o fim de uma e o começo da outra, 5 segundos.
 * As mensagens ocupam um espaço fixo (nada pula na tela) e aparecem uma depois da outra.
 */
const CONVERSAS: Conversa[] = [
  {
    id: "pizzaria",
    nome: "Pizzaria Bella Massa",
    relogio: "23:13",
    mensagens: [
      {
        de: "cliente",
        texto: "Boa noite! Ainda dá tempo de pedir?",
        hora: "23:12",
      },
      {
        de: "ia",
        texto:
          "Boa noite! Dá sim, recebemos pedidos até as 23h30. O que vai ser hoje?",
        hora: "23:12",
      },
      {
        de: "cliente",
        texto: "Uma grande de calabresa, para entrega",
        hora: "23:13",
      },
      {
        de: "ia",
        texto:
          "Anotado! Me passa o seu nome e o endereço, que eu confirmo o total com a taxa e o tempo de entrega.",
        hora: "23:13",
      },
    ],
  },
  {
    id: "odonto",
    nome: "Sorriso Odontologia",
    relogio: "06:41",
    mensagens: [
      {
        de: "cliente",
        texto: "Bom dia! Vocês fazem clareamento?",
        hora: "06:40",
      },
      {
        de: "ia",
        texto:
          "Bom dia! Fazemos sim 😊 Primeiro é uma avaliação rápida com a dentista, para ver o melhor tipo para você.",
        hora: "06:40",
      },
      { de: "cliente", texto: "Tem horário amanhã de manhã?", hora: "06:41" },
      {
        de: "ia",
        texto: "Tenho às 9h e às 10h30. Qual fica melhor para você?",
        hora: "06:41",
      },
    ],
  },
  {
    id: "estetica",
    nome: "Studio Bella Pele",
    foto: { emoji: "💆‍♀️", de: "#f9a8d4", ate: "#db2777" },
    relogio: "21:05",
    mensagens: [
      {
        de: "cliente",
        texto: "Oi! Quanto custa a limpeza de pele?",
        hora: "21:04",
      },
      {
        de: "ia",
        texto:
          "Oi! A limpeza de pele completa sai por R$ 120 e dura cerca de 1 hora.",
        hora: "21:04",
      },
      { de: "cliente", texto: "Dá para sábado?", hora: "21:05" },
      {
        de: "ia",
        texto:
          "Dá sim! Sábado tenho 10h e 14h. Quer que eu reserve um deles para você?",
        hora: "21:05",
      },
    ],
  },
  {
    id: "academia",
    nome: "Academia Força Total",
    foto: { emoji: "🏋️", de: "#fdba74", ate: "#ea580c" },
    relogio: "05:52",
    mensagens: [
      { de: "cliente", texto: "Que horas vocês abrem hoje?", hora: "05:51" },
      {
        de: "ia",
        texto: "Bom dia! Hoje abrimos às 6h e fechamos às 23h 💪",
        hora: "05:51",
      },
      { de: "cliente", texto: "Tem aula experimental?", hora: "05:52" },
      {
        de: "ia",
        texto:
          "Tem, e é grátis! Me diz seu nome e o melhor dia, que eu já deixo agendada.",
        hora: "05:52",
      },
    ],
  },
  {
    id: "petshop",
    nome: "Pet Feliz",
    foto: { emoji: "🐶", de: "#86efac", ate: "#16a34a" },
    relogio: "13:27",
    mensagens: [
      {
        de: "cliente",
        texto: "Vocês buscam o cachorro em casa para o banho?",
        hora: "13:26",
      },
      {
        de: "ia",
        texto:
          "Buscamos sim! O leva e traz é grátis no bairro. Qual o porte do seu pet?",
        hora: "13:26",
      },
      { de: "cliente", texto: "Médio, é um beagle", hora: "13:27" },
      {
        de: "ia",
        texto:
          "Perfeito! Banho e tosa para porte médio: R$ 75. Posso marcar para amanhã às 14h?",
        hora: "13:27",
      },
    ],
  },
];
/** Tempo entre o fim de uma conversa e o começo da próxima. */
const PAUSA_ENTRE = 5_000;

/** Quando cada mensagem aparece (ms) e quando a IA começa a "digitar" antes da sua. */
function tempos(msgs: Msg[]) {
  let t = 500;
  return msgs.map((m, i) => {
    let digitando: number | null = null;
    if (i > 0) {
      if (m.de === "ia") {
        digitando = t + 600;
        t += 2400;
      } else t += 1500;
    }
    return { mostra: t, digitando };
  });
}

/** `conversas`: as do nicho (04/12/2026); sem nada, as 5 de exemplo da página principal. */
export function ConversaHero({ conversas = CONVERSAS }: { conversas?: Conversa[] } = {}) {
  const [visiveis, setVisiveis] = useState(0);
  const [digitando, setDigitando] = useState<number | null>(null);
  const [atual, setAtual] = useState(0);
  // só roda enquanto o celular está na tela (no celular ele fica mais abaixo)
  const [naTela, setNaTela] = useState(false);
  const figura = useRef<HTMLElement>(null);
  // `atual` só cresce (com uma conversa só, ela recomeça do mesmo jeito)
  const conversa = conversas[atual % conversas.length];

  useEffect(() => {
    const el = figura.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setNaTela(e.isIntersecting), {
      threshold: 0.35,
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!naTela) return;
    const relogios: ReturnType<typeof setTimeout>[] = [];
    relogios.push(
      setTimeout(() => {
        setVisiveis(0);
        setDigitando(null);
      }, 0),
    );
    const t = tempos(conversas[atual % conversas.length].mensagens);
    t.forEach(({ mostra, digitando: d }, i) => {
      if (d !== null) relogios.push(setTimeout(() => setDigitando(i), d));
      relogios.push(
        setTimeout(() => {
          setDigitando(null);
          setVisiveis(i + 1);
        }, mostra),
      );
    });
    // terminou: espera 5 segundos e passa para a próxima conversa (depois da última, volta à primeira)
    relogios.push(
      setTimeout(
        () => setAtual((a) => a + 1),
        t[t.length - 1].mostra + PAUSA_ENTRE,
      ),
    );
    return () => relogios.forEach(clearTimeout);
  }, [naTela, atual, conversas]);

  return (
    <figure
      ref={figura}
      className="relative mx-auto w-full max-w-105 lg:max-w-[clamp(380px,46svh,540px)]"
      aria-label="Exemplo ilustrativo de uma conversa no WhatsApp atendida pela IA da SYN"
    >
      <div className="relative">
        {/* o celular: WhatsApp escuro, igual ao da simulação */}
        <div className="rounded-[34px] bg-[#0b0d0e] p-2.5 shadow-[0_40px_80px_-40px_rgb(11_20_26/0.8)]">
          <div className="overflow-hidden rounded-[26px] bg-[#0b141a]">
            {/* barra de status do celular */}
            <div
              aria-hidden
              className="flex items-center justify-between bg-[#202c33] px-5 pt-2 pb-0.5 text-[11.5px] font-semibold text-[#e9edef]"
            >
              <span>{conversa.relogio}</span>
              <span className="mx-auto h-4 w-20 rounded-full bg-black/70" />
              <span className="flex items-center gap-1.5">
                <span className="flex items-end gap-[2px]">
                  <span className="h-1.5 w-[3px] rounded-sm bg-current" />
                  <span className="h-2 w-[3px] rounded-sm bg-current" />
                  <span className="h-2.5 w-[3px] rounded-sm bg-current" />
                  <span className="h-3 w-[3px] rounded-sm bg-current" />
                </span>
                <span className="relative h-2.5 w-5 rounded-[3px] border border-current p-[1px]">
                  <span className="block h-full w-3/4 rounded-[1px] bg-current" />
                </span>
              </span>
            </div>
            {/* topo da conversa */}
            <div className="flex items-center gap-2 bg-[#202c33] px-2.5 py-2 text-[#e9edef]">
              <ArrowLeft
                className="size-5 shrink-0 text-[#aebac1]"
                aria-hidden
              />
              <FotoPerfil
                key={conversa.id}
                id={conversa.id}
                foto={conversa.foto}
              />
              <div className="min-w-0 flex-1 pl-1">
                <p className="truncate text-[15.5px] leading-tight font-medium">
                  {conversa.nome}
                </p>
                <p
                  className={`text-[12px] leading-tight transition-colors ${digitando !== null ? "text-[#00a884]" : "text-[#8696a0]"}`}
                >
                  {digitando !== null ? "digitando…" : "online"}
                </p>
              </div>
              <Video className="size-5 shrink-0 text-[#aebac1]" aria-hidden />
              <Phone
                className="ml-2 size-[18px] shrink-0 text-[#aebac1]"
                aria-hidden
              />
              <EllipsisVertical
                className="ml-1 size-5 shrink-0 text-[#aebac1]"
                aria-hidden
              />
            </div>

            {/* mensagens */}
            <ol
              key={conversa.id}
              className="wa-fundo flex h-[420px] flex-col gap-2 overflow-hidden px-3.5 py-4 sm:h-[440px] lg:h-[clamp(240px,calc(100svh-335px),700px)]"
              aria-live="off"
            >
              <li className="mx-auto mb-1 w-fit rounded-lg bg-[#182229] px-3 py-1 text-[11.5px] font-medium text-[#8696a0]">
                HOJE
              </li>
              {conversa.mensagens.map((m, i) => {
                const mostrar = i < visiveis;
                const ia = m.de === "ia";
                return (
                  <li
                    key={i}
                    className={`flex ${ia ? "justify-start" : "justify-end"}`}
                  >
                    <div className="relative max-w-[84%]">
                      {/* "digitando…" aparece no lugar da bolha, antes dela */}
                      {digitando === i && (
                        <span
                          data-lado="ela"
                          className="wa-bolha digitando absolute top-0 left-0 inline-flex gap-1 rounded-lg rounded-tl-none bg-[#202c33] px-3.5 py-3"
                          aria-hidden
                        >
                          <span className="size-1.5 rounded-full bg-[#8696a0]" />
                          <span className="size-1.5 rounded-full bg-[#8696a0]" />
                          <span className="size-1.5 rounded-full bg-[#8696a0]" />
                        </span>
                      )}
                      <div
                        data-lado={ia ? "ela" : "eu"}
                        className={`wa-bolha relative flow-root rounded-lg px-2.5 pt-1.5 pb-1 text-[14.5px] leading-snug text-[#e9edef] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)] transition-[opacity,transform] duration-300 ${
                          ia
                            ? "rounded-tl-none bg-[#202c33]"
                            : "rounded-tr-none bg-[#005c4b]"
                        } ${mostrar ? "opacity-100" : "translate-y-1.5 opacity-0"}`}
                      >
                        {ia && (
                          <span className="mb-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-[#53bdeb]">
                            <Bot className="size-3.5" strokeWidth={2.2} />{" "}
                            Respondido pela IA
                          </span>
                        )}
                        {m.texto}
                        <span
                          className={`float-right mt-1.5 ml-2 flex items-center gap-0.5 text-[10.5px] ${ia ? "text-[#8696a0]" : "text-[#ffffff99]"}`}
                        >
                          {m.hora}
                          {!ia && (
                            <CheckCheck
                              className="size-3.5 text-[#53bdeb]"
                              strokeWidth={2.2}
                            />
                          )}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {/* barra de escrever (enfeite) */}
            <div
              aria-hidden
              className="flex items-center gap-2 bg-[#0b141a] px-2 pt-1 pb-2.5"
            >
              <div className="flex min-h-10 flex-1 items-center gap-2 rounded-3xl bg-[#2a3942] px-3 text-[14px] text-[#8696a0]">
                <span className="text-[17px] leading-none">☺</span>
                <span className="flex-1">Mensagem</span>
                <Paperclip className="size-4.5 -rotate-45" />
                <Camera className="size-4.5" />
              </div>
              <span className="grid size-10 place-items-center rounded-full bg-[#00a884] text-[#0b141a]">
                <Mic className="size-4.5" />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 03/12/2026: sem balões flutuando; os dois pontos viram texto simples embaixo do celular */}
      <ul className="mt-6 grid grid-cols-2 gap-4 text-left lg:mt-4">
        <li className="flex items-start gap-2.5">
          <Check
            className="mt-0.5 size-4.5 shrink-0 text-[#1fa855]"
            strokeWidth={2.8}
            aria-hidden
          />
          <span className="leading-tight">
            <span className="block text-[14px] font-semibold text-site-marinho">
              Resposta na hora
            </span>
            <span className="block text-[12.5px] text-site-texto">
              em segundos, sem fila
            </span>
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <Clock3
            className="mt-0.5 size-4.5 shrink-0 text-site-azul"
            strokeWidth={2.4}
            aria-hidden
          />
          <span className="leading-tight">
            <span className="block text-[14px] font-semibold text-site-marinho">
              Atendimento 24 horas
            </span>
            <span className="block text-[12.5px] text-site-texto">
              de dia, de noite e no feriado
            </span>
          </span>
        </li>
      </ul>
      <figcaption className="mt-3 text-center text-[12.5px] text-site-texto">
        Exemplo ilustrativo de conversa.
      </figcaption>
    </figure>
  );
}
