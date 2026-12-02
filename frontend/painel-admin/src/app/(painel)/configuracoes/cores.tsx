"use client";

import { useState } from "react";
import { Formulario } from "@/components/formulario";
import { Campo } from "@/components/ui";
import { type CoresPainel, misturar, textoSobre } from "@/lib/cores";
import { acaoApagarPaleta, acaoPaletasProntas, acaoSalvarCores, acaoSalvarPaleta } from "./acoes";

const CAMPOS: [keyof CoresPainel, string, string][] = [
  ["fundo", "Fundo", "Atrás de tudo"],
  ["principal", "Principal", "Menu e cartões"],
  ["destaque", "Destaque", "Botões e item ativo"],
  ["secundaria", "Secundária", "Detalhes e “ok”"],
];
const CHAVES = CAMPOS.map(([k]) => k);
const iguais = (a: CoresPainel, b: CoresPainel) => CHAVES.every((k) => a[k].toLowerCase() === b[k].toLowerCase());

function CoresEscondidas({ cores }: { cores: CoresPainel }) {
  return (
    <>
      {CHAVES.map((k) => (
        <input key={k} type="hidden" name={k} value={cores[k]} />
      ))}
    </>
  );
}

/**
 * Paletas com nome (26/11/2026): clicar numa paleta carrega as cores; dá para mudar as cores,
 * usar no painel, salvar como nova paleta (com nome), renomear/atualizar a escolhida ou apagá-la.
 */
export function EditorCores({ salvas, personalizado, paletas }: { salvas: CoresPainel; personalizado: boolean; paletas: { id: string; nome: string; cores: CoresPainel }[] }) {
  const [cores, setCores] = useState<CoresPainel>(salvas);
  const [escolhida, setEscolhida] = useState<string | null>(() => paletas.find((p) => iguais(p.cores, salvas))?.id ?? null);
  const sel = paletas.find((p) => p.id === escolhida) ?? null;
  const emUso = iguais(cores, salvas);
  const tinta = textoSobre(cores.principal);

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold">
            Paletas <span className="font-normal text-tinta-suave">· clique numa para usar, renomear ou apagar (mais abaixo). Para criar uma nova, ajuste as cores e use “Salvar como nova paleta”.</span>
          </p>
          <Formulario acao={acaoPaletasProntas} textoBotao="+ Adicionar paletas prontas" textoEnviando="…" variante="secundario" className="[&_button]:px-3 [&_button]:py-1 [&_button]:text-xs" />
        </div>
        <div className="flex flex-wrap gap-2">
          {paletas.map((p) => {
            const ativa = p.id === escolhida;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setCores(p.cores);
                  setEscolhida(p.id);
                }}
                aria-pressed={ativa}
                className={`flex items-center gap-2 rounded-full border-2 px-2 py-1 text-sm font-bold transition-transform hover:-translate-y-0.5 ${
                  ativa ? "border-contorno bg-superficie-2 shadow-[2px_2px_0_var(--sombra)]" : "border-linha-forte"
                }`}
              >
                <span className="flex -space-x-1" aria-hidden>
                  {CHAVES.map((k) => (
                    <span key={k} className="size-4 rounded-full border border-black/40" style={{ background: p.cores[k] }} />
                  ))}
                </span>
                {p.nome}
                {iguais(p.cores, salvas) && <span className="text-xs font-normal text-tinta-suave">(em uso)</span>}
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
              Clientes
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

      {/* usar no painel */}
      <div className="flex flex-wrap items-start gap-3">
        <Formulario acao={acaoSalvarCores} textoBotao={emUso ? "Estas são as cores em uso" : "Usar estas cores no painel"} textoEnviando="Salvando…" className="flex flex-col gap-2">
          <CoresEscondidas cores={cores} />
        </Formulario>
        {personalizado && (
          <Formulario acao={acaoSalvarCores} textoBotao="Voltar ao padrão SYN" textoEnviando="…" variante="secundario" className="flex flex-col gap-2">
            <input type="hidden" name="padrao" value="1" />
          </Formulario>
        )}
      </div>

      {/* salvar com nome */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border-2 border-dashed border-linha p-3">
          <p className="text-sm font-bold">Salvar como nova paleta</p>
          <p className="mb-2 text-xs text-tinta-suave">Guarda as cores de cima com o nome que você quiser.</p>
          <Formulario acao={acaoSalvarPaleta} textoBotao="Salvar nova paleta" variante="secundario" className="flex flex-wrap items-end gap-2">
            <CoresEscondidas cores={cores} />
            <Campo rotulo="Nome" name="nome" required maxLength={30} placeholder="ex.: Azul da SYN" className="min-w-0 flex-1" />
          </Formulario>
        </div>
        {sel && (
          <div key={sel.id} className="rounded-xl border-2 border-dashed border-linha p-3">
            <p className="text-sm font-bold">Paleta escolhida: {sel.nome}</p>
            <p className="mb-2 text-xs text-tinta-suave">Troque o nome e/ou as cores de cima e salve. Ou apague a paleta (as cores em uso não mudam).</p>
            <Formulario acao={acaoSalvarPaleta} textoBotao="Salvar alterações" variante="secundario" className="flex flex-wrap items-end gap-2">
              <CoresEscondidas cores={cores} />
              <input type="hidden" name="id" value={sel.id} />
              <Campo rotulo="Nome" name="nome" required maxLength={30} defaultValue={sel.nome} className="min-w-0 flex-1" />
            </Formulario>
            <Formulario
              acao={acaoApagarPaleta.bind(null, sel.id)}
              textoBotao="Apagar esta paleta"
              textoEnviando="Apagando…"
              variante="discreto"
              className="mt-2"
              confirmar={`Apagar a paleta "${sel.nome}"?`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
