"use client";

import { useContext, useEffect, useRef, useState, useTransition } from "react";
import { Bot, X } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";
import { dataParaDia, diaParaData, FUSO_MS, type Vista } from "@/lib/agenda-datas";

/**
 * CALENDÁRIO DO GOOGLE AGENDA DO CLIENTE (03/12/2026, pedido do Matheus: "igual à agenda da
 * Operação"). Usado no admin (aba Agenda do cliente) e no painel do cliente (menu Agenda).
 * Dia/semana: arraste numa área vazia para criar; arraste um evento para mudar o horário (também
 * para outro dia); clique para ver, editar ou apagar. Mês: clique no dia para criar; arraste o
 * evento para outro dia. Tudo grava direto no Google do cliente. Os horários marcados pela IA têm
 * cor própria e o nome do contato.
 */
export type EventoTela = {
  id: string;
  titulo: string;
  descricao: string;
  inicio: number;
  fim: number;
  diaInteiro: boolean;
  link: string | null;
  ia: { contato: string; servico: string } | null;
};
export type DadosEvento = { titulo?: string; descricao?: string; inicio: string; fim: string };
export type AcoesCalendario = {
  criar: (d: DadosEvento & { titulo: string; descricao: string }) => Promise<Resultado>;
  mudar: (id: string, d: DadosEvento) => Promise<Resultado>;
  apagar: (id: string) => Promise<Resultado>;
};

const HORA_INI = 0;
const HORA_FIM = 24;
const PX_HORA = 48;
const SLOT_MIN = 30;
const MIN = 60_000;
const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const COR_IA = "bg-[#c4b5fd] text-[#211d3a]";
const COR_OUTRO = "bg-[#bae6fd] text-[#211d3a]";
const hhmm = (ms: number) => new Date(ms - FUSO_MS).toISOString().slice(11, 16);
const diaNum = (dia: string) => Number(dia.slice(8));
const iso = (ms: number) => new Date(ms).toISOString();
const nomeNaGrade = (e: EventoTela) => (e.ia ? `${e.ia.servico || "Atendimento"} — ${e.ia.contato}` : e.titulo);

type Selecao = { dia: string; a: number; b: number };
type Arrasto = { id: string; x0: number; y0: number; dyTopo: number; moveu: boolean; dia?: string; min?: number };

