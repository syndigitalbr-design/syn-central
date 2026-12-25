"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ClipboardCopy, Download, Eye, FileText, Search, Users } from "lucide-react";
import { BotaoModal } from "@/components/modal";

export type ContatoParaExportar = { id: string; nome: string; sub: string; total: number; ultima: string | null; grupo: boolean };

/**
 * Conversas → 📄 Exportar conversas (10/12/2026, pedido do Matheus): escolhe os contatos, vê a
 * prévia e baixa (.txt ou .json) ou copia a transcrição: dia, hora, nome de quem escreveu e o texto.
 * Serve para análise e para criar prompts. Quem monta o arquivo é /api/conversas/exportar.
 */
export function ExportarConversas({ dono, so }: { dono: { tipo: "clinica" | "recurso"; id: string }; so?: "contatos" | "grupos" }) {
  return (
    <BotaoModal
      rotulo={
        <>
          <FileText aria-hidden className="size-4" /> <span>Exportar<span className="max-sm:sr-only"> conversas</span></span>
        </>
      }
      titulo="📄 Exportar conversas"
      className="botao botao-secundario px-3.5 py-1.5 text-sm"
    >
      <Escolher dono={dono} so={so} />
    </BotaoModal>
  );
}

const NENHUM: ContatoParaExportar[] = [];

