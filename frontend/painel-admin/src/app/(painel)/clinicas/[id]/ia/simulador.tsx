"use client";

import { useContext, useEffect, useRef, useState, useTransition } from "react";
import { History, RotateCcw, Send } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { TextoWhatsapp } from "@/components/conversas/texto-whatsapp";
import { PerguntaNaLinha } from "@/components/pergunta-na-linha";
import { Aviso } from "@/components/ui";
import type { ConversaTeste } from "@/lib/conversa-teste";
import type { RespostaSimulacao } from "@/lib/simulador";

type Versao = {
  id: string;
  texto: string;
  publicadoEm: string;
  quem: string | null;
};

/** Espera a pessoa parar de digitar por este tempo antes de salvar o rascunho sozinho. */
const AUTOSALVAR_MS = 800;

/**
 * Prompt + conversa de teste (aba IA, modo IA). AO VIVO para todos (23/11/2026):
 *  - o rascunho se salva sozinho enquanto alguém digita e aparece para quem está na tela;
 *  - a conversa de teste é uma só por cliente (no servidor): todos veem a pergunta e a resposta;
 *  - borda verde neon quando o que está escrito é o prompt publicado (o que o WhatsApp usa).
 * O teste usa a IA de verdade (gasta tokens) e não vai para o WhatsApp nem para Conversas.
 */
