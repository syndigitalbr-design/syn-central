"use client";

import { useState } from "react";
import { Formulario } from "@/components/formulario";
import { Campo } from "@/components/ui";
import { CAMPOS_COR, type CoresPainel, cssDasCores, SINAIS_PADRAO, textoSobre, variaveisDasCores } from "@/lib/cores";
import { acaoApagarPaleta, acaoPaletasProntas, acaoSalvarCores, acaoSalvarPaleta } from "./acoes";

const CHAVES = CAMPOS_COR.map((c) => c.chave);
const iguais = (a: CoresPainel, b: CoresPainel) => CHAVES.every((k) => (a[k] ?? "").toLowerCase() === (b[k] ?? "").toLowerCase());
const GRUPOS = ["Base", "Destaques", "Sinais"] as const;
const AJUDA_GRUPO: Record<(typeof GRUPOS)[number], string> = {
  Base: "Fundo, cartões, menu, texto e bordas",
  Destaques: "Botões, item ativo e detalhes",
  Sinais: "Verde = bom, vermelho = ruim, em qualquer tema",
};

function CoresEscondidas({ cores }: { cores: CoresPainel }) {
  return (
    <>
      {CHAVES.map((k) => (
        <input key={k} type="hidden" name={k} value={cores[k] ?? ""} />
      ))}
    </>
  );
}

/** Cor automática que o painel usaria se o campo ficasse vazio (para mostrar no seletor). */
function automatica(c: CoresPainel, k: keyof CoresPainel): string {
  const v = variaveisDasCores(c);
  const mapa: Partial<Record<keyof CoresPainel, string>> = { texto: v["--tinta"], menu: v["--lateral"], contorno: v["--contorno"], ...SINAIS_PADRAO };
  return mapa[k] ?? "#000000";
}

/**
 * APARÊNCIA (03/12/2026): escolha livre em 10 lugares (Base, Destaques, Sinais). Os campos opcionais
 * ficam no "Automático" até você mexer. Enquanto você escolhe, o painel inteiro já mostra as cores
 * (prévia ao vivo); só vale para todos depois de "Usar estas cores". A paleta vale nos dois temas.
 * Não cria mais "Minhas cores N" sozinho: salvar paleta é só quando você pedir.
 */
