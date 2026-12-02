"use client";

import Link from "next/link";
import { useContext, useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";
import { dataParaDia, diaParaData, FUSO_MS, NOMES_TIPO_TAREFA, type TipoTarefa, type Vista } from "@/lib/agenda-datas";
import type { NovaTarefa } from "../acoes";

/**
 * Grade da Agenda (Operação, etapa 5). Dia/semana: arraste numa área vazia para criar (de 30 em
 * 30 min); arraste um bloco para remarcar (também para outro dia). No celular: toque num horário
 * para criar; toque num bloco para ver, concluir, remarcar ou excluir. Mês: clique no dia para
 * criar; arraste o bloco para outro dia (mantém a hora).
 */
export type TarefaAgenda = {
  id: string;
  tipo: TipoTarefa;
  titulo: string;
  inicio: number;
  fim: number | null;
  concluida: boolean;
  contatoId: string | null;
  empresa: string | null;
  localOuLink: string | null;
};

type Acoes = {
  criar: (d: NovaTarefa) => Promise<Resultado>;
  mover: (id: string, inicio: string, fim: string | null) => Promise<Resultado>;
  excluir: (id: string) => Promise<Resultado>;
  concluir: (id: string) => Promise<Resultado>;
};

const HORA_INI = 0; // 03/12/2026: o dia inteiro, 0h–24h (abre rolado nas 8h)
const HORA_FIM = 24;
const PX_HORA = 48;
const SLOT_MIN = 30;
const MIN = 60_000;
const COR: Record<TipoTarefa, string> = {
  followup: "bg-[#fde68a] text-[#211d3a]",
  ligacao: "bg-[#a7f3d0] text-[#211d3a]",
  reuniao: "bg-[#c4b5fd] text-[#211d3a]",
  tarefa: "bg-[#bae6fd] text-[#211d3a]",
};
const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const hhmm = (ms: number) => new Date(ms - FUSO_MS).toISOString().slice(11, 16);
const duracao = (t: TarefaAgenda) => (t.fim ? t.fim - t.inicio : SLOT_MIN * MIN);
const diaNum = (dia: string) => Number(dia.slice(8));

export type EventoExterno = { id: string; titulo: string; inicio: number; fim: number | null; link: string | null; meet: string | null };
const ESTILO_EXTERNO = "border-2 border-dashed border-linha-forte bg-superficie-2 text-tinta";

type Selecao = { dia: string; a: number; b: number }; // minutos desde 0h
type Arrasto = { id: string; x0: number; y0: number; dyTopo: number; moveu: boolean; dia?: string; min?: number };
type Formulario = { inicio: number; fim: number | null } | null;

export function GradeAgenda({
  vista,
  dias,
  mesRef,
  hoje,
  agora: agoraInicial,
  google = false,
  externos = [],
  tarefas: iniciais,
  leads,
  acoes,
}: {
  vista: Vista;
  dias: string[];
  mesRef: string;
  hoje: string;
  agora: number;
  /** agenda integrada ao Google: mostra "Adicionar ao Google Agenda" em cada tarefa */
  google?: boolean;
  /** eventos criados direto no Google Agenda da SYN (só leitura; clicar abre no Google) */
  externos?: EventoExterno[];
  tarefas: TarefaAgenda[];
  leads: { id: string; empresa: string }[];
  acoes: Acoes;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  // cópia local (remarcar aparece na hora); volta a seguir o servidor quando a tela atualiza
  const [tarefas, setTarefas] = useState(iniciais);
  const [anteriores, setAnteriores] = useState(iniciais);
  if (anteriores !== iniciais) {
    setAnteriores(iniciais);
    setTarefas(iniciais);
  }
  const [agora, setAgora] = useState(agoraInicial);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const [sel, setSel] = useState<Selecao | null>(null);
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const [novo, setNovo] = useState<Formulario>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Resultado>(null);
  const [, comecar] = useTransition();
  const corpo = useRef<HTMLDivElement>(null);

  // abre a grade perto das 8h
  useEffect(() => {
    if (corpo.current) corpo.current.scrollTop = (8 - HORA_INI) * PX_HORA - 8;
  }, [vista]);

  const remarcar = (id: string, inicio: number) => {
    const t = tarefas.find((x) => x.id === id);
    if (!t || inicio === t.inicio) return;
    const fim = t.fim ? inicio + (t.fim - t.inicio) : null;
    setTarefas((ts) => ts.map((x) => (x.id === id ? { ...x, inicio, fim } : x)));
    comecar(async () => {
      const r = await acoes.mover(id, new Date(inicio).toISOString(), fim ? new Date(fim).toISOString() : null);
      setAviso(r);
      if (r?.erro) setTarefas(iniciais);
    });
  };

  // ── dia/semana: posição do ponteiro → (dia, minuto) ──
  const pontoNaGrade = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-coluna]");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const min = HORA_INI * 60 + Math.floor(((y - r.top) / PX_HORA) * 60 / SLOT_MIN) * SLOT_MIN;
    return { dia: el.dataset.coluna!, min: Math.max(HORA_INI * 60, Math.min(HORA_FIM * 60 - SLOT_MIN, min)) };
  };

  const comecarSelecao = (e: React.PointerEvent, dia: string) => {
    if (somenteLeitura || e.button !== 0 || (e.target as HTMLElement).closest("[data-tarefa]")) return;
    const p = pontoNaGrade(e.clientX, e.clientY);
    if (!p) return;
    if (e.pointerType === "touch") {
      // toque: cria 30 min direto (arrastar no celular rola a tela)
      const ini = diaParaData(dia)!.getTime() + p.min * MIN;
      setNovo({ inicio: ini, fim: ini + SLOT_MIN * MIN });
      return;
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSel({ dia, a: p.min, b: p.min });
  };

  const moverPonteiro = (e: React.PointerEvent) => {
    if (sel) {
      const p = pontoNaGrade(e.clientX, Math.max(e.clientY, 0));
      if (p) setSel({ ...sel, b: p.min });
    }
    if (arrasto) {
      const moveu = arrasto.moveu || Math.abs(e.clientX - arrasto.x0) + Math.abs(e.clientY - arrasto.y0) > 5;
      let alvo: { dia?: string; min?: number } = {};
      if (vista === "mes") {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-dia-mes]");
        alvo = { dia: el?.dataset.diaMes };
      } else {
        const t = tarefas.find((x) => x.id === arrasto.id)!;
        // mantém os minutos "quebrados" (ex.: 9h10 arrastado vira 10h10)
        const offset = Math.round(((t.inicio - diaParaData(dataParaDia(new Date(t.inicio)))!.getTime()) / MIN) % SLOT_MIN);
        const p = pontoNaGrade(e.clientX, e.clientY - arrasto.dyTopo);
        if (p) alvo = { dia: p.dia, min: p.min + offset };
      }
      setArrasto({ ...arrasto, moveu, ...alvo });
    }
  };

  const soltar = () => {
    if (sel) {
      const a = Math.min(sel.a, sel.b);
      const b = Math.max(sel.a, sel.b) + SLOT_MIN;
      const base = diaParaData(sel.dia)!.getTime();
      setNovo({ inicio: base + a * MIN, fim: base + b * MIN });
      setSel(null);
    }
    if (arrasto) {
      const t = tarefas.find((x) => x.id === arrasto.id);
      if (t && !arrasto.moveu) setAberta(t.id);
      else if (t && arrasto.dia) {
        if (vista === "mes") {
          const minDoDia = (t.inicio - diaParaData(dataParaDia(new Date(t.inicio)))!.getTime()) / MIN;
          remarcar(t.id, diaParaData(arrasto.dia)!.getTime() + minDoDia * MIN);
        } else if (arrasto.min !== undefined) {
          remarcar(t.id, diaParaData(arrasto.dia)!.getTime() + arrasto.min * MIN);
        }
      }
      setArrasto(null);
    }
  };

  const pegarTarefa = (e: React.PointerEvent, t: TarefaAgenda) => {
    e.stopPropagation();
    if (somenteLeitura || e.pointerType === "touch" || e.button !== 0) {
      setAberta(t.id);
      return;
    }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setArrasto({ id: t.id, x0: e.clientX, y0: e.clientY, dyTopo: e.clientY - r.top, moveu: false });
  };

  const tarefaAberta = tarefas.find((t) => t.id === aberta) ?? null;

  return (
    <div onPointerMove={moverPonteiro} onPointerUp={soltar} onPointerCancel={() => (setSel(null), setArrasto(null))} className="select-none">
      {aviso?.erro && <Aviso tipo="erro">{aviso.erro}</Aviso>}

      {vista === "mes" ? (
        <div className="overflow-hidden rounded-xl border-2 border-contorno bg-superficie">
          <div className="grid grid-cols-7 border-b-2 border-contorno bg-superficie-2 text-center text-xs font-bold uppercase">
            {SEMANA.map((s) => (
              <div key={s} className="py-1.5">{s}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {dias.map((dia) => {
              const doDia = tarefas.filter((t) => dataParaDia(new Date(t.inicio)) === dia);
              const alvo = arrasto?.moveu && arrasto.dia === dia;
              return (
                <div
                  key={dia}
                  data-dia-mes={dia}
                  onClick={(e) => {
                    if (somenteLeitura || (e.target as HTMLElement).closest("[data-tarefa]")) return;
                    const ini = diaParaData(dia)!.getTime() + 9 * 60 * MIN;
                    setNovo({ inicio: ini, fim: ini + 60 * MIN });
                  }}
                  className={`min-h-24 cursor-pointer border-r-2 border-b-2 border-dashed border-linha p-1 text-left align-top transition-colors hover:bg-superficie-2 ${
                    dia.slice(0, 7) !== mesRef.slice(0, 7) ? "opacity-45" : ""
                  } ${alvo ? "bg-acao/15" : ""}`}
                >
                  <span className={`mb-1 inline-grid size-6 place-items-center rounded-full text-xs font-bold ${dia === hoje ? "bg-acao text-white" : ""}`}>{diaNum(dia)}</span>
                  <div className="space-y-0.5">
                    {doDia.slice(0, 3).map((t) => (
                      <button
                        type="button"
                        key={t.id}
                        data-tarefa
                        onPointerDown={(e) => pegarTarefa(e, t)}
                        className={`block w-full truncate rounded px-1 text-left text-[11px] font-bold ${COR[t.tipo]} ${t.concluida ? "line-through opacity-50" : ""} ${arrasto?.id === t.id && arrasto.moveu ? "opacity-40" : ""}`}
                      >
                        {hhmm(t.inicio)} {t.empresa ?? t.titulo}
                      </button>
                    ))}
                    {doDia.length > 3 && <p className="px-1 text-[11px] text-tinta-suave">+{doDia.length - 3}</p>}
                    {externos
                      .filter((g) => dataParaDia(new Date(g.inicio)) === dia)
                      .slice(0, 2)
                      .map((g) => (
                        <a
                          key={g.id}
                          data-tarefa
                          href={g.meet ?? g.link ?? undefined}
                          target="_blank"
                          rel="noreferrer"
                          title="Evento do Google Agenda da SYN"
                          className={`block w-full truncate rounded px-1 text-left text-[11px] font-bold ${ESTILO_EXTERNO}`}
                        >
                          {hhmm(g.inicio)} {g.titulo}
                        </a>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border-2 border-contorno bg-superficie">
          <div className="overflow-x-auto">
            <div style={{ minWidth: vista === "semana" ? 760 : undefined }}>
              <div className="grid overflow-y-hidden border-b-2 border-contorno bg-superficie-2 [scrollbar-gutter:stable]" style={{ gridTemplateColumns: `3.25rem repeat(${dias.length}, 1fr)` }}>
                <div />
                {dias.map((dia, i) => (
                  <div key={dia} className="py-1.5 text-center text-xs font-bold uppercase">
                    {SEMANA[vista === "dia" ? (new Date(diaParaData(dia)!.getTime() - FUSO_MS).getUTCDay() + 6) % 7 : i]}{" "}
                    <span className={`ml-0.5 inline-grid size-6 place-items-center rounded-full text-sm ${dia === hoje ? "bg-acao text-white" : ""}`}>{diaNum(dia)}</span>
                  </div>
                ))}
              </div>
              <div ref={corpo} className="max-h-[65vh] overflow-y-auto [scrollbar-gutter:stable]">
                <div className="relative grid" style={{ gridTemplateColumns: `3.25rem repeat(${dias.length}, 1fr)`, height: (HORA_FIM - HORA_INI) * PX_HORA }}>
                  <div className="relative">
                    {Array.from({ length: HORA_FIM - HORA_INI }, (_, i) => (
                      <span key={i} className="absolute right-1.5 -translate-y-1/2 text-[11px] text-tinta-suave tabular-nums" style={{ top: i * PX_HORA }}>
                        {i ? `${String(HORA_INI + i).padStart(2, "0")}:00` : ""}
                      </span>
                    ))}
                  </div>
                  {dias.map((dia) => {
                    const base = diaParaData(dia)!.getTime();
                    const doDia = tarefas.filter((t) => dataParaDia(new Date(t.inicio)) === dia);
                    const agoraMin = dia === hoje ? (agora - base) / MIN : null;
                    return (
                      <div
                        key={dia}
                        data-coluna={dia}
                        onPointerDown={(e) => comecarSelecao(e, dia)}
                        className={`relative border-l-2 border-dashed border-linha ${somenteLeitura ? "" : "cursor-cell"} ${dia === hoje ? "bg-acao/5" : ""}`}
                        style={{
                          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${PX_HORA - 1}px, var(--linha) ${PX_HORA - 1}px, var(--linha) ${PX_HORA}px)`,
                        }}
                      >
                        {agoraMin !== null && agoraMin > HORA_INI * 60 && agoraMin < HORA_FIM * 60 && (
                          <span aria-hidden className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-falha" style={{ top: ((agoraMin - HORA_INI * 60) / 60) * PX_HORA }} />
                        )}
                        {sel?.dia === dia && (
                          <div
                            className="pointer-events-none absolute inset-x-1 z-10 rounded-md border-2 border-acao bg-acao/20 px-1 text-[11px] font-bold"
                            style={{
                              top: ((Math.min(sel.a, sel.b) - HORA_INI * 60) / 60) * PX_HORA,
                              height: ((Math.abs(sel.b - sel.a) + SLOT_MIN) / 60) * PX_HORA,
                            }}
                          >
                            {hhmm(base + Math.min(sel.a, sel.b) * MIN)}–{hhmm(base + (Math.max(sel.a, sel.b) + SLOT_MIN) * MIN)}
                          </div>
                        )}
                        {arrasto?.moveu && arrasto.dia === dia && arrasto.min !== undefined && (
                          <div
                            className="pointer-events-none absolute inset-x-1 z-10 rounded-md border-2 border-dashed border-contorno bg-superficie-2/80"
                            style={{
                              top: ((arrasto.min - HORA_INI * 60) / 60) * PX_HORA,
                              height: Math.max(20, (duracao(tarefas.find((t) => t.id === arrasto.id)!) / MIN / 60) * PX_HORA),
                            }}
                          />
                        )}
                        {externos
                          .filter((g) => dataParaDia(new Date(g.inicio)) === dia)
                          .map((g) => {
                            const ini = (g.inicio - base) / MIN;
                            const fimG = g.fim ?? g.inicio + SLOT_MIN * MIN;
                            return (
                              <a
                                key={g.id}
                                data-tarefa
                                href={g.meet ?? g.link ?? undefined}
                                target="_blank"
                                rel="noreferrer"
                                title={`Google Agenda: ${g.titulo}`}
                                className={`absolute inset-x-1 z-[4] overflow-hidden rounded-md px-1.5 py-0.5 text-[11px] leading-tight ${ESTILO_EXTERNO}`}
                                style={{ top: Math.max(0, ((ini - HORA_INI * 60) / 60) * PX_HORA), height: Math.max(22, ((fimG - g.inicio) / MIN / 60) * PX_HORA - 2) }}
                              >
                                <b className="tabular-nums">{hhmm(g.inicio)}</b> {g.titulo}
                                <span className="block opacity-70">Google</span>
                              </a>
                            );
                          })}
                        {doDia.map((t) => {
                          const ini = (t.inicio - base) / MIN;
                          const top = Math.max(0, ((ini - HORA_INI * 60) / 60) * PX_HORA);
                          const altura = Math.max(22, (duracao(t) / MIN / 60) * PX_HORA - 2);
                          return (
                            <button
                              type="button"
                              key={t.id}
                              data-tarefa
                              onPointerDown={(e) => pegarTarefa(e, t)}
                              title={`${hhmm(t.inicio)} ${t.titulo}`}
                              className={`absolute inset-x-1 z-[5] overflow-hidden rounded-md border-2 border-contorno px-1.5 py-0.5 text-left text-[11px] leading-tight shadow-[2px_2px_0_var(--sombra)] ${COR[t.tipo]} ${
                                t.concluida ? "line-through opacity-50" : ""
                              } ${arrasto?.id === t.id && arrasto.moveu ? "opacity-40" : ""} ${somenteLeitura ? "" : "cursor-grab active:cursor-grabbing"}`}
                              style={{ top, height: altura }}
                            >
                              <b className="tabular-nums">{hhmm(t.inicio)}</b> {t.empresa ?? t.titulo}
                              {altura > 34 && <span className="block truncate opacity-75">{NOMES_TIPO_TAREFA[t.tipo]}</span>}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="mt-2 text-xs text-tinta-suave">
        {vista === "mes"
          ? "Clique num dia para criar. Arraste um item para outro dia para remarcar (a hora fica a mesma)."
          : "Arraste numa área vazia para criar (no celular, toque no horário). Arraste um bloco para remarcar. Clique no bloco para ver, concluir ou excluir."}
      </p>

      {novo && (
        <JanelaNova
          novo={novo}
          leads={leads}
          fechar={() => setNovo(null)}
          criar={async (d) => {
            const r = await acoes.criar(d);
            setAviso(r);
            if (r?.ok) setNovo(null);
            return r;
          }}
        />
      )}
      {tarefaAberta && <JanelaTarefa t={tarefaAberta} acoes={acoes} somenteLeitura={somenteLeitura} fechar={() => setAberta(null)} remarcar={remarcar} google={google} />}
    </div>
  );
}

/**
 * Link que abre o Google Agenda com o evento já preenchido (título, horário, lead e local).
 * Não precisa da conexão com o Google: a pessoa só confere e clica em Salvar lá.
 */
function linkGoogleAgenda(t: TarefaAgenda) {
  const fmt = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const fim = t.fim ?? t.inicio + 30 * MIN;
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: t.titulo,
    dates: `${fmt(t.inicio)}/${fmt(fim)}`,
    details: [t.empresa ? `Lead: ${t.empresa}` : "", "Criado pela Operação da SYN Central"].filter(Boolean).join("\n"),
    ...(t.localOuLink ? { location: t.localOuLink } : {}),
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

// ── janelas ──
function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [fechar]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onPointerDown={(e) => e.target === e.currentTarget && fechar()}>
      <div role="dialog" aria-modal aria-label={titulo} className="cartao w-full max-w-md select-text space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-titulo text-lg font-extrabold">{titulo}</h2>
          <button type="button" onClick={fechar} aria-label="Fechar" className="rounded-full p-1 hover:bg-superficie-2">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const campo = "w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";
const paraHora = (ms: number) => hhmm(ms);
const juntar = (dia: string, hora: string) => diaParaData(dia)!.getTime() + (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))) * MIN;

function JanelaNova({
  novo,
  leads,
  fechar,
  criar,
}: {
  novo: { inicio: number; fim: number | null };
  leads: { id: string; empresa: string }[];
  fechar: () => void;
  criar: (d: NovaTarefa) => Promise<Resultado>;
}) {
  const [r, setR] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  return (
    <Janela titulo="Nova tarefa" fechar={fechar}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const dia = String(f.get("dia"));
          const ini = juntar(dia, String(f.get("ini")));
          const fimTxt = String(f.get("fim") ?? "");
          const fim = fimTxt ? juntar(dia, fimTxt) : null;
          comecar(async () =>
            setR(
              await criar({
                tipo: String(f.get("tipo")),
                titulo: String(f.get("titulo")),
                inicio: new Date(ini).toISOString(),
                fim: fim ? new Date(fim).toISOString() : null,
                contatoId: String(f.get("lead") || "") || null,
                localOuLink: String(f.get("local") || "") || null,
              }),
            ),
          );
        }}
      >
        <label className="block text-sm font-bold">
          Título
          <input name="titulo" required autoFocus maxLength={200} className={campo} placeholder="Ex.: Ligar para a Dra. Ana" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-bold">
            Tipo
            <select name="tipo" defaultValue="tarefa" className={campo}>
              {(Object.keys(NOMES_TIPO_TAREFA) as TipoTarefa[]).map((t) => (
                <option key={t} value={t}>
                  {NOMES_TIPO_TAREFA[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold">
            Lead (opcional)
            <select name="lead" defaultValue="" className={campo}>
              <option value="">Nenhum</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.empresa}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="block text-sm font-bold">
            Dia
            <input type="date" name="dia" required defaultValue={dataParaDia(new Date(novo.inicio))} className={campo} />
          </label>
          <label className="block text-sm font-bold">
            Início
            <input type="time" name="ini" required step={300} defaultValue={paraHora(novo.inicio)} className={campo} />
          </label>
          <label className="block text-sm font-bold">
            Fim
            <input type="time" name="fim" step={300} defaultValue={novo.fim ? paraHora(novo.fim) : ""} className={campo} />
          </label>
        </div>
        <label className="block text-sm font-bold">
          <span className="flex flex-wrap items-baseline justify-between gap-2">
            Local ou link (opcional)
            <a href="https://meet.google.com/new" target="_blank" rel="noreferrer" className="text-xs font-bold underline">
              Criar sala no Google Meet ↗
            </a>
          </span>
          <input name="local" maxLength={500} className={campo} placeholder="Endereço ou link da reunião (cole aqui o link do Meet)" />
        </label>
        {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={fechar} className="botao botao-secundario">
            Cancelar
          </button>
          <button type="submit" disabled={indo} className="botao botao-primario">
            {indo ? "Criando…" : "Criar"}
          </button>
        </div>
      </form>
    </Janela>
  );
}

function JanelaTarefa({
  t,
  acoes,
  somenteLeitura,
  fechar,
  remarcar,
  google,
}: {
  t: TarefaAgenda;
  acoes: Acoes;
  somenteLeitura: boolean;
  fechar: () => void;
  remarcar: (id: string, inicio: number) => void;
  google: boolean;
}) {
  const [r, setR] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  const [dia, setDia] = useState(dataParaDia(new Date(t.inicio)));
  const [hora, setHora] = useState(hhmm(t.inicio));
  const link = t.localOuLink && /^https?:\/\//.test(t.localOuLink) ? t.localOuLink : null;
  const fazer = (f: () => Promise<Resultado>, fecharDepois = false) =>
    comecar(async () => {
      const x = await f();
      setR(x);
      if (x?.ok && fecharDepois) fechar();
    });
  return (
    <Janela titulo={t.titulo} fechar={fechar}>
      <p className="text-sm">
        <span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-bold ${COR[t.tipo]}`}>{NOMES_TIPO_TAREFA[t.tipo]}</span>
        {new Date(t.inicio).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
        {t.fim ? ` até ${hhmm(t.fim)}` : ""}
        {t.concluida && <b className="ml-2 text-ok">✓ feita</b>}
      </p>
      {t.contatoId && (
        <p className="text-sm">
          Lead:{" "}
          <Link href={`/operacao?lead=${t.contatoId}`} className="font-bold underline">
            {t.empresa}
          </Link>
        </p>
      )}
      <p className="flex flex-wrap gap-2 text-sm">
          {google && (
            <a href={linkGoogleAgenda(t)} target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1 text-xs">
              Adicionar ao Google Agenda ↗
            </a>
          )}
          {link && /meet\.google\.com/.test(link) && (
            <a href={link} target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1 text-xs">
              Entrar no Meet ↗
            </a>
          )}
      </p>
      {t.localOuLink && (
        <p className="text-sm break-all">
          Local:{" "}
          {link ? (
            <a href={link} target="_blank" rel="noreferrer" className="font-bold underline">
              {link}
            </a>
          ) : (
            t.localOuLink
          )}
        </p>
      )}
      {!somenteLeitura && (
        <>
          <div className="flex flex-wrap items-end gap-2 border-t-2 border-dashed border-linha pt-3">
            <label className="text-sm font-bold">
              Remarcar para
              <input type="date" value={dia} onChange={(e) => setDia(e.target.value)} className={campo} />
            </label>
            <input type="time" aria-label="Hora" value={hora} step={300} onChange={(e) => setHora(e.target.value)} className={`${campo} w-auto`} />
            <button
              type="button"
              className="botao botao-secundario"
              disabled={!dia || !hora}
              onClick={() => {
                remarcar(t.id, juntar(dia, hora));
                fechar();
              }}
            >
              Remarcar
            </button>
          </div>
          {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
          <div className="flex flex-wrap justify-between gap-2">
            <button
              type="button"
              disabled={indo}
              className="botao botao-perigo"
              onClick={() => confirm(`Excluir a tarefa "${t.titulo}"?`) && fazer(() => acoes.excluir(t.id), true)}
            >
              Excluir
            </button>
            {!t.concluida && (
              <button type="button" disabled={indo} className="botao botao-primario" onClick={() => fazer(() => acoes.concluir(t.id), true)}>
                ✓ Feito
              </button>
            )}
          </div>
        </>
      )}
    </Janela>
  );
}
