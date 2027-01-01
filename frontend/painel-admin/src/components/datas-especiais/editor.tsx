"use client";

import { useState, type ReactNode } from "react";
import { CalendarPlus, CalendarX, PartyPopper, Plus, Trash2 } from "lucide-react";
import { Formulario, type AcaoFormulario } from "@/components/formulario";
import type { DataEspecial } from "@/db/schema";

const campo = "w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta placeholder:text-tinta-suave/70";
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

/** "2026-12-28" → "segunda-feira" (sem fuso: é só a data). */
function diaDaSemana(data: string) {
  const [a, m, d] = data.split("-").map(Number);
  if (!a || !m || !d) return "";
  return DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
}

/** Próximo dia (a partir de amanhã) que cai no dia da semana `alvo` (0 = domingo). */
function proximo(hoje: string, alvo: number) {
  const [a, m, d] = hoje.split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + 1));
  while (t.getUTCDay() !== alvo) t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}

/** Para comparar o que está na tela com o salvo: o banco devolve os campos e as datas em outra ordem. */
const chave = (l: DataEspecial[]) => JSON.stringify(l.map((d) => [d.data, d.tipo, d.nome, d.das, d.ate, d.obs.trim()].join("|")).sort());

function Rotulo({ texto, children }: { texto: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-xs font-semibold text-tinta-suave">{texto}</span>
      {children}
    </label>
  );
}

/**
 * DATAS ESPECIAIS (24/12/2026, pedido do Breno para a Rock's Pizza Bar). Uma tela só, usada no painel
 * do cliente e no admin: dias em que abre fora do padrão e promoções a mais (ex.: happy hour extra).
 * O padrão não muda. Se outra pessoa salvar (o cliente ou a SYN) e esta tela não tiver nada por
 * salvar, a lista se atualiza sozinha.
 */
