"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, ClipboardCopy, Sparkles } from "lucide-react";
import type { Resultado } from "@/components/formulario";
import {
  foneBonito,
  lerTabelaColada,
  promptDeProspeccao,
  type LinhaLida,
} from "@/lib/prospeccao-ia";

type JaTenho = [empresa: string, nicho: string, cidade: string, fone9: string];
const campo =
  "w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-sm";
const botao =
  "inline-flex items-center gap-1.5 rounded-full border-2 border-contorno bg-acao px-4 py-2 text-sm font-bold text-acao-texto shadow-[3px_3px_0_var(--sombra)] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none disabled:opacity-50";
const hojeCurto = () =>
  new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/**
 * LEADS COM IA (03/12/2026): 1) o painel monta o prompt (nicho, cidade, quantos) para colar no
 * ChatGPT/Claude; 2) cola a tabela que a IA devolveu, o painel padroniza, mostra a prévia (com quem
 * já existe e os números estranhos) e salva tudo num grupo.
 */
export function LeadsComIa({
  nichos,
  cidades,
  jaTenho,
  salvar,
}: {
  nichos: string[];
  cidades: string[];
  jaTenho: JaTenho[];
  salvar: (
    linhas: Omit<LinhaLida, "avisos">[],
    grupo: string,
  ) => Promise<Resultado>;
}) {
  const [nicho, setNicho] = useState("");
  const [cidade, setCidade] = useState("");
  const [bairros, setBairros] = useState("");
  const [quantos, setQuantos] = useState(30);
  const [copiado, setCopiado] = useState(false);
  const [colado, setColado] = useState("");
  const [grupo, setGrupo] = useState("");
  const [aviso, setAviso] = useState<Resultado>(null);
  const [salvando, comecar] = useTransition();

  const prompt = useMemo(() => {
    const n = nicho.trim().toLowerCase();
    const c = cidade.trim().toLowerCase();
    const ja =
      n || c
        ? jaTenho
            .filter(
              ([, ni, ci]) =>
                (!n || ni.toLowerCase().includes(n)) &&
                (!c || ci.toLowerCase().includes(c)),
            )
            .map(([e]) => e)
        : [];
    return promptDeProspeccao({ nicho, cidade, bairros, quantos, jaTenho: ja });
  }, [nicho, cidade, bairros, quantos, jaTenho]);

  const fones = useMemo(
    () => new Set(jaTenho.map((j) => j[3]).filter((f) => f.length >= 8)),
    [jaTenho],
  );
  const nomes = useMemo(
    () => new Set(jaTenho.map((j) => j[0].trim().toLowerCase())),
    [jaTenho],
  );
  const linhas = useMemo(
    () => lerTabelaColada(colado, { nicho, cidade }),
    [colado, nicho, cidade],
  );
  const existe = (l: LinhaLida) =>
    (l.whatsapp.length >= 8 && fones.has(l.whatsapp.slice(-9))) ||
    nomes.has(l.empresa.trim().toLowerCase());
  const novas = linhas.filter((l) => !existe(l));
  const grupoFinal =
    grupo.trim() ||
    [linhas[0]?.nicho || nicho, linhas[0]?.cidade || cidade, hojeCurto()]
      .filter(Boolean)
      .join(" · ");

  const copiar = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };
  const gravar = () =>
    comecar(async () => {
      const r = await salvar(
        novas.map(({ avisos: _avisos, ...l }) => l),
        grupoFinal,
      );
      setAviso(r);
      if (r?.ok) {
        setColado("");
        setAviso({ ok: `${r.ok} Eles estão na Triagem (Metas → Triagem), esperando alguém puxar.` });
      }
    });

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold">
          <span className="grid size-6 place-items-center rounded-full bg-acao text-xs text-acao-texto">
            1
          </span>{" "}
          Pedir para a IA
        </h3>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_90px]">
          <label className="text-sm">
            <span className="mb-1 block font-bold">Nicho</span>
            <input
              className={campo}
              list="nichos-ia"
              value={nicho}
              onChange={(e) => setNicho(e.target.value)}
              placeholder="Barbearia"
            />
            <datalist id="nichos-ia">
              {nichos.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-bold">Cidade</span>
            <input
              className={campo}
              list="cidades-ia"
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              placeholder="Sorocaba"
            />
            <datalist id="cidades-ia">
              {cidades.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-bold">Quantos</span>
            <input
              className={campo}
              type="number"
              min={5}
              max={100}
              value={quantos}
              onChange={(e) => setQuantos(Number(e.target.value))}
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-bold">Bairros (opcional)</span>
          <input
            className={campo}
            value={bairros}
            onChange={(e) => setBairros(e.target.value)}
            placeholder="Campolim, Jd. Vergueiro…"
          />
        </label>
        <details className="text-sm">
          <summary className="cursor-pointer text-tinta-suave">Ver o pedido que vai para a IA</summary>
          <textarea
            readOnly
            value={prompt}
            rows={7}
            className={`${campo} mt-2 font-mono text-xs text-tinta-suave`}
            aria-label="Prompt pronto"
          />
        </details>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={copiar}
            className={botao}
            disabled={!nicho.trim() || !cidade.trim()}
          >
            {copiado ? (
              <Check aria-hidden className="size-4" />
            ) : (
              <ClipboardCopy aria-hidden className="size-4" />
            )}
            {copiado ? "Copiado!" : "Copiar prompt"}
          </button>
          <span className="text-xs text-tinta-suave">
            Cole no ChatGPT (com a pesquisa na internet ligada) ou no Claude.
          </span>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold">
          <span className="grid size-6 place-items-center rounded-full bg-acao text-xs text-acao-texto">
            2
          </span>{" "}
          Colar a resposta
        </h3>
        <textarea
          value={colado}
          onChange={(e) => {
            setColado(e.target.value);
            setAviso(null);
          }}
          rows={7}
          className={`${campo} font-mono text-xs`}
          placeholder={
            "Cole aqui a tabela que a IA devolveu (pode ser em qualquer formato de tabela). Ex.:\nBarbearia\tCidade/bairro\tWhatsApp\tPor quê\nWM Vintage Club\tSorocaba, Vila Jardini\t15 99821-2326\t837 avaliações, preço alto"
          }
          aria-label="Resposta da IA"
        />
        {linhas.length > 0 && (
          <>
            <div className="max-h-80 overflow-auto rounded-xl border-2 border-contorno">
              <table className="w-full min-w-[720px] text-xs">
                <thead className="sticky top-0 bg-superficie-2 text-left">
                  <tr>
                    {[
                      "Nome",
                      "Nicho",
                      "Cidade",
                      "Bairro",
                      "WhatsApp",
                      "Instagram",
                      "Por quê",
                      "",
                    ].map((h) => (
                      <th key={h} className="px-2 py-1.5">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {linhas.map((l, i) => {
                    const ja = existe(l);
                    return (
                      <tr key={i} className={ja ? "opacity-45" : ""}>
                        <td className="px-2 py-1.5 font-bold">{l.empresa}</td>
                        <td className="px-2 py-1.5">{l.nicho || "—"}</td>
                        <td className="px-2 py-1.5">{l.cidade || "—"}</td>
                        <td className="px-2 py-1.5">{l.bairro || "—"}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">
                          {l.whatsapp ? foneBonito(l.whatsapp) : "—"}
                        </td>
                        <td className="px-2 py-1.5">{l.instagram || "—"}</td>
                        <td className="px-2 py-1.5 text-tinta-suave">
                          {l.porque || "—"}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5">
                          {ja ? (
                            <span className="font-bold">já existe</span>
                          ) : l.avisos.length ? (
                            <span className="font-bold text-[#b45309]">
                              ⚠ {l.avisos.join(", ")}
                            </span>
                          ) : (
                            <span className="font-bold text-ok">✓</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-56 flex-1 text-sm">
                <span className="mb-1 block font-bold">
                  Nome do grupo (para achar na Triagem)
                </span>
                <input
                  className={campo}
                  value={grupo}
                  onChange={(e) => setGrupo(e.target.value)}
                  placeholder={grupoFinal}
                />
              </label>
              <button
                type="button"
                onClick={gravar}
                disabled={salvando || novas.length === 0}
                className={botao}
              >
                <Sparkles aria-hidden className="size-4" />
                {salvando
                  ? "Salvando…"
                  : `Salvar ${novas.length} ${novas.length === 1 ? "lead novo" : "leads novos"}`}
              </button>
            </div>
            <p className="text-xs text-tinta-suave">
              {linhas.length} lidos · {novas.length} novos ·{" "}
              {linhas.length - novas.length} já existiam ·{" "}
              {linhas.filter((l) => !existe(l) && l.avisos.length).length} com
              aviso (salvam assim mesmo; confira o número antes de chamar)
            </p>
          </>
        )}
        {colado.trim() && linhas.length === 0 && (
          <p className="text-sm font-bold text-falha">
            Não achei nenhuma linha com nome. Confira se colou a tabela inteira.
          </p>
        )}
        {aviso && (
          <p
            className={`text-sm font-bold ${aviso.ok ? "text-ok" : "text-falha"}`}
          >
            {aviso.ok ?? aviso.erro}
          </p>
        )}
      </section>
    </div>
  );
}
