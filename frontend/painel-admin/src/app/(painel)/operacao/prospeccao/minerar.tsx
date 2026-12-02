"use client";

import type React from "react";

import Link from "next/link";
import { useContext, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";

const campo = "w-full min-w-0 rounded-lg border-2 border-contorno bg-superficie px-2 py-1.5 text-sm";

/**
 * Onde procurar leads (etapa 8): a partir do nicho e da cidade, abre a busca pronta no Google Maps,
 * no Google, no Instagram e no LinkedIn. E começa a sessão de prospecção com os mesmos filtros.
 */
export function OndeProcurar() {
  const [nicho, setNicho] = useState("");
  const [cidade, setCidade] = useState("");
  const termo = [nicho.trim(), cidade.trim()].filter(Boolean).join(" ");
  const q = encodeURIComponent;
  const buscas: [string, string][] = [
    ["Google Maps", `https://www.google.com/maps/search/${q([nicho.trim(), cidade.trim() && `em ${cidade.trim()}`].filter(Boolean).join(" "))}`],
    ["Google", `https://www.google.com/search?q=${q(`${termo} whatsapp`)}`],
    ["Instagram", `https://www.google.com/search?q=${q(`site:instagram.com ${termo}`)}`],
    ["LinkedIn", `https://www.linkedin.com/search/results/companies/?keywords=${q(termo)}`],
  ];
  const sessao = `/operacao/prospeccao/sessao?${new URLSearchParams(Object.entries({ nicho: nicho.trim(), cidade: cidade.trim() }).filter(([, v]) => v))}`;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm font-bold">
          Nicho
          <input value={nicho} onChange={(e) => setNicho(e.target.value)} placeholder="Ex.: clínica odontológica" className={campo} />
        </label>
        <label className="text-sm font-bold">
          Cidade
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: Sorocaba" className={campo} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {buscas.map(([nome, href]) => (
          <a
            key={nome}
            href={termo ? href : undefined}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!termo}
            className={`botao botao-secundario px-3 py-1.5 text-sm ${termo ? "" : "pointer-events-none opacity-50"}`}
          >
            Buscar no {nome} ↗
          </a>
        ))}
        <Link href={sessao} className="botao botao-primario px-3 py-1.5 text-sm">
          Começar sessão de prospecção →
        </Link>
      </div>
      <p className="text-xs text-tinta-suave">
        As buscas abrem em outra aba. Achou um lead? Cadastre embaixo (ou importe a planilha). A sessão mostra um lead frio por vez{termo ? ` (de "${termo}")` : ""}.
      </p>
    </div>
  );
}

type Linha = { empresa: string; contato: string; whatsapp: string; instagram: string; site: string; cidade: string; nicho: string; canal: string };
const vazia = (base: Partial<Linha> = {}): Linha => ({ empresa: "", contato: "", whatsapp: "", instagram: "", site: "", cidade: "", nicho: "", canal: "", ...base });