function Escolher({ dono, so }: { dono: { tipo: "clinica" | "recurso"; id: string }; so?: "contatos" | "grupos" }) {
  // 22/12/2026: a lista só é lida quando a janela abre (antes ia junto com a tela, a cada 5 segundos)
  const [lidos, setLidos] = useState<ContatoParaExportar[] | null>(null);
  const contatos = lidos ?? NENHUM;
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  useEffect(() => {
    const parar = new AbortController();
    fetch(`/api/conversas/exportar?${new URLSearchParams({ tipo: dono.tipo, id: dono.id, ...(so ? { so } : {}) })}`, { signal: parar.signal })
      .then(async (r) => {
        const b = (await r.json()) as { contatos?: ContatoParaExportar[]; erro?: string };
        if (!r.ok) throw new Error(b.erro ?? "Não deu para ler os contatos.");
        setLidos(b.contatos ?? []);
      })
      .catch((e) => {
        if (parar.signal.aborted) return;
        setLidos([]);
        setAviso({ ok: false, texto: e instanceof Error ? e.message : "Não deu para ler os contatos." });
      });
    return () => parar.abort();
  }, [dono.tipo, dono.id, so]);
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [formato, setFormato] = useState<"txt" | "json">("txt");
  const [carregando, setCarregando] = useState<null | "previa" | "baixar" | "copiar">(null);
  const [previa, setPrevia] = useState<string | null>(null);

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return q ? contatos.filter((c) => `${c.nome} ${c.sub}`.toLowerCase().includes(q)) : contatos;
  }, [busca, contatos]);
  const totalMsgs = contatos.filter((c) => marcados.has(c.id)).reduce((s, c) => s + c.total, 0);

  const alternar = (id: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function pedir(acao: "previa" | "baixar" | "copiar") {
    setCarregando(acao);
    setAviso(null);
    try {
      const r = await fetch("/api/conversas/exportar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dono, ids: [...marcados], formato }),
      });
      if (!r.ok) {
        const e = (await r.json().catch(() => ({}))) as { erro?: string };
        throw new Error(e.erro ?? "Não deu para exportar.");
      }
      const texto = await r.text();
      const resumo = `${r.headers.get("X-Contatos")} contato(s) · ${r.headers.get("X-Mensagens")} mensagens`;
      if (acao === "previa") setPrevia(texto);
      if (acao === "baixar") {
        const nome = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? `conversas.${formato}`;
        const url = URL.createObjectURL(new Blob([texto], { type: r.headers.get("Content-Type") ?? "text/plain" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = nome;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setAviso({ ok: true, texto: `Arquivo baixado: ${nome} (${resumo}).` });
      }
      if (acao === "copiar") {
        await navigator.clipboard.writeText(texto);
        setAviso({ ok: true, texto: `Copiado! ${resumo}. É só colar (Ctrl+V) onde quiser.` });
      }
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof Error ? e.message : "Não deu para exportar." });
    } finally {
      setCarregando(null);
    }
  }

  const nada = marcados.size === 0;
  return (
    <div className="space-y-4 text-sm">
      <p className="text-tinta-suave">
        Marque os contatos e baixe a conversa inteira deles num arquivo: <b>dia, hora, quem escreveu (nome da pessoa, IA ou atendente) e o texto</b>. Bom para analisar e para criar prompts.
      </p>

      {/* busca e seleção */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-tinta-suave" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou número" aria-label="Buscar contato" className="w-full rounded-lg border-2 border-contorno bg-superficie py-1.5 pl-8 pr-2" />
        </label>
        <button type="button" className="botao botao-secundario px-3 py-1 text-xs" onClick={() => setMarcados((m) => new Set([...m, ...visiveis.map((c) => c.id)]))}>
          Marcar {busca ? "os achados" : "todos"} ({visiveis.length})
        </button>
        <button type="button" className="botao botao-discreto px-3 py-1 text-xs" disabled={nada} onClick={() => setMarcados(new Set())}>
          Limpar
        </button>
      </div>

      <ul className="max-h-[38dvh] space-y-1.5 overflow-y-auto pr-1">
        {visiveis.length === 0 && <li className="py-6 text-center text-tinta-suave">{lidos ? "Nenhum contato com esse nome." : "Carregando os contatos…"}</li>}
        {visiveis.map((c) => {
          const on = marcados.has(c.id);
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => alternar(c.id)}
                aria-pressed={on}
                className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left transition ${on ? "border-acao bg-acao/15" : "border-contorno hover:bg-superficie-2"}`}
              >
                <span className={`grid size-6 shrink-0 place-items-center rounded-md border-2 ${on ? "border-acao bg-acao text-[#211d3a]" : "border-contorno"}`}>{on && <Check aria-hidden className="size-4" strokeWidth={3} />}</span>
                <span className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno bg-superficie-2 font-extrabold">
                  {c.grupo ? <Users aria-hidden className="size-4" /> : (c.nome.trim()[0] ?? "?").toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{c.nome}</span>
                  <span className="block truncate text-xs text-tinta-suave">
                    {c.sub} · {c.total} {c.total === 1 ? "mensagem" : "mensagens"}
                    {c.ultima ? ` · última em ${c.ultima}` : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* resumo, formato e botões */}
      <div className="space-y-3 rounded-2xl border-2 border-contorno bg-superficie-2 p-3">
        <p className="font-titulo text-lg font-extrabold">
          {nada ? "Nenhum contato marcado" : `${marcados.size} ${marcados.size === 1 ? "contato marcado" : "contatos marcados"} · ~${totalMsgs} mensagens`}
        </p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Formato do arquivo">
          {(
            [
              ["txt", "Texto (.txt)", "fácil de ler e de colar na IA"],
              ["json", "Dados (.json)", "para planilhas e programas"],
            ] as const
          ).map(([f, rotulo, dica]) => (
            <button key={f} type="button" role="radio" aria-checked={formato === f} onClick={() => setFormato(f)} className={`rounded-xl border-2 px-3 py-1.5 text-left ${formato === f ? "border-acao bg-acao/15" : "border-contorno"}`}>
              <span className="block font-bold">{rotulo}</span>
              <span className="block text-xs text-tinta-suave">{dica}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="botao botao-secundario" disabled={nada || !!carregando} onClick={() => pedir("previa")}>
            <Eye aria-hidden className="size-4" /> {carregando === "previa" ? "Montando…" : "Ver prévia"}
          </button>
          <button type="button" className="botao botao-primario" disabled={nada || !!carregando} onClick={() => pedir("baixar")}>
            <Download aria-hidden className="size-4" /> {carregando === "baixar" ? "Montando…" : "Baixar arquivo"}
          </button>
          <button type="button" className="botao botao-secundario" disabled={nada || !!carregando} onClick={() => pedir("copiar")}>
            <ClipboardCopy aria-hidden className="size-4" /> {carregando === "copiar" ? "Copiando…" : "Copiar texto"}
          </button>
        </div>
        {aviso && <p className={`rounded-xl px-3 py-2 font-bold ${aviso.ok ? "bg-ok text-white" : "bg-[#b4403a] text-white"}`}>{aviso.texto}</p>}
      </div>

      {previa !== null && (
        <div>
          <p className="mb-1 font-bold">Prévia ({previa.length.toLocaleString("pt-BR")} caracteres)</p>
          <pre className="max-h-[40dvh] overflow-auto whitespace-pre-wrap rounded-xl border-2 border-contorno bg-[#14121f] p-3 font-mono text-xs leading-relaxed text-[#e8e6f5]">{previa}</pre>
        </div>
      )}
    </div>
  );
}
