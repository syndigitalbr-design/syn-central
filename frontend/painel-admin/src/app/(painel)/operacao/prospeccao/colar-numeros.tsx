"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import type { Resultado } from "@/components/formulario";
import { numerosDoTexto } from "@/lib/numeros-colados";

const CHAVE = "syn.prospeccao.clicados";
const ouvir = (f: () => void) => {
  window.addEventListener("storage", f);
  return () => window.removeEventListener("storage", f);
};
const lerClicados = () => localStorage.getItem(CHAVE) ?? "[]";

/**
 * COLAR NÚMEROS (03/12/2026): cola uma lista grande de números (de qualquer jeito), vira uma lista
 * clicável que abre o WhatsApp de cada um. Os já abertos ficam marcados (neste navegador). Com um
 * nome de grupo, salva todos como leads daquele grupo, e o grupo aparece como filtro na lista abaixo.
 */
export function ColarNumeros({ cadastrar }: { cadastrar: (linhas: Record<string, string>[], canal: string) => Promise<Resultado> }) {
  const [texto, setTexto] = useState("");
  const [grupo, setGrupo] = useState("");
  const [aviso, setAviso] = useState<Resultado>(null);
  const [salvando, comecar] = useTransition();
  const numeros = useMemo(() => numerosDoTexto(texto), [texto]);
  const clicadosJson = useSyncExternalStore(ouvir, lerClicados, () => "[]");
  const clicados = useMemo(() => new Set<string>(JSON.parse(clicadosJson) as string[]), [clicadosJson]);

  const marcar = (d: string) => {
    const novo = [...new Set([...clicados, d])].slice(-5000);
    localStorage.setItem(CHAVE, JSON.stringify(novo));
    window.dispatchEvent(new StorageEvent("storage"));
  };

  const salvar = () =>
    comecar(async () => {
      const nome = grupo.trim();
      setAviso(
        await cadastrar(
          numeros.map((n) => ({ empresa: `${nome} · ${n.bonito}`, whatsapp: n.digitos, origem: nome })),
          "whatsapp",
        ),
      );
    });

  return (
    <div className="space-y-3">
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        rows={4}
        placeholder={"Cole aqui os números, do jeito que estiverem:\n(15) 99100-0380, +55 11 98888-7777\n15991000380"}
        className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm"
        aria-label="Números para colar"
      />
      {texto && (
        <p className="text-sm font-bold">
          {numeros.length} {numeros.length === 1 ? "número encontrado" : "números encontrados"}
          {numeros.length > 0 && <span className="font-normal text-tinta-suave"> · {numeros.filter((n) => clicados.has(n.digitos)).length} já abertos</span>}
        </p>
      )}
      {numeros.length > 0 && (
        <>
          <ul className="grid max-h-80 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
            {numeros.map((n, i) => {
              const aberto = clicados.has(n.digitos);
              return (
                <li key={n.digitos}>
                  <a
                    href={n.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => marcar(n.digitos)}
                    className={`flex items-center justify-between gap-2 rounded-lg border-2 px-3 py-1.5 text-sm font-bold tabular-nums transition-colors hover:bg-superficie-2 ${
                      aberto ? "border-ok/60 text-tinta-suave line-through decoration-ok/60" : "border-linha-forte"
                    }`}
                  >
                    <span>
                      <span className="mr-1.5 text-xs font-normal text-tinta-suave">{i + 1}.</span>
                      {n.bonito}
                    </span>
                    <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                  </a>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-end gap-2 rounded-xl border-2 border-dashed border-linha p-3">
            <label className="min-w-0 flex-1 text-sm font-bold">
              Salvar como grupo (vira leads na lista abaixo)
              <input
                value={grupo}
                onChange={(e) => setGrupo(e.target.value)}
                maxLength={60}
                placeholder="Ex.: Clínicas de Sorocaba, lista 1"
                className="mt-1 w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm font-normal"
              />
            </label>
            <button type="button" disabled={!grupo.trim() || salvando || numeros.length > 200} onClick={salvar} className="botao botao-primario px-4 py-2 text-sm disabled:opacity-50">
              {salvando ? "Salvando…" : `Salvar ${numeros.length} no grupo`}
            </button>
            {numeros.length > 200 && <p className="w-full text-xs text-falha">No máximo 200 por vez: cole em partes.</p>}
          </div>
        </>
      )}
      {aviso && <p className={`text-sm font-bold ${"erro" in aviso && aviso.erro ? "text-falha" : "text-ok"}`}>{"erro" in aviso && aviso.erro ? aviso.erro : "ok" in aviso ? aviso.ok : ""}</p>}
    </div>
  );
}