/** Cadastro rápido: várias linhas de lead de uma vez, com cidade/nicho/origem para todas. */
export function CadastroRapido({
  canais,
  cadastrar,
  nichos = [],
}: {
  canais: [string, string][];
  /** Nichos que já temos (áreas dos clientes e os já usados nos leads): aparecem ao clicar no campo. */
  nichos?: string[];
  cadastrar: (linhas: Record<string, string>[], canalPadrao: string) => Promise<Resultado>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [padrao, setPadrao] = useState({ cidade: "", nicho: "", canal: "outro" });
  const [linhas, setLinhas] = useState<Linha[]>([vazia(), vazia(), vazia()]);
  const [r, setR] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  // Enter (ou o botão) na "cidade/nicho de todos": preenche de verdade as linhas que estão em branco
  const aplicar = (campoDe: "cidade" | "nicho") => {
    const v = padrao[campoDe].trim();
    if (v) setLinhas((ls) => ls.map((l) => (l[campoDe].trim() ? l : { ...l, [campoDe]: v })));
  };
  const aoEnter = (campoDe: "cidade" | "nicho") => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    aplicar(campoDe);
  };
  const mudar = (i: number, p: Partial<Linha>) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const enviar = () =>
    comecar(async () => {
      const prontas = linhas
        .filter((l) => Object.entries(l).some(([k, v]) => k !== "canal" && v.trim()))
        .map((l) => ({ ...l, cidade: l.cidade || padrao.cidade, nicho: l.nicho || padrao.nicho, canal: l.canal || padrao.canal }));
      const x = await cadastrar(prontas, padrao.canal);
      setR(x);
      if (x?.ok) setLinhas([vazia(), vazia(), vazia()]);
    });

  if (somenteLeitura) return <p className="text-sm text-tinta-suave">Seu acesso é só de leitura.</p>;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-sm font-bold">
          Cidade de todos
          <input value={padrao.cidade} onChange={(e) => setPadrao({ ...padrao, cidade: e.target.value })} onKeyDown={aoEnter("cidade")} className={campo} placeholder="Digite e aperte Enter" />
        </label>
        <label className="text-sm font-bold">
          Nicho de todos
          <input value={padrao.nicho} onChange={(e) => setPadrao({ ...padrao, nicho: e.target.value })} onKeyDown={aoEnter("nicho")} list="nichos-syn" className={campo} placeholder="Escolha ou digite e aperte Enter" />
        </label>
        <label className="text-sm font-bold">
          Origem de todos
          <select value={padrao.canal} onChange={(e) => setPadrao({ ...padrao, canal: e.target.value })} className={campo}>
            {canais.map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <datalist id="nichos-syn">
        {nichos.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <p className="text-xs text-tinta-suave">Cidade e nicho de todos: aperte Enter para preencher as linhas em branco abaixo. O nicho mostra a lista do que já temos ao clicar.</p>
      <div className="space-y-2">
        {linhas.map((l, i) => (
          <div key={i} className="grid grid-cols-2 items-center gap-1.5 rounded-xl border-2 border-dashed border-linha p-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1fr_1fr_8rem_auto]">
            <input
              value={l.empresa}
              onChange={(e) => mudar(i, { empresa: e.target.value })}
              placeholder="Empresa *"
              aria-label={`Empresa da linha ${i + 1}`}
              className={`${campo} col-span-2 sm:col-span-1`}
            />
            <input value={l.contato} onChange={(e) => mudar(i, { contato: e.target.value })} placeholder="Contato" aria-label="Contato" className={campo} />
            <input value={l.whatsapp} onChange={(e) => mudar(i, { whatsapp: e.target.value })} placeholder="WhatsApp" inputMode="tel" aria-label="WhatsApp" className={campo} />
            <input value={l.instagram} onChange={(e) => mudar(i, { instagram: e.target.value })} placeholder="@instagram" aria-label="Instagram" className={campo} />
            <input value={l.site} onChange={(e) => mudar(i, { site: e.target.value })} placeholder="Site" inputMode="url" aria-label="Site" className={campo} />
            <input value={l.cidade} onChange={(e) => mudar(i, { cidade: e.target.value })} placeholder={padrao.cidade || "Cidade"} aria-label="Cidade" className={campo} />
            <input value={l.nicho} onChange={(e) => mudar(i, { nicho: e.target.value })} placeholder={padrao.nicho || "Nicho"} aria-label="Nicho" list="nichos-syn" className={campo} />
            <select value={l.canal} onChange={(e) => mudar(i, { canal: e.target.value })} aria-label="Origem" className={campo}>
              <option value="">Origem: a de todos</option>
              {canais.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setLinhas((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [vazia()]))}
              className="justify-self-end rounded-full p-1 text-falha hover:bg-superficie-2"
              aria-label="Tirar linha"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
      </div>
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setLinhas((ls) => [...ls, vazia(), vazia(), vazia()])} disabled={linhas.length >= 200} className="botao botao-secundario px-3 py-1.5 text-sm">
          <Plus aria-hidden className="size-4" /> 3 linhas
        </button>
        <button type="button" onClick={enviar} disabled={indo} className="botao botao-primario px-3 py-1.5 text-sm">
          {indo ? "Cadastrando…" : "Cadastrar todos"}
        </button>
      </div>
      <p className="text-xs text-tinta-suave">Linhas vazias são ignoradas. Quem já existe (mesmo telefone, e-mail ou nome) fica de fora e aparece no aviso.</p>
    </div>
  );
}
