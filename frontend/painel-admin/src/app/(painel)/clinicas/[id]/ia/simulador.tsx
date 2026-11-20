"use client";

import { useContext, useRef, useState, useTransition } from "react";
import { History, RotateCcw, Send } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { TextoWhatsapp } from "@/components/conversas/texto-whatsapp";
import { PerguntaNaLinha } from "@/components/pergunta-na-linha";
import { Aviso } from "@/components/ui";
import type { FalaSimulada, PedidoSimulacao, RespostaSimulacao } from "@/lib/simulador";

type Versao = { id: string; texto: string; publicadoEm: string; quem: string | null };
type Fala = FalaSimulada & { aviso?: string; erro?: boolean };

/**
 * Simulador de prompt (item J da lista A–L): prompt editável à esquerda, chat de teste à direita.
 * Rascunho × publicado, histórico de versões e "Recomeçar conversa". Nada vai para o WhatsApp
 * nem fica gravado nas conversas (contrato: docs/specs/contrato-simulacao.md).
 */
export function Simulador({
  publicado,
  rascunho,
  versoes,
  salvarRascunho,
  publicar,
  descartar,
  simular,
}: {
  publicado: string;
  rascunho: string | null;
  versoes: Versao[];
  salvarRascunho: (texto: string) => Promise<Resultado>;
  publicar: (texto: string) => Promise<Resultado>;
  descartar: () => Promise<Resultado>;
  simular: (p: PedidoSimulacao) => Promise<RespostaSimulacao>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [texto, setTexto] = useState(rascunho ?? publicado);
  const [salvo, setSalvo] = useState(rascunho ?? publicado);
  const [resultado, setResultado] = useState<Resultado>(null);
  const [salvando, comecarSalvar] = useTransition();
  const [testar, setTestar] = useState<"rascunho" | "publicado">("rascunho");
  const [falas, setFalas] = useState<Fala[]>([]);
  const [mensagem, setMensagem] = useState("");
  const [pensando, setPensando] = useState(false);
  const [confirmando, setConfirmando] = useState<"publicar" | "descartar" | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  const igualPublicado = texto === publicado;
  const naoSalvo = texto !== salvo;
  const estado = igualPublicado ? "Igual ao publicado" : naoSalvo ? "Mudanças não salvas" : "Rascunho salvo (ainda não publicado)";

  const fazer = (trabalho: () => Promise<Resultado>, depois?: () => void) =>
    comecarSalvar(async () => {
      const r = await trabalho();
      setResultado(r);
      if (r?.ok) depois?.();
    });

  async function enviar() {
    const msg = mensagem.trim();
    if (!msg || pensando) return;
    const agora = new Date().toISOString();
    const historico = falas.filter((f) => !f.erro).map(({ de, texto: t, em }) => ({ de, texto: t, em }));
    setFalas((f) => [...f, { de: "cliente", texto: msg, em: agora }]);
    setMensagem("");
    setPensando(true);
    const r = await simular({ prompt: testar === "rascunho" ? texto : publicado, versaoPrompt: testar, historico, mensagem: msg });
    setPensando(false);
    setFalas((f) => [
      ...f,
      r.ok
        ? {
            de: "ia",
            texto: r.resposta || "(a IA não responderia)",
            em: new Date().toISOString(),
            aviso: [r.passouParaHumano ? "passaria para um humano" : "", ...r.observacoes, r.custoCentavos !== null ? `custo ≈ R$ ${(r.custoCentavos / 100).toFixed(2).replace(".", ",")}` : ""]
              .filter(Boolean)
              .join(" · "),
          }
        : { de: "ia", texto: r.erro, em: new Date().toISOString(), erro: true },
    ]);
    requestAnimationFrame(() => fim.current?.scrollIntoView({ block: "end" }));
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* esquerda: prompt */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-extrabold">Prompt</p>
          <span
            className={`rounded-full border-2 border-contorno px-2 text-xs font-bold ${igualPublicado ? "bg-ok/30" : naoSalvo ? "bg-atencao/40" : "bg-secundaria/30"}`}
          >
            {estado}
          </span>
        </div>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={18}
          maxLength={20_000}
          aria-label="Prompt (rascunho)"
          className="w-full flex-1 rounded-xl border-2 border-contorno bg-superficie p-3 font-mono text-sm"
          placeholder="Quem a IA é, o que a empresa oferece, preços, tom de voz e quando chamar um humano."
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="botao botao-secundario px-3 py-1.5 text-sm"
            disabled={salvando || somenteLeitura || !naoSalvo}
            onClick={() => fazer(() => salvarRascunho(texto), () => setSalvo(texto))}
          >
            Salvar rascunho
          </button>
          <button
            type="button"
            className="botao botao-primario px-3 py-1.5 text-sm"
            disabled={salvando || somenteLeitura || igualPublicado || !texto.trim()}
            onClick={() => setConfirmando("publicar")}
          >
            Publicar
          </button>
          {!igualPublicado && (
            <button
              type="button"
              className="botao botao-secundario px-3 py-1.5 text-sm"
              disabled={salvando || somenteLeitura}
              onClick={() => setConfirmando("descartar")}
            >
              Descartar rascunho
            </button>
          )}
        </div>
        {confirmando && (
          <PerguntaNaLinha
            pergunta={
              confirmando === "publicar"
                ? "Publicar este prompt? Ele passa a valer no WhatsApp a partir da próxima mensagem."
                : "Descartar o rascunho e voltar ao publicado?"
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
                  if (qual === "publicar") fazer(() => publicar(texto), () => setSalvo(texto));
                  else
                    fazer(descartar, () => {
                      setTexto(publicado);
                      setSalvo(publicado);
                    });
                }}
              >
                {confirmando === "publicar" ? "Sim, publicar" : "Sim, descartar"}
              </button>
            }
          />
        )}
        {resultado?.erro && <Aviso tipo="erro">{resultado.erro}</Aviso>}
        {resultado?.ok && <Aviso tipo="ok">{resultado.ok}</Aviso>}

        <details className="rounded-xl border-2 border-linha p-2 text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 font-bold">
            <History aria-hidden className="size-4" /> Versões publicadas ({versoes.length})
          </summary>
          {versoes.length === 0 ? (
            <p className="mt-2 text-tinta-suave">Nenhuma publicação pelo simulador ainda.</p>
          ) : (
            <ul className="mt-2 divide-y-2 divide-dashed divide-linha">
              {versoes.map((v, i) => (
                <li key={v.id} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className="tabular-nums">{new Date(v.publicadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
                  <span className="text-tinta-suave">{v.quem ?? "?"}</span>
                  {i === 0 && <span className="rounded-full bg-ok/30 px-2 text-xs font-bold">no ar</span>}
                  <span className="min-w-0 flex-1 truncate text-tinta-suave">{v.texto.slice(0, 80)}</span>
                  <button type="button" className="font-bold underline-offset-2 hover:underline" onClick={() => setTexto(v.texto)}>
                    Usar no rascunho
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>

      {/* direita: chat de simulação */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-extrabold">Conversa de teste</p>
          <div className="flex items-center gap-2 text-sm">
            <label className="flex items-center gap-1">
              Testar
              <select
                value={testar}
                onChange={(e) => setTestar(e.target.value as "rascunho" | "publicado")}
                className="rounded-lg border-2 border-contorno bg-superficie px-2 py-0.5"
              >
                <option value="rascunho">o que está escrito</option>
                <option value="publicado">o publicado</option>
              </select>
            </label>
            <button type="button" className="inline-flex items-center gap-1 font-bold hover:underline" onClick={() => setFalas([])} disabled={pensando}>
              <RotateCcw aria-hidden className="size-4" /> Recomeçar conversa
            </button>
          </div>
        </div>
        <div className="flex min-h-80 flex-1 flex-col gap-2 overflow-y-auto rounded-xl border-2 border-contorno bg-superficie-2/40 p-3 lg:max-h-[30rem]" aria-live="polite">
          {falas.length === 0 && (
            <p className="m-auto max-w-xs text-center text-sm text-tinta-suave">
              Escreva como se fosse um contato mandando mensagem para a empresa. Nada vai para o WhatsApp e nada fica gravado nas conversas.
            </p>
          )}
          {falas.map((f, i) => (
            <div key={i} className={`flex ${f.de === "cliente" ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[85%] rounded-2xl border px-3 py-1.5 text-[15px] ${
                  f.erro ? "border-falha bg-falha/10" : f.de === "cliente" ? "border-linha bg-superficie" : "border-linha bg-acao/15"
                }`}
              >
                <p className="text-xs font-extrabold">{f.erro ? "Erro" : f.de === "cliente" ? "Contato (teste)" : "IA"}</p>
                <TextoWhatsapp texto={f.texto} />
                {f.aviso && <p className="mt-0.5 text-[11px] text-tinta-suave">{f.aviso}</p>}
              </div>
            </div>
          ))}
          {pensando && <p className="text-right text-sm text-tinta-suave">IA pensando…</p>}
          <div ref={fim} />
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
          <button type="submit" className="botao botao-primario px-4" disabled={pensando || !mensagem.trim() || somenteLeitura} aria-label="Enviar">
            <Send aria-hidden className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
