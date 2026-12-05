"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BellRing,
  CalendarCheck2,
  CheckCheck,
  EllipsisVertical,
  Lock,
  Camera,
  Mic,
  Paperclip,
  Phone,
  Pizza,
  RotateCcw,
  Shuffle,
  SendHorizontal,
  ShoppingBag,
  Smile,
  Stethoscope,
  UtensilsCrossed,
  Video,
} from "lucide-react";
import { DEMONSTRACAO, type CategoriaDemo, type CenarioDemo, type EfeitoDemo } from "@/lib/site/conteudo";
import { useArrastarComMouse } from "./arrastar";
import { FotoPerfil } from "./foto-perfil";

/**
 * SIMULAÇÃO (27/11/2026): cópia do WhatsApp escuro, com o fundo de desenhos. O visitante é o
 * CLIENTE: toca numa mensagem pronta, ela vai para a caixa de escrever (que não deixa digitar) e
 * ele clica em enviar, como no WhatsApp de verdade. A IA fica
 * 2 segundos "digitando…" (no balão e no topo, no lugar de "online") e responde; quando é o caso,
 * marca na agenda ou, "no dia seguinte", retoma a conversa sozinha (follow-up). Respostas
 * pré-programadas: nada é enviado a lugar nenhum.
 */
type Item =
  | { tipo: "eu"; texto: string; hora: string }
  | { tipo: "ela"; texto: string; hora: string; etiqueta?: string }
  | { tipo: "agenda"; efeito: Extract<EfeitoDemo, { tipo: "agenda" }> }
  | { tipo: "pulo"; texto: string };

const ICONES: Record<string, typeof Pizza> = { restaurantes: UtensilsCrossed, clinicas: Stethoscope, lojas: ShoppingBag };

/** Sorteia um exemplo da categoria, diferente do atual quando dá (02/12/2026). */
function sortear(cat: CategoriaDemo, atual?: string): CenarioDemo {
  const opcoes = cat.exemplos.filter((e) => e.id !== atual);
  const lista = opcoes.length ? opcoes : cat.exemplos;
  return lista[Math.floor(Math.random() * lista.length)];
}
/** Quanto tempo a IA fica "digitando" antes de cada resposta (ms). */
const DIGITANDO_MS = 2000;

