import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db } from "@/db";
import { eventosDoCliente } from "@/lib/agenda-cliente";
import { dataParaDia, diaParaData, FUSO_MS, periodoDaVista, somarDias, type Vista } from "@/lib/agenda-datas";
import { CalendarioGoogle, type AcoesCalendario } from "./calendario-google";

/**
 * A agenda do Google do cliente, com a barra (anterior · hoje · próximo · dia/semana/mês) e o
 * calendário. A mesma peça no admin (aba Agenda do cliente) e no painel do cliente (Agenda).
 * `endereco` = a página onde ela está (ex.: /clinicas/123/agenda); a vista e a data vão na URL.
 */
const VISTAS: [Vista, string][] = [
  ["dia", "Dia"],
  ["semana", "Semana"],
  ["mes", "Mês"],
];
const fmt = (dia: string, o: Intl.DateTimeFormatOptions) => new Date(diaParaData(dia)!.getTime() - FUSO_MS + 12 * 3600_000).toLocaleDateString("pt-BR", { timeZone: "UTC", ...o });

export async function AgendaDoCliente({
  clinicaId,
  endereco,
  busca,
  acoes,
  linkGoogle,
}: {
  clinicaId: string;
  endereco: string;
  busca: Record<string, string | string[] | undefined>;
  acoes: AcoesCalendario;
  /** Mostrar o atalho "Abrir no Google Agenda" (só faz sentido para o dono da conta). */
  linkGoogle?: boolean;
}) {
  const vista: Vista = busca.ver === "dia" || busca.ver === "mes" ? busca.ver : "semana";
  const hoje = dataParaDia(new Date());
  const p = periodoDaVista(vista, typeof busca.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(busca.data) ? busca.data : hoje);
  const lido = await eventosDoCliente(await db(), clinicaId, p.inicio, p.fim).then(
    (r) => ({ ok: true as const, ...r }),
    (e: unknown) => ({ ok: false as const, erro: e instanceof Error ? e.message : "Não deu para ler a agenda agora." }),
  );
  const passo = (n: number) => {
    if (vista === "dia") return somarDias(p.referencia, n);
    if (vista === "semana") return somarDias(p.referencia, 7 * n);
    const [a, m] = p.referencia.split("-").map(Number);
    return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10);
  };
  const sep = endereco.includes("?") ? "&" : "?";
  const url = (data: string, v: Vista = vista) => `${endereco}${sep}ver=${v}&data=${data}#calendario`;
  const titulo =
    vista === "dia"
      ? fmt(p.referencia, { weekday: "long", day: "numeric", month: "long" })
      : vista === "semana"
        ? `${fmt(p.dias[0], { day: "numeric", month: "short" })} – ${fmt(p.dias[6], { day: "numeric", month: "short", year: "numeric" })}`
        : fmt(p.referencia, { month: "long", year: "numeric" });

  return (
    <div id="calendario" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Link href={url(passo(-1))} aria-label="Anterior" className="botao botao-secundario px-2 py-1.5">
            <ChevronLeft className="size-4" />
          </Link>
          <Link href={url(hoje)} className="botao botao-secundario px-3 py-1.5 text-sm">
            Hoje
          </Link>
          <Link href={url(passo(1))} aria-label="Próximo" className="botao botao-secundario px-2 py-1.5">
            <ChevronRight className="size-4" />
          </Link>
        </div>
        <h2 className="font-titulo text-lg font-extrabold first-letter:uppercase">{titulo}</h2>
        <div className="ml-auto flex flex-wrap gap-1">
          {linkGoogle && (
            <a href="https://calendar.google.com" target="_blank" rel="noreferrer" className="pilula text-sm">
              Google Agenda ↗
            </a>
          )}
          {VISTAS.map(([v, nome]) => (
            <Link key={v} href={url(p.referencia, v)} aria-current={v === vista ? "page" : undefined} className="pilula text-sm">
              {nome}
            </Link>
          ))}
        </div>
      </div>
      {!lido.ok ? (
        <p className="rounded-xl border-2 border-falha/40 bg-falha/10 p-3 text-sm font-bold">{lido.erro}</p>
      ) : (
        <CalendarioGoogle
          key={`${vista}-${p.dias[0]}`}
          vista={vista}
          dias={p.dias}
          mesRef={p.referencia}
          hoje={hoje}
          agora={new Date().getTime()}
          eventos={lido.eventos.map((e) => ({ ...e, inicio: e.inicio.getTime(), fim: e.fim.getTime() }))}
          acoes={acoes}
        />
      )}
    </div>
  );
}
