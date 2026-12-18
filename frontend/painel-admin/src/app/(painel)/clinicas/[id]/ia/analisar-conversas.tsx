"use client";

import { useRef, useState } from "react";
import { Brain, FileUp, Undo2 } from "lucide-react";
import type { AnaliseComportamento } from "@/lib/comportamento-analise";
import { avisarMudanca } from "./espelhar";

/**
 * Comportamento → "🧠 Analisar conversas" (10/12/2026, pedido do Matheus): manda conversas reais (arquivo
 * do "Exportar conversas", texto colado ou as últimas do painel), a IA vê o jeito dos clientes e do
 * responsável e MARCA as opções aqui na tela, com o motivo de cada uma. Nada é salvo sozinho: confira
 * e clique em "Salvar comportamento". Dá para voltar como estava.
 */
export function AnalisarConversas({ clinicaId }: { clinicaId: string }) {
  const raiz = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [doPainel, setDoPainel] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [res, setRes] = useState<AnaliseComportamento | null>(null);
  const [antes, setAntes] = useState<string[] | null>(null);

  const campos = () => {
    const form = raiz.current?.closest("form");
    return form ? [...form.querySelectorAll<HTMLInputElement>('input[name="modo"], input[name="ids"], input[name^="uma:"]')] : [];
  };
  const chave = (el: HTMLInputElement) => `${el.name}=${el.value}`;

  function marcar(r: AnaliseComportamento) {
    const lista = campos();
    setAntes(lista.filter((el) => el.checked).map(chave));
    for (const el of lista) if (el.name === "modo") el.checked = el.value === "escolher";
    const form = raiz.current?.closest("form");
    for (const e of r.escolhas) {
      // só os nichos que a IA decidiu; o resto fica como está
      const li = form?.querySelector<HTMLLIElement>(`li[data-nicho="${CSS.escape(e.nichoId)}"]`);
      if (!li) continue;
      const opcoes = [...li.querySelectorAll<HTMLInputElement>('input[name="ids"], input[name^="uma:"]')];
      for (const el of opcoes) el.checked = e.subIds.includes(el.value);
      // nicho de uma opção só (ex.: Tom de voz) sem nenhuma escolhida: marca "Deixar de fora", nunca fica sem nada
      const deFora = opcoes.find((el) => el.name.startsWith("uma:") && el.value === "");
      if (deFora && !opcoes.some((el) => el.name.startsWith("uma:") && el.checked)) deFora.checked = true;
      li.querySelector("details")?.setAttribute("open", "");
    }
    avisarMudanca(lista);
  }

  function desfazer() {
    const marcados = new Set(antes ?? []);
    const lista = campos();
    for (const el of lista) el.checked = marcados.has(chave(el));
    avisarMudanca(lista);
    setAntes(null);
    setRes(null);
  }

  async function analisar() {
    setCarregando(true);
    setErro(null);
    try {
      const r = await fetch(`/api/clinicas/${clinicaId}/comportamento`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: [arquivo ?? "", texto].filter(Boolean).join("\n\n"), doPainel }),
      });
      const j = (await r.json()) as AnaliseComportamento & { erro?: string };
      if (!r.ok || j.erro) throw new Error(j.erro ?? "Não deu para analisar.");
      setRes(j);
      marcar(j);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para analisar.");
    } finally {
      setCarregando(false);
    }
  }

  const temAlgo = doPainel || !!arquivo || texto.trim().length > 0;
  return (
    <div ref={raiz} className="rounded-xl border-2 border-dashed border-[#6d5bd0] p-3 text-sm">
      <button type="button" onClick={() => setAberto((a) => !a)} className="flex w-full items-center gap-2 text-left font-bold">
        <Brain aria-hidden className="size-5 text-[#8b7bea]" />
        Analisar conversas e marcar sozinho
        <span className="ml-auto text-xs font-normal text-tinta-suave">{aberto ? "fechar" : "abrir"}</span>
      </button>
      {aberto && (
        <div className="mt-3 space-y-3">
          <p className="text-tinta-suave">
            Mande conversas reais. A IA vê como os clientes escrevem e como o responsável responde (mais direto, formal, com emoji…) e marca abaixo as opções que combinam. <b>Nada é salvo sozinho</b>: confira e clique em Salvar comportamento.
          </p>
          <div className="flex flex-wrap gap-2">
            <label className="botao botao-secundario cursor-pointer px-3 py-1.5">
              <FileUp aria-hidden className="size-4" /> {arquivo ? "Trocar arquivo" : "Enviar arquivo (.txt ou .json)"}
              <input
                type="file"
                accept=".txt,.json,.md,text/plain,application/json"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setArquivo(await f.text());
                }}
              />
            </label>
            <label className="flex items-center gap-2 rounded-xl border-2 border-contorno px-3 py-1.5 font-bold">
              <input type="checkbox" checked={doPainel} onChange={(e) => setDoPainel(e.target.checked)} className="size-4 accent-[var(--acao)]" />
              Usar as 30 conversas mais recentes deste cliente
            </label>
          </div>
          {arquivo && <p className="text-xs font-bold text-ok">Arquivo carregado ({arquivo.length.toLocaleString("pt-BR")} caracteres).</p>}
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} placeholder="…ou cole aqui as conversas (o texto do Exportar conversas, por exemplo)" className="w-full rounded-lg border-2 border-contorno bg-superficie p-2 font-mono text-xs" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={analisar} disabled={!temAlgo || carregando} className="botao botao-primario px-3 py-1.5 disabled:opacity-50">
              <Brain aria-hidden className="size-4" /> {carregando ? "A IA está lendo as conversas…" : "Analisar e marcar"}
            </button>
            {antes && (
              <button type="button" onClick={desfazer} className="botao botao-secundario px-3 py-1.5">
                <Undo2 aria-hidden className="size-4" /> Voltar como estava
              </button>
            )}
          </div>
          {erro && <p className="rounded-xl bg-[#b4403a] px-3 py-2 font-bold text-white">{erro}</p>}
          {res && (
            <div role="status" className="space-y-2 rounded-xl bg-superficie-2 p-3">
              {res.resumo && <p>🧠 {res.resumo}</p>}
              {res.escolhas.length === 0 ? (
                <p className="font-bold">As conversas não deram para decidir nenhuma opção. Mande mais conversas.</p>
              ) : (
                <ul className="space-y-1.5">
                  {res.escolhas.map((e) => (
                    <li key={e.nichoId}>
                      ✅ <b>{e.nicho}:</b> {e.subs.join(", ")}
                      {e.motivo && <span className="block text-xs text-tinta-suave">{e.motivo}</span>}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs font-bold text-atencao">Marcado abaixo. Confira e clique em Salvar comportamento (nada mudou ainda).</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