export function Simulador({
  publicado,
  rascunho,
  rascunhoDeOutro,
  versoes,
  conversa,
  autosalvar,
  publicar,
  descartar,
  simular,
  recomecar,
}: {
  publicado: string;
  rascunho: string | null;
  /** "Breno, há 3 s" quando outra pessoa mexeu no rascunho há pouco. */
  rascunhoDeOutro: string | null;
  versoes: Versao[];
  conversa: ConversaTeste;
  autosalvar: (texto: string) => Promise<Resultado>;
  publicar: (texto: string) => Promise<Resultado>;
  descartar: () => Promise<Resultado>;
  simular: (p: {
    mensagem: string;
    prompt: string;
    versaoPrompt: "rascunho" | "publicado";
  }) => Promise<RespostaSimulacao>;
  recomecar: () => Promise<void>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const doServidor = rascunho ?? publicado;
  const [texto, setTexto] = useState(doServidor);
  // só salva o que ESTA pessoa digitou. Uma aba aberta que só acompanha o que os outros escrevem
  // nunca salva por cima (antes, uma aba antiga sobrescrevia o rascunho e o prompt "sumia").
  const [editei, setEditei] = useState(false);
  // último texto que veio do servidor: se eu não mexi desde então, acompanho o que os outros digitam
  const [visto, setVisto] = useState(doServidor);
  if (doServidor !== visto) {
    setVisto(doServidor);
    if (texto === visto || !editei) {
      setTexto(doServidor);
      setEditei(false);
    }
  }
  const [salvandoSozinho, setSalvandoSozinho] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(null);
  const [salvando, comecarSalvar] = useTransition();
  const [testar, setTestar] = useState<"rascunho" | "publicado">("rascunho");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState<
    "publicar" | "descartar" | null
  >(null);
  const fim = useRef<HTMLDivElement>(null);

  // salva o rascunho sozinho um instante depois que a pessoa para de digitar
  useEffect(() => {
    if (somenteLeitura || !editei || texto === doServidor || !texto.trim())
      return;
    const t = setTimeout(async () => {
      setSalvandoSozinho(true);
      setEditei(false);
      const r = await autosalvar(texto);
      setSalvandoSozinho(false);
      if (r?.erro) setResultado(r);
    }, AUTOSALVAR_MS);
    return () => clearTimeout(t);
  }, [texto, doServidor, autosalvar, somenteLeitura, editei]);

  // rola SÓ a caixa da conversa até o fim quando chega fala nova (03/12/2026: antes usava
  // scrollIntoView, que mexia na página inteira e fazia a tela "subir sozinha")
  const quantas = conversa.falas.length;
  useEffect(() => {
    const caixa = fim.current;
    if (caixa) caixa.scrollTo({ top: caixa.scrollHeight, behavior: "smooth" });
  }, [quantas, conversa.pensando, conversa.situacao]);

  // publicado vazio também vale (24/11/2026): a IA responde "crua", sem instruções do cliente
  const jaPublicou = !!publicado.trim() || versoes.length > 0;
  const publicadoNoAr = jaPublicou && texto === publicado;
  const estado =
    publicadoNoAr && !publicado.trim()
      ? "Publicado VAZIO: a IA responde sem instruções"
      : publicadoNoAr
        ? "Publicado: é o que a IA usa no WhatsApp"
        : !texto.trim()
          ? "Vazio: o publicado continua valendo"
          : salvandoSozinho || (editei && texto !== doServidor)
            ? "Salvando…"
            : "Rascunho salvo sozinho · ainda não publicado";

  const fazer = (trabalho: () => Promise<Resultado>) =>
    comecarSalvar(async () => {
      setResultado(await trabalho());
    });

  async function enviar() {
    const msg = mensagem.trim();
    // 03/12/2026: dá para mandar várias seguidas enquanto a IA espera/pensa (junta, como no WhatsApp)
    if (!msg || enviando) return;
    setMensagem("");
    setEnviando(true);
    await simular({
      mensagem: msg,
      prompt: testar === "rascunho" ? texto : publicado,
      versaoPrompt: testar,
    });
    setEnviando(false);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* esquerda: prompt */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-extrabold">Prompt</p>
          <span
            className={`rounded-full border-2 px-2 text-xs font-bold ${
              publicadoNoAr
                ? "border-ok bg-ok/20 text-tinta"
                : "border-contorno bg-superficie-2"
            }`}
          >
            {estado}
          </span>
        </div>
        {rascunhoDeOutro && !publicadoNoAr && (
          <p className="text-xs font-semibold text-tinta-suave">
            ✎ Editado agora por {rascunhoDeOutro}
          </p>
        )}
        {!publicadoNoAr && publicado.trim() && (
          <details
            open
            className="rounded-xl border-2 border-ok bg-ok/10 p-2 text-sm shadow-[0_0_10px_1px_color-mix(in_srgb,var(--ok)_35%,transparent)]"
          >
            <summary className="cursor-pointer font-bold">
              No ar agora: é este prompt que a IA está usando no WhatsApp
            </summary>
            <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs">
              {publicado}
            </pre>
          </details>
        )}
        <textarea
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setEditei(true);
          }}
          rows={18}
          maxLength={20_000}
          readOnly={somenteLeitura}
          aria-label="Prompt"
          // uma borda só: a neon; ao clicar, ela fica mais forte (sem o contorno do navegador por cima)
          style={{ outline: "none" }}
          // altura fixa e rolagem só dentro do campo (a página não rola junto)
          className={`h-[30rem] max-h-[70vh] min-h-48 w-full resize-y overflow-y-auto overscroll-contain rounded-xl border-2 bg-superficie p-3 font-mono text-sm transition-[box-shadow,border-color] duration-300 ${
            publicadoNoAr
              ? "border-ok shadow-[0_0_0_1px_var(--ok),0_0_14px_2px_color-mix(in_srgb,var(--ok)_45%,transparent)] focus:shadow-[0_0_0_3px_var(--ok),0_0_34px_10px_color-mix(in_srgb,var(--ok)_70%,transparent)]"
              : "border-contorno focus:border-tinta/40 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--tinta)_10%,transparent)]"
          }`}
          placeholder="Quem a IA é, o que a empresa oferece, preços, horários, tom de voz, o que NÃO fazer e quando chamar um humano."
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="botao botao-primario px-3 py-1.5 text-sm"
            disabled={salvando || somenteLeitura || publicadoNoAr}
            onClick={() => setConfirmando("publicar")}
          >
            Publicar
          </button>
          {!publicadoNoAr && jaPublicou && (
            <button
              type="button"
              className="botao botao-secundario px-3 py-1.5 text-sm"
              disabled={salvando || somenteLeitura}
              onClick={() => setConfirmando("descartar")}
            >
              Voltar ao publicado
            </button>
          )}
        </div>
        {confirmando && (
          <PerguntaNaLinha
            pergunta={
              confirmando === "publicar"
                ? texto.trim()
                  ? "Publicar este prompt? A partir da próxima mensagem, a IA responde no WhatsApp seguindo ele (no modo IA)."
                  : "Publicar o prompt VAZIO? A IA passa a responder “crua”, sem nenhuma instrução do cliente (só o comportamento de Configurações, a agenda e a base de dados, se houver)."
                : "Jogar fora o rascunho e voltar ao prompt publicado?"
            }
            aoCancelar={() => setConfirmando(null)}
            sim={
              <button
                type="button"
                className="botao botao-primario px-3 py-1 text-sm"
                disabled={salvando}
                onClick={() => {
                  const qual = confirmando;
                  setConfirmando(null);
                  fazer(() =>
                    qual === "publicar" ? publicar(texto) : descartar(),
                  );
                }}
              >
                {confirmando === "publicar" ? "Sim, publicar" : "Sim, voltar"}
              </button>
            }
          />
        )}
        {resultado?.erro && <Aviso tipo="erro">{resultado.erro}</Aviso>}
        {resultado?.ok && <Aviso tipo="ok">{resultado.ok}</Aviso>}

        <details className="rounded-xl border-2 border-linha p-2 text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 font-bold">
            <History aria-hidden className="size-4" /> Versões publicadas (
            {versoes.length})
          </summary>
          {versoes.length === 0 ? (
            <p className="mt-2 text-tinta-suave">Nenhuma publicação ainda.</p>
          ) : (
            <ul className="mt-2 max-h-64 divide-y-2 divide-dashed divide-linha overflow-y-auto pr-1">
              {versoes.map((v, i) => (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center gap-2 py-1.5"
                >
                  <span className="tabular-nums">
                    {new Date(v.publicadoEm).toLocaleString("pt-BR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                  <span className="text-tinta-suave">{v.quem ?? "?"}</span>
                  {i === 0 && (
                    <span className="rounded-full bg-ok/30 px-2 text-xs font-bold">
                      no ar
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-tinta-suave">
                    {v.texto.slice(0, 80)}
                  </span>
                  <button
                    type="button"
                    className="font-bold underline-offset-2 hover:underline disabled:opacity-50"
                    onClick={() => {
                      setTexto(v.texto);
                      setEditei(true);
                    }}
                    disabled={somenteLeitura}
                  >
                    Usar no rascunho
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>

      {/* direita: conversa de teste (a mesma para todos) */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-extrabold">Conversa de teste</p>
          <div className="flex items-center gap-2 text-sm">
            <label className="flex items-center gap-1">
              Testar
              <select
                value={testar}
                onChange={(e) =>
                  setTestar(e.target.value as "rascunho" | "publicado")
                }
                className="rounded-lg border-2 border-contorno bg-superficie px-2 py-0.5"
              >
                <option value="rascunho">o que está escrito</option>
                <option value="publicado">o publicado</option>
              </select>
            </label>
            <button
              type="button"
              className="inline-flex items-center gap-1 font-bold hover:underline disabled:opacity-50"
              onClick={() => void recomecar()}
              disabled={somenteLeitura}
            >
              <RotateCcw aria-hidden className="size-4" /> Recomeçar conversa
            </button>
          </div>
        </div>
        <div
          ref={fim}
          className="flex min-h-80 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-xl border-2 border-contorno bg-superficie-2/40 p-3 max-lg:max-h-[65vh] lg:max-h-[30rem]"
          aria-live="polite"
        >
          {conversa.falas.length === 0 && !conversa.pensando && (
            <p className="m-auto max-w-xs text-center text-sm text-tinta-suave">
              Escreva como se fosse um contato mandando mensagem para a empresa.
              Usa a IA de verdade (gasta tokens), mas nada vai para o WhatsApp
              nem fica em Conversas. Quem estiver nesta tela vê a mesma
              conversa.
            </p>
          )}
          {conversa.falas.map((f, i) => (
            <div
              key={i}
              className={`flex ${f.de === "cliente" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl border px-3 py-1.5 text-[15px] ${
                  f.erro
                    ? "border-falha bg-falha/10"
                    : f.de === "cliente"
                      ? "rounded-tr-sm border-ok/30 bg-ok/15"
                      : "rounded-tl-sm border-linha bg-superficie"
                }`}
              >
                <p className="text-xs font-extrabold">
                  {f.erro
                    ? "Erro"
                    : f.de === "cliente"
                      ? `Contato (teste${f.quem ? ` · ${f.quem}` : ""})`
                      : "IA"}
                </p>
                <TextoWhatsapp texto={f.texto} />
                {f.aviso && (
                  <p className="mt-1 border-t border-linha pt-1 text-[11px] leading-snug whitespace-pre-line text-tinta-suave">
                    {f.aviso}
                  </p>
                )}
              </div>
            </div>
          ))}
          {conversa.situacao === "digitando" ? (
            <div className="flex justify-start">
              <span
                className="inline-flex items-center gap-1 rounded-2xl border border-linha bg-acao/15 px-3 py-2"
                aria-label="IA digitando"
              >
                <span className="size-1.5 animate-bounce rounded-full bg-tinta-suave [animation-delay:-0.3s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-tinta-suave [animation-delay:-0.15s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-tinta-suave" />
              </span>
            </div>
          ) : conversa.situacao === "esperando" ? (
            <p className="text-left text-sm text-tinta-suave">
              Esperando o contato terminar de escrever… (igual ao WhatsApp)
            </p>
          ) : (
            conversa.pensando && (
              <p className="text-left text-sm text-tinta-suave">
                IA pensando… (pergunta de {conversa.pensando})
              </p>
            )
          )}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void enviar();
          }}
        >
          <input
            value={mensagem}
            onChange={(e) => setMensagem(e.target.value)}
            placeholder="Mensagem do contato…"
            aria-label="Mensagem do contato de teste"
            maxLength={4000}
            className="min-w-0 flex-1 rounded-full border-2 border-contorno bg-superficie px-4 py-2"
            disabled={somenteLeitura}
          />
          <button
            type="submit"
            className="botao botao-primario px-4"
            disabled={enviando || !mensagem.trim() || somenteLeitura}
            aria-label="Enviar"
          >
            <Send aria-hidden className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
