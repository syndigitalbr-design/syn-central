"use client";

import { useState } from "react";
import { Formulario } from "@/components/formulario";
import { type CoresPainel, misturar, textoSobre } from "@/lib/cores";
import { acaoSalvarCores } from "./acoes";

const CAMPOS: [keyof CoresPainel, string, string][] = [
  ["fundo", "Fundo", "Atrás de tudo"],
  ["principal", "Principal", "Menu e cartões"],
  ["destaque", "Destaque", "Botões e item ativo"],
  ["secundaria", "Secundária", "Detalhes e “ok”"],
];

/** Paletas prontas + cores livres, com prévia ao vivo antes de salvar. */
export function EditorCores({
  salvas,
  personalizado,
  paletas,
}: {
  salvas: CoresPainel;
  personalizado: boolean;
  paletas: { id: string; nome: string; cores: CoresPainel }[];
}) {
  const [cores, setCores] = useState<CoresPainel>(salvas);
  const mudou = (Object.keys(cores) as (keyof CoresPainel)[]).some((k) => cores[k] !== salvas[k]);
  const tinta = textoSobre(cores.principal);

  return (
    <div className="space-y-4">
      {/* paletas prontas */}
      <div>
        <p className="mb-2 text-sm font-bold">Paletas prontas</p>
        <div className="flex flex-wrap gap-2">
          {paletas.map((p) => {
            const ativa = (Object.keys(p.cores) as (keyof CoresPainel)[]).every((k) => p.cores[k] === cores[k]);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setCores(p.cores)}
                aria-pressed={ativa}
                className={`flex items-center gap-2 rounded-full border-2 px-2 py-1 text-sm font-bold transition-transform hover:-translate-y-0.5 ${
                  ativa ? "border-contorno bg-superficie-2 shadow-[2px_2px_0_var(--sombra)]" : "border-linha-forte"
                }`}
              >
                <span className="flex -space-x-1" aria-hidden>
                  {[p.cores.fundo, p.cores.principal, p.cores.destaque, p.cores.secundaria].map((c, i) => (
                    <span key={i} className="size-4 rounded-full border border-black/40" style={{ background: c }} />
                  ))}
                </span>
                {p.nome}
              </button>
            );
          })}
        </div>
      </div>

      {/* cores livres */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CAMPOS.map(([k, nome, ajuda]) => (
          <label key={k} className="block rounded-xl border-2 border-linha p-2">
            <span className="block text-sm font-bold">{nome}</span>
            <span className="block text-xs text-tinta-suave">{ajuda}</span>
            <span className="mt-1.5 flex items-center gap-2">
              <input
                type="color"
                value={cores[k]}
                onChange={(e) => setCores({ ...cores, [k]: e.target.value })}
                className="size-9 cursor-pointer rounded-lg border-2 border-contorno bg-transparent"
                aria-label={`Cor ${nome}`}
              />
              <code className="text-xs">{cores[k]}</code>
            </span>
          </label>
        ))}
      </div>

      {/* prévia */}
      <div>
        <p className="mb-2 text-sm font-bold">Prévia</p>
        <div className="flex gap-3 rounded-2xl border-2 border-black/60 p-3" style={{ background: cores.fundo }}>
          <div className="flex w-28 shrink-0 flex-col gap-1.5 rounded-xl p-2" style={{ background: cores.principal, color: tinta }}>
            <span className="rounded-full px-2 py-1 text-xs font-bold" style={{ background: cores.destaque, color: textoSobre(cores.destaque) }}>
              Clínicas
            </span>
            <span className="px-2 text-xs opacity-80">Servidor</span>
            <span className="px-2 text-xs opacity-80">Dashboard</span>
          </div>
          <div className="min-w-0 flex-1 rounded-xl border-2 border-black/50 p-3" style={{ background: cores.principal, color: tinta }}>
            <p className="font-titulo font-extrabold">Clínica Sorriso</p>
            <p className="text-xs" style={{ color: misturar(tinta, cores.principal, 0.35) }}>
              Odontologia, ativa
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full" style={{ background: cores.secundaria }} /> WhatsApp conectado
              </span>
              <span className="rounded-full px-2 py-0.5 font-bold" style={{ background: cores.destaque, color: textoSobre(cores.destaque) }}>
                Salvar
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <Formulario acao={acaoSalvarCores} textoBotao={mudou ? "Salvar estas cores" : "Cores atuais"} textoEnviando="Salvando…" className="flex flex-col gap-2">
          {(Object.keys(cores) as (keyof CoresPainel)[]).map((k) => (
            <input key={k} type="hidden" name={k} value={cores[k]} />
          ))}
        </Formulario>
        {personalizado && (
          <Formulario acao={acaoSalvarCores} textoBotao="Voltar ao padrão SYN" textoEnviando="…" variante="secundario" className="flex flex-col gap-2">
            <input type="hidden" name="padrao" value="1" />
          </Formulario>
        )}
      </div>
    </div>
  );
}
