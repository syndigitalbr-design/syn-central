"use client";

import { useRef, useState } from "react";
import { Copy, Undo2 } from "lucide-react";

/**
 * "Espelhar de outro cliente" (04/12/2026, pedido do Matheus): marca no formulário de Comportamento da
 * IA as mesmas opções de outro cliente. Só muda as caixinhas na tela: dá para desfazer, e só vale
 * depois de clicar em "Salvar comportamento".
 */
export type ClienteParaEspelhar = { id: string; nome: string; padrao: boolean; ids: string[] };

/** Quais campos estavam marcados antes de espelhar (pelo nome e valor). */
type Foto = string[];
const chaveDo = (el: HTMLInputElement) => `${el.name}=${el.value}`;

/**
 * Marcar pelo código não dispara "change": sem isto, a caixinha mudava mas o resumo do nicho (cor e
 * "Nenhum marcado") e o rascunho do formulário não viam (bug do Espelhar, 10/12/2026).
 */
export function avisarMudanca(lista: HTMLInputElement[]) {
  const form = lista[0]?.form ?? lista[0]?.closest("form");
  form?.dispatchEvent(new Event("change", { bubbles: true }));
  form?.dispatchEvent(new Event("input", { bubbles: true }));
}

export function EspelharComportamento({ clientes }: { clientes: ClienteParaEspelhar[] }) {
  const raiz = useRef<HTMLDivElement>(null);
  const [escolhido, setEscolhido] = useState("");
  const [antes, setAntes] = useState<Foto | null>(null);
  const [de, setDe] = useState("");
  if (!clientes.length) return null;

  const campos = () => {
    const form = raiz.current?.closest("form");
    return form ? [...form.querySelectorAll<HTMLInputElement>('input[name="modo"], input[name="ids"], input[name^="uma:"]')] : [];
  };

  const espelhar = () => {
    const c = clientes.find((x) => x.id === escolhido);
    if (!c) return;
    const lista = campos();
    if (!antes) setAntes(lista.filter((el) => el.checked).map(chaveDo));
    const marcados = new Set(c.ids);
    for (const el of lista) {
      if (el.name === "modo") el.checked = el.value === (c.padrao ? "padrao" : "escolher");
      else if (el.name === "ids") el.checked = marcados.has(el.value);
    }
    // nicho de uma opção só: marca a do outro cliente ou "Deixar de fora"
    const grupos = new Map<string, HTMLInputElement[]>();
    for (const el of lista) if (el.name.startsWith("uma:")) grupos.set(el.name, [...(grupos.get(el.name) ?? []), el]);
    for (const opcoes of grupos.values()) {
      const certa = opcoes.find((o) => o.value && marcados.has(o.value)) ?? opcoes.find((o) => o.value === "");
      for (const o of opcoes) o.checked = o === certa;
    }
    avisarMudanca(lista);
    setDe(c.nome);
  };

  const desfazer = () => {
    const marcadosAntes = new Set(antes ?? []);
    const lista = campos();
    for (const el of lista) el.checked = marcadosAntes.has(chaveDo(el));
    avisarMudanca(lista);
    setAntes(null);
    setDe("");
  };

  return (
    <div ref={raiz} className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-contorno p-2.5 text-sm">
      <Copy aria-hidden className="size-4 text-tinta-suave" />
      <span className="font-bold">Espelhar de</span>
      <select
        value={escolhido}
        onChange={(e) => setEscolhido(e.target.value)}
        className="rounded-lg border border-linha bg-superficie px-2 py-1"
        aria-label="Cliente para copiar o comportamento"
      >
        <option value="">escolha um cliente…</option>
        {clientes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
            {c.padrao ? " (padrão da SYN)" : ""}
          </option>
        ))}
      </select>
      <button type="button" onClick={espelhar} disabled={!escolhido} className="botao botao-secundario px-3 py-1 disabled:opacity-50">
        <Copy aria-hidden className="size-4" /> Espelhar
      </button>
      {antes && (
        <button type="button" onClick={desfazer} className="botao botao-secundario px-3 py-1">
          <Undo2 aria-hidden className="size-4" /> Voltar como estava
        </button>
      )}
      {de && (
        <span role="status" className="w-full text-xs font-bold text-atencao">
          Marcado igual a {de}. Confira e clique em <b>Salvar comportamento</b> (nada mudou ainda).
        </span>
      )}
    </div>
  );
}