function horaAgora() {
  return new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * `inicial` (04/12/2026): o exemplo do nicho, que já abre na simulação (/contabilidade, /clinicas…);
 * `categoriaInicial` marca a aba dela ("" = nenhuma). Sem nada, abre no 1º exemplo, como antes.
 */
export function Demonstracao({ inicial, categoriaInicial }: { inicial?: CenarioDemo; categoriaInicial?: string } = {}) {
  // começa no 1º exemplo (igual no servidor e no navegador); cada clique numa categoria sorteia outro
  const [categoriaId, setCategoriaId] = useState(inicial ? (categoriaInicial ?? "") : DEMONSTRACAO[0].id);
  const [cenarioId, setCenarioId] = useState(inicial?.id ?? DEMONSTRACAO[0].exemplos[0].id);
  const categoria = DEMONSTRACAO.find((c) => c.id === categoriaId) ?? DEMONSTRACAO[0];
  const cenario: CenarioDemo = (inicial && cenarioId === inicial.id ? inicial : null) ?? categoria.exemplos.find((c) => c.id === cenarioId) ?? categoria.exemplos[0];
  const [itens, setItens] = useState<Item[]>(() => [{ tipo: "ela", texto: cenario.saudacao, hora: "" }]);
  const [feitas, setFeitas] = useState<string[]>([]);
  const [digitando, setDigitando] = useState(false);
  // trava as mensagens prontas até a última resposta (inclusive o follow-up) chegar
  const [ocupado, setOcupado] = useState(false);
  /** A mensagem pronta escolhida, já escrita na caixa, esperando o "enviar". */
  const [escolhida, setEscolhida] = useState<CenarioDemo["perguntas"][number] | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const fileira = useRef<HTMLDivElement>(null);
  useArrastarComMouse(fileira);
  const relogios = useRef<ReturnType<typeof setTimeout>[]>([]);

  // rola só a conversa (nunca a página) até a última mensagem. No celular (03/12/2026) a conversa não
  // rola com o dedo: o dedo sempre desce a página, sem "prender" dentro da simulação.
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [itens, digitando]);
  useEffect(() => {
    const r = relogios.current;
    return () => r.forEach(clearTimeout);
  }, []);

  const depois = (ms: number, f: () => void) => {
    relogios.current.push(setTimeout(f, ms));
  };

  /** Recomeça a conversa com `novo` (outro exemplo ou o mesmo). */
  function trocar(novo: CenarioDemo, catId = categoriaId) {
    relogios.current.forEach(clearTimeout);
    relogios.current = [];
    setCategoriaId(catId);
    setCenarioId(novo.id);
    setItens([{ tipo: "ela", texto: novo.saudacao, hora: horaAgora() }]);
    setFeitas([]);
    setDigitando(false);
    setOcupado(false);
    setEscolhida(null);
  }

  /** Clicar em "enviar" manda a mensagem que está na caixa. */
  function enviar() {
    const pronta = escolhida;
    if (ocupado || !pronta) return;
    setEscolhida(null);
    setOcupado(true);
    setItens((l) => [...l, { tipo: "eu", texto: pronta.pergunta, hora: horaAgora() }]);
    setFeitas((f) => [...f, pronta.pergunta]);
    const inicio = 350;
    depois(inicio, () => setDigitando(true));
    depois(inicio + DIGITANDO_MS, () => {
      setDigitando(false);
      setItens((l) => [...l, { tipo: "ela", texto: pronta.resposta, hora: horaAgora() }]);
      const ef = pronta.efeito;
      if (ef?.tipo === "agenda") {
        depois(700, () => {
          setItens((l) => [...l, { tipo: "agenda", efeito: ef }]);
          setOcupado(false);
        });
      } else if (ef?.tipo === "followup") {
        depois(1100, () => setItens((l) => [...l, { tipo: "pulo", texto: ef.depois }]));
        depois(1700, () => setDigitando(true));
        depois(1700 + DIGITANDO_MS, () => {
          setDigitando(false);
          setOcupado(false);
          setItens((l) => [...l, { tipo: "ela", texto: ef.mensagem, hora: ef.depois.split(", ").pop() ?? "", etiqueta: "Follow-up automático" }]);
        });
      } else {
        setOcupado(false);
      }
    });
  }

  const restantes = cenario.perguntas.filter((p) => !feitas.includes(p.pergunta));

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_420px] lg:gap-16">
      <div className="lg:pt-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#f5c46b]/50 bg-[#f5c46b]/10 px-3 py-1 text-[13px] font-semibold text-[#ffd279]">Simulação</span>
        <h2 id="titulo-demonstracao" className="mt-4 text-[28px] font-semibold text-white sm:text-[36px] lg:text-[42px]">
          Experimente uma conversa
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-[#aab4c8]">
          Aqui <b className="font-semibold text-white">você é o cliente</b>. Escolha um tipo de negócio, toque numa mensagem pronta (ela vai para a caixa de texto) e clique
          em enviar. A IA responde sozinha, como faria no WhatsApp da empresa.
        </p>
        <ul className="mt-5 space-y-2.5 text-[15px] text-[#aab4c8]">
          <li className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#1e8e3e]/20 text-[#4ade80]">
              <CalendarCheck2 className="size-4.5" />
            </span>
            <span>
              Peça um horário 📅 e veja a IA <b className="font-semibold text-white">marcar na agenda</b>.
            </span>
          </li>
          <li className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-site-azul/20 text-[#8fb2ff]">
              <BellRing className="size-4.5" />
            </span>
            <span>
              Diga que vai pensar 🔔 e veja a IA <b className="font-semibold text-white">retomar a conversa depois</b>.
            </span>
          </li>
        </ul>
        <p className="mt-4 text-[13.5px] text-[#8b95ab]">Demonstração com respostas de exemplo: nada aqui é enviado para nenhum lugar.</p>

        <div role="tablist" aria-label="Tipo de negócio" className="mt-8 grid grid-cols-3 gap-2.5 sm:max-w-md">
          {DEMONSTRACAO.map((c) => {
            const Icone = ICONES[c.id] ?? ShoppingBag;
            const sel = c.id === categoriaId;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={sel}
                aria-controls="conversa-demo"
                onClick={() => trocar(sortear(c, cenario.id), c.id)}
                className={`botao-site flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-2 text-[14.5px] font-semibold ${
                  sel
                    ? "border-site-azul bg-site-azul text-white"
                    : "border-white/15 bg-white/5 text-white hover:border-site-azul hover:bg-site-azul/20"
                }`}
              >
                <Icone className="size-6" strokeWidth={1.9} />
                {c.nome}
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-[#8b95ab]">
          <span>
            Exemplo: <b className="font-semibold text-white">{cenario.tipo}</b>
          </span>
          {categoria.exemplos.length > 1 && DEMONSTRACAO.some((c) => c.id === categoriaId) && (
            <button type="button" onClick={() => trocar(sortear(categoria, cenario.id))} className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-[#7aa2ff] hover:text-white">
              <Shuffle className="size-4" aria-hidden /> Ver outro exemplo
            </button>
          )}
        </p>
      </div>

      {/* o celular: WhatsApp escuro */}
      <div className="mx-auto w-full max-w-[420px] rounded-[34px] bg-[#0b0d0e] p-2.5 shadow-[0_40px_80px_-40px_rgb(11_20_26/0.8)]">
        <div id="conversa-demo" role="tabpanel" aria-labelledby="titulo-demonstracao" className="flex h-[620px] max-h-[80dvh] flex-col overflow-hidden rounded-[26px] bg-[#0b141a]">
          {/* topo */}
          <div className="flex items-center gap-2 bg-[#202c33] px-2.5 py-2 text-[#e9edef]">
            <ArrowLeft className="size-5 shrink-0 text-[#aebac1]" aria-hidden />
            <FotoPerfil id={cenario.id} foto={cenario.foto} />
            <div className="min-w-0 flex-1 pl-1">
              <p className="truncate text-[15.5px] leading-tight font-medium">{cenario.contato}</p>
              <p className={`text-[12px] leading-tight transition-colors ${digitando ? "text-[#00a884]" : "text-[#8696a0]"}`}>{digitando ? "digitando…" : "online"}</p>
            </div>
            <Video className="size-5 shrink-0 text-[#aebac1]" aria-hidden />
            <Phone className="ml-2 size-[18px] shrink-0 text-[#aebac1]" aria-hidden />
            <button type="button" onClick={() => trocar(cenario)} aria-label="Recomeçar a conversa" className="grid size-9 shrink-0 place-items-center rounded-full text-[#aebac1] hover:bg-white/10">
              <RotateCcw className="size-[18px]" />
            </button>
            <EllipsisVertical className="size-5 shrink-0 text-[#aebac1]" aria-hidden />
          </div>

          {/* conversa */}
          <div ref={lista} aria-live="polite" className="wa-fundo wa-sem-barra flex-1 space-y-1.5 overflow-y-hidden px-3.5 py-3 lg:overflow-y-auto lg:overscroll-contain">
            <p className="mx-auto mb-2 w-fit rounded-lg bg-[#182229] px-3 py-1 text-[11.5px] font-medium text-[#8696a0]">HOJE</p>
            <p className="mx-auto mb-3 flex max-w-[92%] items-start gap-1.5 rounded-lg bg-[#182229] px-3 py-1.5 text-center text-[11.5px] leading-snug text-[#ffd279]">
              <Lock className="mt-0.5 size-3 shrink-0" /> Simulação: as respostas são de exemplo e nada é enviado para nenhum lugar.
            </p>
            {itens.map((m, i) => {
              if (m.tipo === "pulo") {
                return (
                  <p key={i} className="bolha-entra mx-auto my-3 flex w-fit items-center gap-1.5 rounded-lg bg-[#182229] px-3 py-1 text-[11.5px] font-semibold text-[#53bdeb]">
                    <BellRing className="size-3.5" /> {m.texto.toUpperCase()}
                  </p>
                );
              }
              if (m.tipo === "agenda") {
                return (
                  <div key={i} className="bolha-entra mx-auto my-2 w-[88%] rounded-xl bg-white p-3 shadow-[0_12px_30px_-14px_rgb(0_0_0/0.8)]">
                    <p className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-wide text-[#1e8e3e] uppercase">
                      <CalendarCheck2 className="size-4" /> Marcado na agenda
                    </p>
                    <p className="mt-1 text-[14.5px] font-semibold text-site-marinho">{m.efeito.titulo}</p>
                    <p className="text-[13px] text-site-texto">
                      {m.efeito.quando} · {m.efeito.onde}
                    </p>
                    <p className="mt-1.5 text-[11px] text-site-texto/80">A IA marcou sozinha, sem ninguém da equipe.</p>
                  </div>
                );
              }
              const eu = m.tipo === "eu";
              return (
                <div key={i} className={`bolha-entra flex ${eu ? "justify-end" : "justify-start"}`}>
                  <div
                    data-lado={eu ? "eu" : "ela"}
                    className={`wa-bolha relative flow-root max-w-[82%] rounded-lg px-2.5 pt-1.5 pb-1 text-[14.5px] leading-snug text-[#e9edef] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)] ${
                      eu ? "rounded-tr-none bg-[#005c4b]" : "rounded-tl-none bg-[#202c33]"
                    }`}
                  >
                    {m.tipo === "ela" && m.etiqueta && (
                      <span className="mb-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-[#53bdeb]">
                        <BellRing className="size-3" /> {m.etiqueta}
                      </span>
                    )}
                    <span className="break-words whitespace-pre-wrap">{m.texto}</span>
                    <span className={`float-right mt-1.5 ml-2 flex items-center gap-0.5 text-[10.5px] ${eu ? "text-[#ffffff99]" : "text-[#8696a0]"}`}>
                      {m.hora}
                      {eu && <CheckCheck className="size-3.5 text-[#53bdeb]" />}
                    </span>
                  </div>
                </div>
              );
            })}
            {digitando && (
              <div className="flex justify-start" aria-label="A empresa está digitando">
                <span data-lado="ela" className="wa-bolha digitando relative inline-flex gap-1 rounded-lg rounded-tl-none bg-[#202c33] px-3.5 py-3">
                  <span className="size-1.5 rounded-full bg-[#8696a0]" />
                  <span className="size-1.5 rounded-full bg-[#8696a0]" />
                  <span className="size-1.5 rounded-full bg-[#8696a0]" />
                </span>
              </div>
            )}
          </div>

          {/* mensagens prontas: tocar já envia. Elas quebram linha, então todas aparecem inteiras */}
          <div className="border-t border-[#222d34] bg-[#111b21] px-3 pt-2.5 pb-3">
            {restantes.length > 0 ? (
              <>
                <p className="mb-2 flex items-center justify-between text-[11.5px] font-medium text-[#8696a0]">
                  <span>Toque numa mensagem para escrever:</span>
                  <span aria-hidden>arraste ↔</span>
                </p>
                <div ref={fileira} className="fileira-sugestoes wa-sem-barra -mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
                  {restantes.map((p) => (
                    <button
                      key={p.pergunta}
                      type="button"
                      disabled={ocupado}
                      onClick={() => setEscolhida(p)}
                      aria-pressed={escolhida?.pergunta === p.pergunta}
                      className={`shrink-0 rounded-full border px-3.5 py-2 text-left text-[13px] leading-snug font-medium whitespace-nowrap transition-[border-color,background-color,opacity,transform] duration-200 hover:border-[#00a884] hover:bg-[#00a884]/15 active:scale-[0.97] disabled:opacity-40 ${
                        escolhida?.pergunta === p.pergunta ? "border-[#00a884] bg-[#00a884]/20 text-[#e9edef]" : "border-[#2a3942] bg-[#202c33] text-[#d1d7db]"
                      }`}
                    >
                      {p.efeito?.tipo === "agenda" && "📅 "}
                      {p.efeito?.tipo === "followup" && "🔔 "}
                      {p.pergunta}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button type="button" onClick={() => trocar(cenario)} disabled={ocupado} className="flex min-h-10 items-center gap-2 text-[13px] font-semibold text-[#00a884] disabled:opacity-40">
                <RotateCcw className="size-4" /> Recomeçar a conversa
              </button>
            )}
          </div>

          {/* caixa de escrever: não deixa digitar; a mensagem tocada aparece aqui e o botão verde envia */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              enviar();
            }}
            className="flex items-end gap-2 bg-[#111b21] px-2 pt-1 pb-2.5"
          >
            <div className="flex min-h-11 flex-1 items-center gap-2 rounded-3xl bg-[#2a3942] px-3 text-[#8696a0]">
              <Smile className="size-5 shrink-0" aria-hidden />
              <input
                readOnly
                value={escolhida?.pergunta ?? ""}
                placeholder="Toque numa mensagem acima"
                aria-label="Mensagem (escolha uma das mensagens prontas)"
                className="min-w-0 flex-1 cursor-default truncate bg-transparent py-2.5 text-[15px] text-[#e9edef] outline-none placeholder:text-[#8696a0]"
              />
              <Paperclip className="size-5 shrink-0 -rotate-45" aria-hidden />
              {!escolhida && <Camera className="size-5 shrink-0" aria-hidden />}
            </div>
            <button
              type="submit"
              disabled={!escolhida || ocupado}
              aria-label="Enviar"
              className={`grid size-11 shrink-0 place-items-center rounded-full bg-[#00a884] text-[#0b141a] transition-shadow disabled:cursor-default ${escolhida ? "enviar-pisca shadow-[0_0_0_4px_rgb(0_168_132/0.3)]" : ""}`}
            >
              {escolhida ? <SendHorizontal className="size-5" /> : <Mic className="size-5" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
