"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Upload } from "lucide-react";
import { Aviso } from "@/components/ui";
import type { Cardapio } from "@/lib/cardapio";

const cartao = "rounded-2xl border border-linha bg-superficie p-4 sm:p-5";
const LIMITE = 8 * 1024 * 1024;
type Retorno = { ok?: string; erro?: string };

/** Tela do cardápio no painel do cliente (28/12/2026): mandar o novo, ver o atual e corrigir o que a IA leu. */
export function EditorCardapio({ atual, endereco }: { atual: Cardapio | null; endereco: string }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState<"enviar" | "corrigir" | null>(null);
  const [r, setR] = useState<(Retorno & { onde: "enviar" | "corrigir" }) | null>(null);
  const mandar = (onde: "enviar" | "corrigir") => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const a = f.get("arquivo");
    if (a instanceof File && a.size > LIMITE) return setR({ onde, erro: "O arquivo passa de 8 MB. Diminua o PDF e tente de novo." });
    setOcupado(onde);
    setR(null);
    let x: Retorno;
    try {
      const resp = await fetch(endereco, { method: "POST", body: f });
      x = (await resp.json().catch(() => ({ erro: "O painel demorou para responder. Atualize a página e veja se o cardápio mudou." }))) as Retorno;
    } catch {
      x = { erro: "Não deu para enviar. Confira a internet e tente de novo." };
    }
    setOcupado(null);
    setR({ ...x, onde });
    if (x.ok) {
      if (onde === "enviar") form.reset();
      router.refresh();
    }
  };
  const aviso = (onde: "enviar" | "corrigir") => r?.onde === onde && <>{r.erro ? <Aviso tipo="erro">{r.erro}</Aviso> : <Aviso tipo="ok">{r.ok}</Aviso>}</>;
  const arquivo = atual ? `${endereco}?v=${atual.versao}` : "";
  return (
    <div className="space-y-4">
      <form onSubmit={mandar("enviar")} className={`${cartao} space-y-3`}>
        <h2 className="font-semibold text-tinta">{atual ? "Trocar o cardápio" : "Adicionar o cardápio"}</h2>
        <input
          name="arquivo"
          type="file"
          required
          disabled={!!ocupado}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          aria-label="Arquivo do cardápio"
          className="block w-full text-sm text-tinta-media file:mr-3 file:rounded-full file:border file:border-linha file:bg-superficie-2 file:px-3 file:py-1.5 file:font-semibold file:text-tinta"
        />
        <p className="text-xs text-tinta-suave">PDF ou foto, até 8 MB. Mande o cardápio completo num arquivo só: ele entra no lugar do atual.</p>
        <button type="submit" disabled={!!ocupado} className="botao botao-primario">
          <Upload aria-hidden className="size-4" /> {ocupado === "enviar" ? "A IA está lendo… (até 1 minuto)" : atual ? "Trocar cardápio" : "Enviar cardápio"}
        </button>
        {aviso("enviar")}
      </form>

      {atual && (
        <>
          <section className={`${cartao} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-tinta">Cardápio atual</h2>
                {atual.em && (
                  <p className="text-xs text-tinta-suave">
                    Enviado em {new Date(atual.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}
                    {atual.quem ? ` por ${atual.quem}` : ""}
                  </p>
                )}
              </div>
              {atual.tipo && (
                <a href={arquivo} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-linha px-3 py-1.5 text-sm font-semibold text-tinta-media transition hover:border-azul hover:text-azul">
                  <ExternalLink aria-hidden className="size-4" /> Abrir
                </a>
              )}
            </div>
            {/* no celular o PDF não abre dentro da página: fica o botão Abrir */}
            {atual.tipo === "pdf" && <iframe key={arquivo} src={arquivo} title="Cardápio atual" loading="lazy" className="hidden h-[70vh] w-full rounded-xl border border-linha sm:block" />}
            {atual.tipo === "imagem" && (
              // eslint-disable-next-line @next/next/no-img-element -- arquivo do banco, só com login
              <img key={arquivo} src={arquivo} alt="Cardápio atual" className="max-h-[70vh] rounded-xl border border-linha" />
            )}
            {!atual.tipo && <p className="text-sm text-tinta-suave">A IA já conhece este cardápio, mas falta o arquivo. Mande o PDF acima.</p>}
          </section>

          <form key={atual.texto} onSubmit={mandar("corrigir")} className={`${cartao} space-y-3`}>
            <div>
              <h2 className="font-semibold text-tinta">O que a IA leu</h2>
              <p className="text-xs text-tinta-suave">É por este texto que ela responde. Confira os preços e corrija aqui se algo estiver errado.</p>
            </div>
            {atual.ilegiveis > 0 && (
              <Aviso tipo="erro">
                A IA não conseguiu ler {atual.ilegiveis} {atual.ilegiveis === 1 ? "parte" : "partes"}. Procure por [ilegível] no texto e escreva o certo.
              </Aviso>
            )}
            <textarea name="texto" required rows={14} defaultValue={atual.texto} aria-label="O que a IA leu" className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta" />
            <input type="hidden" name="acao" value="corrigir" />
            <button type="submit" disabled={!!ocupado} className="botao botao-secundario">
              {ocupado === "corrigir" ? "Salvando…" : "Salvar correção"}
            </button>
          </form>
          {aviso("corrigir")}
        </>
      )}
    </div>
  );
}