export function CalendarioGoogle({
  vista,
  dias,
  mesRef,
  hoje,
  agora: agoraInicial,
  eventos: iniciais,
  acoes,
}: {
  vista: Vista;
  dias: string[];
  mesRef: string;
  hoje: string;
  agora: number;
  eventos: EventoTela[];
  acoes: AcoesCalendario;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [eventos, setEventos] = useState(iniciais);
  const [anteriores, setAnteriores] = useState(iniciais);
  if (anteriores !== iniciais) {
    setAnteriores(iniciais);
    setEventos(iniciais);
  }
  const [agora, setAgora] = useState(agoraInicial);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const [sel, setSel] = useState<Selecao | null>(null);
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const [novo, setNovo] = useState<{ inicio: number; fim: number } | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Resultado>(null);
  const [, comecar] = useTransition();
  const corpo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (corpo.current) corpo.current.scrollTop = (8 - HORA_INI) * PX_HORA - 8;
  }, [vista]);

  const comHora = eventos.filter((e) => !e.diaInteiro);
  const doDia = (lista: EventoTela[], dia: string) => lista.filter((e) => dataParaDia(new Date(e.inicio)) === dia);

  const mudarHorario = (id: string, inicio: number) => {
    const e = eventos.find((x) => x.id === id);
    if (!e || inicio === e.inicio) return;
    const fim = inicio + (e.fim - e.inicio);
    setEventos((es) => es.map((x) => (x.id === id ? { ...x, inicio, fim } : x)));
    comecar(async () => {
      const r = await acoes.mudar(id, { inicio: iso(inicio), fim: iso(fim) });
      setAviso(r);
      if (r?.erro) setEventos(iniciais);
    });
  };

  const pontoNaGrade = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-coluna]");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const min = HORA_INI * 60 + Math.floor((((y - r.top) / PX_HORA) * 60) / SLOT_MIN) * SLOT_MIN;
    return { dia: el.dataset.coluna!, min: Math.max(HORA_INI * 60, Math.min(HORA_FIM * 60 - SLOT_MIN, min)) };
  };

  const comecarSelecao = (e: React.PointerEvent, dia: string) => {
    if (somenteLeitura || e.button !== 0 || (e.target as HTMLElement).closest("[data-evento]")) return;
    const p = pontoNaGrade(e.clientX, e.clientY);
    if (!p) return;
    if (e.pointerType === "touch") {
      const ini = diaParaData(dia)!.getTime() + p.min * MIN;
      setNovo({ inicio: ini, fim: ini + 60 * MIN });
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
        const ev = eventos.find((x) => x.id === arrasto.id)!;
        const offset = Math.round(((ev.inicio - diaParaData(dataParaDia(new Date(ev.inicio)))!.getTime()) / MIN) % SLOT_MIN);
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
      const ev = eventos.find((x) => x.id === arrasto.id);
      if (ev && !arrasto.moveu) setAberto(ev.id);
      else if (ev && arrasto.dia) {
        if (vista === "mes") {
          const minDoDia = (ev.inicio - diaParaData(dataParaDia(new Date(ev.inicio)))!.getTime()) / MIN;
          mudarHorario(ev.id, diaParaData(arrasto.dia)!.getTime() + minDoDia * MIN);
        } else if (arrasto.min !== undefined) {
          mudarHorario(ev.id, diaParaData(arrasto.dia)!.getTime() + arrasto.min * MIN);
        }
      }
      setArrasto(null);
    }
  };

  const pegar = (e: React.PointerEvent, ev: EventoTela) => {
    e.stopPropagation();
    if (somenteLeitura || ev.diaInteiro || e.pointerType === "touch" || e.button !== 0) {
      setAberto(ev.id);
      return;
    }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setArrasto({ id: ev.id, x0: e.clientX, y0: e.clientY, dyTopo: e.clientY - r.top, moveu: false });
  };

  const eventoAberto = eventos.find((e) => e.id === aberto) ?? null;
  const chip = (ev: EventoTela) =>
    `block w-full truncate rounded px-1 text-left text-[11px] font-bold ${ev.ia ? COR_IA : COR_OUTRO} ${arrasto?.id === ev.id && arrasto.moveu ? "opacity-40" : ""}`;

  return (
    <div onPointerMove={moverPonteiro} onPointerUp={soltar} onPointerCancel={() => (setSel(null), setArrasto(null))} className="select-none">
      {aviso?.erro && <Aviso tipo="erro">{aviso.erro}</Aviso>}

      {vista === "mes" ? (
        <div className="overflow-hidden rounded-xl border-2 border-contorno bg-superficie">
          <div className="grid grid-cols-7 border-b-2 border-contorno bg-superficie-2 text-center text-xs font-bold uppercase">
            {SEMANA.map((s) => (
              <div key={s} className="py-1.5">
                {s}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {dias.map((dia) => {
              const lista = doDia(eventos, dia);
              return (
                <div
                  key={dia}
                  data-dia-mes={dia}
                  onClick={(e) => {
                    if (somenteLeitura || (e.target as HTMLElement).closest("[data-evento]")) return;
                    const ini = diaParaData(dia)!.getTime() + 9 * 60 * MIN;
                    setNovo({ inicio: ini, fim: ini + 60 * MIN });
                  }}
                  className={`min-h-24 cursor-pointer border-r-2 border-b-2 border-dashed border-linha p-1 text-left align-top transition-colors hover:bg-superficie-2 ${dia.slice(0, 7) !== mesRef.slice(0, 7) ? "opacity-45" : ""} ${arrasto?.moveu && arrasto.dia === dia ? "bg-acao/15" : ""}`}
                >
                  <span className={`mb-1 inline-grid size-6 place-items-center rounded-full text-xs font-bold ${dia === hoje ? "bg-acao text-white" : ""}`}>{diaNum(dia)}</span>
                  <div className="space-y-0.5">
                    {lista.slice(0, 3).map((ev) => (
                      <button type="button" key={ev.id} data-evento onPointerDown={(e) => pegar(e, ev)} className={chip(ev)}>
                        {ev.diaInteiro ? "" : `${hhmm(ev.inicio)} `}
                        {nomeNaGrade(ev)}
                      </button>
                    ))}
                    {lista.length > 3 && <p className="px-1 text-[11px] text-tinta-suave">+{lista.length - 3}</p>}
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
                  <div key={dia} className="px-1 py-1.5 text-center text-xs font-bold uppercase">
                    {SEMANA[vista === "dia" ? (new Date(diaParaData(dia)!.getTime() - FUSO_MS).getUTCDay() + 6) % 7 : i]}{" "}
                    <span className={`ml-0.5 inline-grid size-6 place-items-center rounded-full text-sm ${dia === hoje ? "bg-acao text-white" : ""}`}>{diaNum(dia)}</span>
                    {/* dia inteiro: fica em cima, fora das horas */}
                    {doDia(
                      eventos.filter((e) => e.diaInteiro),
                      dia,
                    ).map((ev) => (
                      <button type="button" key={ev.id} data-evento onPointerDown={(e) => pegar(e, ev)} className={`mt-1 normal-case ${chip(ev)}`}>
                        {nomeNaGrade(ev)}
                      </button>
                    ))}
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
                    const agoraMin = dia === hoje ? (agora - base) / MIN : null;
                    return (
                      <div
                        key={dia}
                        data-coluna={dia}
                        onPointerDown={(e) => comecarSelecao(e, dia)}
                        className={`relative border-l-2 border-dashed border-linha ${somenteLeitura ? "" : "cursor-cell"} ${dia === hoje ? "bg-acao/5" : ""}`}
                        style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${PX_HORA - 1}px, var(--linha) ${PX_HORA - 1}px, var(--linha) ${PX_HORA}px)` }}
                      >
                        {agoraMin !== null && agoraMin > 0 && agoraMin < HORA_FIM * 60 && (
                          <span aria-hidden className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-falha" style={{ top: (agoraMin / 60) * PX_HORA }} />
                        )}
                        {sel?.dia === dia && (
                          <div
                            className="pointer-events-none absolute inset-x-1 z-10 rounded-md border-2 border-acao bg-acao/20 px-1 text-[11px] font-bold"
                            style={{ top: (Math.min(sel.a, sel.b) / 60) * PX_HORA, height: ((Math.abs(sel.b - sel.a) + SLOT_MIN) / 60) * PX_HORA }}
                          >
                            {hhmm(base + Math.min(sel.a, sel.b) * MIN)}–{hhmm(base + (Math.max(sel.a, sel.b) + SLOT_MIN) * MIN)}
                          </div>
                        )}
                        {arrasto?.moveu && arrasto.dia === dia && arrasto.min !== undefined && (
                          <div
                            className="pointer-events-none absolute inset-x-1 z-10 rounded-md border-2 border-dashed border-contorno bg-superficie-2/80"
                            style={{
                              top: (arrasto.min / 60) * PX_HORA,
                              height: Math.max(20, (((eventos.find((e) => e.id === arrasto.id)?.fim ?? 0) - (eventos.find((e) => e.id === arrasto.id)?.inicio ?? 0)) / MIN / 60) * PX_HORA),
                            }}
                          />
                        )}
                        {doDia(comHora, dia).map((ev) => {
                          const top = Math.max(0, ((ev.inicio - base) / MIN / 60) * PX_HORA);
                          const altura = Math.max(22, ((ev.fim - ev.inicio) / MIN / 60) * PX_HORA - 2);
                          return (
                            <button
                              type="button"
                              key={ev.id}
                              data-evento
                              onPointerDown={(e) => pegar(e, ev)}
                              title={`${hhmm(ev.inicio)}–${hhmm(ev.fim)} ${nomeNaGrade(ev)}`}
                              className={`absolute inset-x-1 z-[5] overflow-hidden rounded-md border-2 border-contorno px-1.5 py-0.5 text-left text-[11px] leading-tight shadow-[2px_2px_0_var(--sombra)] ${ev.ia ? COR_IA : COR_OUTRO} ${arrasto?.id === ev.id && arrasto.moveu ? "opacity-40" : ""} ${somenteLeitura ? "" : "cursor-grab active:cursor-grabbing"}`}
                              style={{ top, height: altura }}
                            >
                              <b className="tabular-nums">{hhmm(ev.inicio)}</b> {nomeNaGrade(ev)}
                              {altura > 34 && ev.ia && (
                                <span className="flex items-center gap-1 opacity-75">
                                  <Bot aria-hidden className="size-3" /> marcado pela IA
                                </span>
                              )}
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

      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tinta-suave">
        <span>
          {vista === "mes"
            ? "Clique num dia para criar. Arraste um horário para outro dia (a hora fica a mesma)."
            : "Arraste numa área vazia para criar (no celular, toque no horário). Arraste um horário para mudar. Clique para ver, editar ou apagar."}
        </span>
        <span className="flex items-center gap-1.5">
          <i className={`inline-block size-3 rounded ${COR_IA}`} /> marcado pela IA
        </span>
        <span className="flex items-center gap-1.5">
          <i className={`inline-block size-3 rounded ${COR_OUTRO}`} /> outros
        </span>
      </p>

      {novo && (
        <JanelaEvento
          titulo="Novo horário"
          inicial={{ titulo: "", descricao: "", inicio: novo.inicio, fim: novo.fim }}
          fechar={() => setNovo(null)}
          salvar={async (d) => {
            const r = await acoes.criar({ ...d, titulo: d.titulo ?? "", descricao: d.descricao ?? "" });
            setAviso(r);
            if (r?.ok) setNovo(null);
            return r;
          }}
        />
      )}
      {eventoAberto && (
        <JanelaEvento
          key={eventoAberto.id}
          titulo={eventoAberto.diaInteiro ? "Evento de dia inteiro" : "Horário"}
          inicial={eventoAberto}
          ia={eventoAberto.ia}
          link={eventoAberto.link}
          soVer={somenteLeitura || eventoAberto.diaInteiro}
          fechar={() => setAberto(null)}
          salvar={async (d) => {
            const r = await acoes.mudar(eventoAberto.id, d);
            setAviso(r);
            if (r?.ok) setAberto(null);
            return r;
          }}
          apagar={async () => {
            const r = await acoes.apagar(eventoAberto.id);
            setAviso(r);
            if (r?.ok) setAberto(null);
            return r;
          }}
        />
      )}
    </div>
  );
}

const campo = "w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";
const juntar = (dia: string, hora: string) => diaParaData(dia)!.getTime() + (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))) * MIN;

function JanelaEvento({
  titulo,
  inicial,
  ia,
  link,
  soVer = false,
  fechar,
  salvar,
  apagar,
}: {
  titulo: string;
  inicial: { titulo: string; descricao: string; inicio: number; fim: number };
  ia?: EventoTela["ia"];
  link?: string | null;
  soVer?: boolean;
  fechar: () => void;
  salvar: (d: DadosEvento) => Promise<Resultado>;
  apagar?: () => Promise<Resultado>;
}) {
  const [r, setR] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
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
        {ia && (
          <p className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-bold ${COR_IA}`}>
            <Bot aria-hidden className="size-4" /> Marcado pela IA com {ia.contato}
            {ia.servico ? ` · ${ia.servico}` : ""}
          </p>
        )}
        {ia && !soVer && <p className="text-xs text-tinta-suave">Se mudar ou apagar aqui, o lembrete do WhatsApp acompanha. Avise o contato.</p>}
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const dia = String(f.get("dia"));
            const ini = juntar(dia, String(f.get("ini")));
            const fim = juntar(dia, String(f.get("fim")));
            comecar(async () => setR(await salvar({ titulo: String(f.get("titulo") ?? ""), descricao: String(f.get("descricao") ?? ""), inicio: iso(ini), fim: iso(fim) })));
          }}
        >
          <label className="block text-sm font-bold">
            Título
            <input name="titulo" required autoFocus={!inicial.titulo} maxLength={200} defaultValue={inicial.titulo} disabled={soVer} className={campo} placeholder="Ex.: Corte — João" />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-sm font-bold">
              Dia
              <input type="date" name="dia" required defaultValue={dataParaDia(new Date(inicial.inicio))} disabled={soVer} className={campo} />
            </label>
            <label className="block text-sm font-bold">
              Início
              <input type="time" name="ini" required step={300} defaultValue={hhmm(inicial.inicio)} disabled={soVer} className={campo} />
            </label>
            <label className="block text-sm font-bold">
              Fim
              <input type="time" name="fim" required step={300} defaultValue={hhmm(inicial.fim)} disabled={soVer} className={campo} />
            </label>
          </div>
          <label className="block text-sm font-bold">
            Descrição (opcional)
            <textarea name="descricao" rows={3} maxLength={2000} defaultValue={inicial.descricao} disabled={soVer} className={campo} />
          </label>
          {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {apagar && !soVer && (
                <button
                  type="button"
                  disabled={indo}
                  className="botao botao-perigo"
                  onClick={() => confirm(`Apagar "${inicial.titulo}" da agenda?`) && comecar(async () => setR(await apagar()))}
                >
                  Apagar
                </button>
              )}
              {link && (
                <a href={link} target="_blank" rel="noreferrer" className="botao botao-secundario">
                  Abrir no Google ↗
                </a>
              )}
            </div>
            {!soVer && (
              <button type="submit" disabled={indo} className="botao botao-primario">
                {indo ? "Salvando…" : "Salvar"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