export function EditorDatasEspeciais({ inicial, salvar, hoje, quem }: { inicial: DataEspecial[]; salvar: AcaoFormulario; hoje: string; quem: "cliente" | "admin" }) {
  const textoInicial = chave(inicial);
  const [salvo, setSalvo] = useState(textoInicial);
  const [lista, setLista] = useState(inicial);
  // chegou versão nova do servidor (salvou aqui, ou o outro painel salvou): sem nada por salvar, mostra ela
  if (textoInicial !== salvo) {
    setSalvo(textoInicial);
    if (chave(lista) === salvo) setLista(inicial);
  }
  const mexeu = chave(lista) !== salvo;

  const trocar = (i: number, k: keyof DataEspecial, v: string) => setLista((l) => l.map((d, j) => (j === i ? { ...d, [k]: v } : d)));
  const tirar = (i: number) => setLista((l) => l.filter((_, j) => j !== i));
  const novo = (tipo: DataEspecial["tipo"]) =>
    setLista((l) => [
      ...l,
      tipo === "fechado"
        ? { tipo, data: hoje, nome: "", das: "", ate: "", obs: "" }
        : tipo === "abre"
        ? { tipo, data: proximo(hoje, 1), nome: "", das: "18:30", ate: "23:00", obs: "" }
        : { tipo, data: proximo(hoje, 2), nome: "Happy hour", das: "16:00", ate: "19:30", obs: "" },
    ]);

  const linha = (d: DataEspecial, i: number) => (
    <div key={i} className={`grid grid-cols-2 gap-2 rounded-xl border border-linha bg-superficie-2 p-3 lg:grid-cols-[170px_110px_110px_minmax(0,1fr)_40px] lg:items-end ${d.data && d.data < hoje ? "opacity-50" : ""}`}>
      <div className="col-span-2 lg:col-span-1">
        <Rotulo texto={d.data ? `Dia (${diaDaSemana(d.data)})` : "Dia"}>
          <input className={campo} type="date" required min={hoje} value={d.data} onChange={(e) => trocar(i, "data", e.target.value)} />
        </Rotulo>
      </div>
      {d.tipo === "fechado" ? (
        <p className="col-span-2 self-end rounded-xl bg-falha/10 px-3 py-2 text-center text-[15px] font-semibold text-falha">Fechado o dia todo</p>
      ) : (
        <>
          <Rotulo texto={d.tipo === "abre" ? "Abre às" : "Começa às"}>
            <input className={campo} type="time" value={d.das} onChange={(e) => trocar(i, "das", e.target.value)} />
          </Rotulo>
          <Rotulo texto={d.tipo === "abre" ? "Fecha às" : "Termina às"}>
            <input className={campo} type="time" value={d.ate} onChange={(e) => trocar(i, "ate", e.target.value)} />
          </Rotulo>
        </>
      )}
      <div className="col-span-2 grid gap-2 lg:col-span-1 lg:grid-cols-[minmax(0,140px)_minmax(0,1fr)]">
        {d.tipo === "evento" && (
          <Rotulo texto="Nome">
            <input className={campo} value={d.nome} maxLength={60} placeholder="Happy hour" onChange={(e) => trocar(i, "nome", e.target.value)} />
          </Rotulo>
        )}
        <div className={d.tipo === "evento" ? "" : "lg:col-span-2"}>
          <Rotulo texto="Recado para a IA (opcional)">
            <input className={campo} value={d.obs} maxLength={160} placeholder={d.tipo === "fechado" ? "Ex.: fechado por causa do feriado" : d.tipo === "abre" ? "Ex.: aberto por causa do fim de ano" : "Ex.: só no salão"} onChange={(e) => trocar(i, "obs", e.target.value)} />
          </Rotulo>
        </div>
      </div>
      <div className="col-span-2 flex justify-end lg:col-span-1">
        <button type="button" onClick={() => tirar(i)} aria-label="Tirar esta data" title="Tirar esta data" className="grid size-10 place-items-center rounded-xl text-tinta-suave transition hover:bg-falha/10 hover:text-falha">
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );

  const grupo = (tipo: DataEspecial["tipo"], Icone: typeof CalendarPlus, titulo: string, ajuda: string, botao: string) => {
    const itens = lista.map((d, i) => [d, i] as const).filter(([d]) => d.tipo === tipo);
    return (
      <section className="rounded-2xl border border-linha bg-superficie p-4 sm:p-5">
        <header className="mb-3 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-azul/10 text-azul">
            <Icone aria-hidden className="size-5" />
          </span>
          <div>
            <h2 className="font-semibold text-tinta">{titulo}</h2>
            <p className="text-sm text-tinta-suave">{ajuda}</p>
          </div>
        </header>
        <div className="space-y-2">
          {itens.length === 0 && <p className="rounded-xl border border-dashed border-linha p-3 text-sm text-tinta-suave">Nenhuma data cadastrada. A IA segue o padrão de sempre.</p>}
          {itens.map(([d, i]) => linha(d, i))}
          <button type="button" onClick={() => novo(tipo)} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-linha px-3 py-2 text-sm font-semibold text-tinta-media transition hover:border-azul hover:text-azul">
            <Plus aria-hidden className="size-4" /> {botao}
          </button>
        </div>
      </section>
    );
  };

  return (
    <Formulario acao={salvar} textoBotao="Salvar datas especiais" className="space-y-4" manterCampos semRascunho>
      <input type="hidden" name="dados" value={JSON.stringify(lista)} />
      <p className="rounded-xl border border-azul/30 bg-azul/5 p-3 text-sm text-tinta-media">
        {quem === "cliente" ? "O seu horário e as suas promoções de sempre continuam iguais." : "O padrão do cliente (o que está no prompt) continua igual."} Aqui você cadastra <b>só os dias diferentes</b>. A IA passa a falar desses dias já na próxima resposta, e as datas que passaram saem sozinhas.
      </p>
      {grupo("fechado", CalendarX, "Fechado neste dia", "Não abre para nada: atendimento, reserva, horário, pedido, entrega ou retirada. A IA continua tirando dúvidas e diz quando vocês voltam. O que já estava marcado não é cancelado sozinho: avise essas pessoas.", "Adicionar dia fechado")}
      {grupo("abre", CalendarPlus, "Dias abertos fora do padrão", "Ex.: uma segunda-feira em que vocês vão abrir. Coloque o horário desse dia.", "Adicionar dia aberto")}
      {grupo("evento", PartyPopper, "Happy hour e promoções a mais", "Ex.: happy hour também na terça e na quarta. Os dias de sempre continuam valendo; os descontos são os mesmos de sempre.", "Adicionar happy hour extra")}
      {mexeu && <p className="text-sm font-semibold text-laranja-suave">Você tem mudanças que ainda não foram salvas.</p>}
    </Formulario>
  );
}
