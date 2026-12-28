"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Ban, Plus, UserCheck, X } from "lucide-react";
import { PerguntaNaLinha } from "@/components/pergunta-na-linha";
import { numeroLegivel } from "@/lib/formato";
import type { ListaContatosIa } from "@/lib/quem-responde";
import { acaoContatosIa } from "./acoes";

type Pessoa = { numero: string; nome: string | null };
type Contato = { telefone: string; nome: string | null };
const simples = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const fim = (n: string) => n.replace(/\D/g, "").slice(-8);

/** Uma lista: quem está nela, e um campo só para achar pelo nome ou digitar o número. */
function Lista({ lista, pessoas, contatos, titulo, ajuda, estado, icone, botao }: { lista: ListaContatosIa; pessoas: Pessoa[]; contatos: Contato[]; titulo: string; ajuda: string; estado: string; icone: ReactNode; botao: string }) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pergunta, setPergunta] = useState<{ texto: string; numero: string; por: boolean } | null>(null);
  const [ocupado, comecar] = useTransition();

  const mudar = (numero: string, por: boolean, confirmado = false) =>
    comecar(async () => {
      setErro(null);
      setPergunta(null);
      const r = await acaoContatosIa(lista, numero, por, confirmado);
      if ("erro" in r) setErro(r.erro);
      else if ("confirmar" in r) setPergunta({ texto: r.confirmar, numero, por });
      else {
        if (por) setBusca("");
        router.refresh();
      }
    });

  const digitos = busca.replace(/\D/g, "");
  const ehNumero = digitos.length >= 10 && !/[a-z]/i.test(busca);
  const jaEsta = new Set(pessoas.map((p) => fim(p.numero)));
  const achados = busca.trim()
    ? contatos.filter((c) => !jaEsta.has(fim(c.telefone)) && (simples(c.nome ?? "").includes(simples(busca.trim())) || (digitos.length >= 3 && c.telefone.includes(digitos)))).slice(0, 6)
    : [];

  return (
    <section aria-label={titulo} className="rounded-2xl border border-linha bg-superficie p-4 sm:p-5">
      <header className="mb-3 flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${lista === "so" ? "bg-ok/10 text-ok" : "bg-falha/10 text-falha"}`}>{icone}</span>
        <div className="min-w-0">
          <h2 className="font-semibold text-tinta">{titulo}</h2>
          <p className="text-sm text-tinta-suave">{ajuda}</p>
        </div>
      </header>
      <p className="mb-3 rounded-xl border border-linha bg-superficie-2 px-3 py-2 text-sm font-semibold text-tinta">Agora: {estado}</p>
      {pessoas.length > 0 && (
        <ul className="mb-3 flex max-h-64 flex-wrap gap-2 overflow-y-auto">
          {pessoas.map((p) => (
            <li key={p.numero} className="flex max-w-full items-center gap-2 rounded-full border border-linha bg-superficie-2 py-1 pr-1 pl-3 text-sm">
              <span className="truncate">
                {p.nome ? <b className="font-semibold">{p.nome} </b> : null}
                {numeroLegivel(p.numero)}
              </span>
              <button type="button" disabled={ocupado} onClick={() => mudar(p.numero, false)} aria-label={`Tirar ${p.nome ?? numeroLegivel(p.numero)} da lista`} title="Tirar da lista" className="grid size-7 shrink-0 place-items-center rounded-full text-tinta-suave transition hover:bg-falha/10 hover:text-falha">
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ehNumero) mudar(busca, true);
          else if (achados.length === 1) mudar(achados[0].telefone, true);
          else setErro("Escolha um contato da lista ou digite o número com DDD.");
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="min-w-0 flex-1 basis-56">
          <span className="mb-0.5 block text-xs font-semibold text-tinta-suave">Nome do contato ou número com DDD</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: Maria ou (15) 99999-0000" autoComplete="off" className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta placeholder:text-tinta-suave/70" />
        </label>
        <button type="submit" disabled={ocupado || !busca.trim()} className="botao botao-primario inline-flex items-center gap-1.5 px-4 py-2 text-sm">
          <Plus aria-hidden className="size-4" /> {ocupado ? "Salvando…" : botao}
        </button>
      </form>
      {achados.length > 0 && (
        <ul className="mt-2 divide-y divide-linha rounded-xl border border-linha">
          {achados.map((c) => (
            <li key={c.telefone}>
              <button type="button" disabled={ocupado} onClick={() => mudar(c.telefone, true)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-tinta transition hover:bg-realce">
                <span className="min-w-0 flex-1 truncate">
                  {c.nome ? <b className="font-semibold">{c.nome} </b> : null}
                  {numeroLegivel(c.telefone)}
                </span>
                <Plus aria-hidden className="size-4 shrink-0 text-azul" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite" className="mt-3 empty:hidden">
        {pergunta && (
          <PerguntaNaLinha
            pergunta={pergunta.texto}
            aoCancelar={() => setPergunta(null)}
            sim={
              <button type="button" disabled={ocupado} onClick={() => mudar(pergunta.numero, pergunta.por, true)} className="botao botao-primario px-3 py-1 text-sm">
                Sim, pode mudar
              </button>
            }
          />
        )}
        {erro && <p className="rounded-xl bg-falha/10 px-3 py-2 text-sm font-semibold text-falha">{erro}</p>}
      </div>
    </section>
  );
}

export function ListasContatosIa({ so, nunca, contatos }: { so: Pessoa[]; nunca: Pessoa[]; contatos: Contato[] }) {
  const pessoas = (n: number) => `${n} ${n === 1 ? "contato" : "contatos"}`;
  return (
    <div className="space-y-4">
      <Lista
        lista="nunca"
        pessoas={nunca}
        contatos={contatos}
        titulo="A IA nunca responde"
        ajuda="Família, amigos, fornecedores… Quem estiver aqui não recebe resposta da IA. As mensagens continuam chegando em Conversas."
        estado={nunca.length ? `a IA não responde ${pessoas(nunca.length)}.` : "ninguém nesta lista."}
        icone={<Ban aria-hidden className="size-5" />}
        botao="Adicionar à lista"
      />
      <Lista
        lista="so"
        pessoas={so}
        contatos={contatos}
        titulo="A IA só responde estes contatos"
        ajuda="Deixe vazia para a IA responder todo mundo. Com alguém aqui, no privado ela responde só quem está na lista. Não vale para grupos."
        estado={so.length ? `a IA responde só ${pessoas(so.length)}. Os outros ficam sem resposta dela.` : "lista vazia: a IA responde todo mundo, menos quem está em “nunca responde”."}
        icone={<UserCheck aria-hidden className="size-5" />}
        botao="Adicionar à lista"
      />
      <p className="text-xs text-tinta-suave">Estas listas não ligam nem desligam a sua IA: elas só escolhem com quem ela fala quando está ligada.</p>
    </div>
  );
}
