import Link from "next/link";
import { asc, inArray } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { crmContatos } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { ETAPAS_ATIVAS } from "@/lib/crm";
import { dataParaDia, diaParaData, FUSO_MS, lerModoAgenda, periodoDaVista, somarDias, tarefasDoPeriodo, type Vista } from "@/lib/crm-agenda";
import { Formulario } from "@/components/formulario";
import { acaoModoAgenda } from "./acoes";
import { AbasOperacao } from "../abas";
import { acaoConcluir, acaoCriarTarefa, acaoExcluirTarefa, acaoMoverTarefa } from "../acoes";
import { GradeAgenda } from "./grade";

const VISTAS: [Vista, string][] = [
  ["dia", "Dia"],
  ["semana", "Semana"],
  ["mes", "Mês"],
];
const fmt = (dia: string, o: Intl.DateTimeFormatOptions) => new Date(diaParaData(dia)!.getTime() - FUSO_MS + 12 * 3600_000).toLocaleDateString("pt-BR", { timeZone: "UTC", ...o });

/** Operação → Agenda (etapa 5): tarefas em dia, semana ou mês. Criar e remarcar arrastando. */
export default async function Agenda({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirAdmin();
  const sp = await searchParams;
  const vista: Vista = sp.ver === "dia" || sp.ver === "mes" ? sp.ver : "semana";
  const hoje = dataParaDia(new Date());
  const p = periodoDaVista(vista, typeof sp.data === "string" ? sp.data : hoje);
  const banco = await db();
  const [tarefas, leads, modo] = await Promise.all([
    tarefasDoPeriodo(banco, p.inicio, p.fim),
    banco.select({ id: crmContatos.id, empresa: crmContatos.empresa }).from(crmContatos).where(inArray(crmContatos.etapa, ETAPAS_ATIVAS)).orderBy(asc(crmContatos.empresa)),
    lerModoAgenda(banco),
  ]);
  const google = modo === "google";
  // eventos criados direto no Google Agenda da SYN (agenda integrada e Google conectado)
  const externos = google
    ? await (async () => {
        const { contaGoogle, eventosDoGoogleSyn } = await import("@/lib/integracoes/google");
        if (!(await contaGoogle(banco, "syn"))) return [];
        return eventosDoGoogleSyn(banco, p.inicio, p.fim).catch(() => []);
      })()
    : [];

  const passo = (n: number) => {
    if (vista === "dia") return somarDias(p.referencia, n);
    if (vista === "semana") return somarDias(p.referencia, 7 * n);
    const [a, m] = p.referencia.split("-").map(Number);
    const d = new Date(Date.UTC(a, m - 1 + n, 1));
    return d.toISOString().slice(0, 10);
  };
  const url = (data: string, v: Vista = vista) => `/operacao/agenda?ver=${v}&data=${data}`;
  const titulo =
    vista === "dia"
      ? fmt(p.referencia, { weekday: "long", day: "numeric", month: "long" })
      : vista === "semana"
        ? `${fmt(p.dias[0], { day: "numeric", month: "short" })} – ${fmt(p.dias[6], { day: "numeric", month: "short", year: "numeric" })}`
        : fmt(p.referencia, { month: "long", year: "numeric" });

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Agenda: follow-ups, ligações, reuniões e tarefas. Arraste para criar ou remarcar." />
      <AbasOperacao atual="/operacao/agenda" />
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
          {google && (
            <a href="https://calendar.google.com" target="_blank" rel="noreferrer" className="pilula text-sm">
              Google Agenda ↗
            </a>
          )}
          <a href="https://meet.google.com/new" target="_blank" rel="noreferrer" className="pilula text-sm">
            Google Meet ↗
          </a>
          {VISTAS.map(([v, nome]) => (
            <Link key={v} href={url(p.referencia, v)} aria-current={v === vista ? "page" : undefined} className="pilula text-sm">
              {nome}
            </Link>
          ))}
        </div>
      </div>
      <GradeAgenda
        key={`${vista}-${p.dias[0]}`}
        vista={vista}
        dias={p.dias}
        mesRef={p.referencia}
        hoje={hoje}
        agora={new Date().getTime()}
        google={google}
        externos={externos.map((g) => ({ ...g, inicio: g.inicio.getTime(), fim: g.fim?.getTime() ?? null }))}
        leads={leads}
        tarefas={tarefas.map((t) => ({ ...t, inicio: t.inicio.getTime(), fim: t.fim?.getTime() ?? null }))}
        acoes={{ criar: acaoCriarTarefa, mover: acaoMoverTarefa, excluir: acaoExcluirTarefa, concluir: acaoConcluir }}
      />
      <details className="mt-4 rounded-xl border-2 border-linha p-3" open={false}>
        <summary className="cursor-pointer text-sm font-bold">
          Como a agenda funciona: {google ? "integrada ao Google Agenda" : "só do painel"} (trocar)
        </summary>
        <Formulario key={modo} acao={acaoModoAgenda} textoBotao="Salvar" variante="secundario" className="mt-3 space-y-3">
          <label className="flex cursor-pointer gap-2.5 rounded-xl border-2 border-linha p-2.5 text-sm has-[:checked]:border-contorno has-[:checked]:bg-acao/10">
            <input type="radio" name="modo" value="painel" defaultChecked={!google} className="mt-0.5 size-4 accent-[var(--acao)]" />
            <span>
              <b>Só do painel</b>: a agenda é só da SYN, aqui dentro. Nada vai para o Google.
            </span>
          </label>
          <label className="flex cursor-pointer gap-2.5 rounded-xl border-2 border-linha p-2.5 text-sm has-[:checked]:border-contorno has-[:checked]:bg-acao/10">
            <input type="radio" name="modo" value="google" defaultChecked={google} className="mt-0.5 size-4 accent-[var(--acao)]" />
            <span>
              <b>Integrada ao Google Agenda</b>: as tarefas e reuniões também ficam no Google Agenda. Enquanto o Google não estiver conectado (Configurações → APIs, credencial do Google), cada tarefa mostra o botão “Adicionar ao Google Agenda”, que já abre o evento preenchido. Depois de conectar, vai e volta sozinho.
            </span>
          </label>
        </Formulario>
      </details>
    </>
  );
}