export function EditorCores({ salvas, personalizado, paletas }: { salvas: CoresPainel; personalizado: boolean; paletas: { id: string; nome: string; cores: CoresPainel }[] }) {
  const [cores, setCores] = useState<CoresPainel>(salvas);
  const [escolhida, setEscolhida] = useState<string | null>(() => paletas.find((p) => iguais(p.cores, salvas))?.id ?? null);
  const sel = paletas.find((p) => p.id === escolhida) ?? null;
  const emUso = iguais(cores, salvas);
  const v = variaveisDasCores(cores);

  return (
    <div className="space-y-5">
      {/* prévia ao vivo: o painel inteiro muda enquanto você escolhe */}
      {!emUso && <style>{cssDasCores(cores)}</style>}

      {/* paletas em cartões */}
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold">
            Paletas <span className="font-normal text-tinta-suave">· clique para experimentar (o painel muda na hora)</span>
          </p>
          <Formulario acao={acaoPaletasProntas} textoBotao="+ Paletas prontas (claras e escuras)" textoEnviando="…" variante="secundario" className="[&_button]:px-3 [&_button]:py-1 [&_button]:text-xs" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {paletas.map((p) => {
            const ativa = p.id === escolhida;
            const tinta = p.cores.texto ?? textoSobre(p.cores.principal);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setCores(p.cores);
                  setEscolhida(p.id);
                }}
                aria-pressed={ativa}
                className={`overflow-hidden rounded-xl border-2 text-left transition-transform hover:-translate-y-0.5 ${ativa ? "border-acao shadow-[3px_3px_0_var(--sombra)]" : "border-linha-forte"}`}
              >
                <span className="flex h-14 gap-1.5 p-2" style={{ background: p.cores.fundo }} aria-hidden>
                  <span className="w-1/4 rounded-md" style={{ background: p.cores.menu ?? p.cores.principal }} />
                  <span className="flex flex-1 flex-col justify-between rounded-md p-1.5" style={{ background: p.cores.principal }}>
                    <span className="h-1.5 w-2/3 rounded-full" style={{ background: tinta, opacity: 0.7 }} />
                    <span className="flex gap-1">
                      <span className="h-2 w-6 rounded-full" style={{ background: p.cores.destaque }} />
                      <span className="h-2 w-3 rounded-full" style={{ background: p.cores.secundaria }} />
                    </span>
                  </span>
                </span>
                <span className="flex items-center justify-between gap-1 bg-superficie px-2 py-1.5 text-xs font-bold">
                  <span className="truncate">{p.nome}</span>
                  {iguais(p.cores, salvas) && <span className="shrink-0 rounded-full bg-ok/20 px-1.5 text-[10px] text-ok">em uso</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* cores livres, em grupos */}
      <section className="grid gap-3 lg:grid-cols-3">
        {GRUPOS.map((g) => (
          <div key={g} className="rounded-xl border-2 border-linha p-3">
            <p className="font-titulo font-extrabold">{g}</p>
            <p className="mb-2 text-xs text-tinta-suave">{AJUDA_GRUPO[g]}</p>
            <ul className="space-y-2">
              {CAMPOS_COR.filter((c) => c.grupo === g).map((c) => {
                const auto = c.opcional && !cores[c.chave];
                const valor = cores[c.chave] ?? automatica(cores, c.chave);
                return (
                  <li key={c.chave} className="flex items-center gap-2">
                    <input
                      type="color"
                      value={valor}
                      onChange={(e) => {
                        setCores({ ...cores, [c.chave]: e.target.value });
                        setEscolhida(null);
                      }}
                      className={`size-9 shrink-0 cursor-pointer rounded-lg border-2 border-contorno bg-transparent ${auto ? "opacity-60" : ""}`}
                      aria-label={`Cor: ${c.nome}`}
                    />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block text-sm font-bold">{c.nome}</span>
                      <span className="block truncate text-xs text-tinta-suave">{auto ? c.ajuda : valor}</span>
                    </span>
                    {c.opcional && !auto && (
                      <button
                        type="button"
                        onClick={() => {
                          const n = { ...cores };
                          delete n[c.chave];
                          setCores(n);
                        }}
                        className="shrink-0 rounded-full border border-linha-forte px-2 py-0.5 text-[11px] font-bold hover:bg-superficie-2"
                      >
                        Automático
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      {/* mini prévia (com os sinais) */}
      <section className="flex flex-wrap gap-3 rounded-2xl border-2 p-3" style={{ background: v["--papel"], borderColor: v["--contorno"] }}>
        <div className="flex w-28 shrink-0 flex-col gap-1.5 rounded-xl p-2" style={{ background: v["--lateral"], color: textoSobre(v["--lateral"]) }}>
          <span className="rounded-full px-2 py-1 text-xs font-bold" style={{ background: cores.destaque, color: textoSobre(cores.destaque) }}>
            Clientes
          </span>
          <span className="px-2 text-xs opacity-80">Dashboard</span>
          <span className="px-2 text-xs opacity-80">Operação</span>
        </div>
        <div className="min-w-0 flex-1 rounded-xl border-2 p-3" style={{ background: v["--superficie"], color: v["--tinta"], borderColor: v["--contorno"] }}>
          <p className="font-titulo font-extrabold">Clínica Sorriso</p>
          <p className="text-xs" style={{ color: v["--tinta-suave"] }}>
            Odontologia, ativa
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
            <span style={{ color: v["--ok"] }}>▲ Lucro R$ 1.200</span>
            <span style={{ color: v["--falha"] }}>▼ 2 atrasados</span>
            <span style={{ color: v["--atencao"] }}>● Esperando</span>
            <span className="rounded-full px-2 py-0.5" style={{ background: cores.destaque, color: textoSobre(cores.destaque) }}>
              Salvar
            </span>
          </div>
        </div>
      </section>

      {/* usar no painel */}
      <div className="flex flex-wrap items-start gap-3">
        <Formulario acao={acaoSalvarCores} textoBotao={emUso ? "Estas são as cores em uso" : "Usar estas cores no painel"} textoEnviando="Salvando…" className="flex flex-col gap-2">
          <CoresEscondidas cores={cores} />
        </Formulario>
        {!emUso && (
          <button type="button" onClick={() => setCores(salvas)} className="rounded-full border-2 border-linha-forte px-4 py-2 text-sm font-bold hover:bg-superficie-2">
            Desfazer (voltar às cores em uso)
          </button>
        )}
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
          <p className="mb-2 text-xs text-tinta-suave">Guarda as cores acima com o nome que você quiser.</p>
          <Formulario acao={acaoSalvarPaleta} textoBotao="Salvar nova paleta" variante="secundario" className="flex flex-wrap items-end gap-2">
            <CoresEscondidas cores={cores} />
            <Campo rotulo="Nome" name="nome" required maxLength={30} placeholder="ex.: Azul da SYN" className="min-w-0 flex-1" />
          </Formulario>
        </div>
        {sel && (
          <div key={sel.id} className="rounded-xl border-2 border-dashed border-linha p-3">
            <p className="text-sm font-bold">Paleta escolhida: {sel.nome}</p>
            <p className="mb-2 text-xs text-tinta-suave">Troque o nome e/ou as cores acima e salve. Ou apague a paleta (as cores em uso não mudam).</p>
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

