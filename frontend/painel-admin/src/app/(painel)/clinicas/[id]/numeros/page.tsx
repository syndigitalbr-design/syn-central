import { dolares } from "@/lib/ia-modelos";
import Link from "next/link";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { metricasClinica } from "@/lib/metricas";
import { reais } from "@/lib/formato";

const PERIODOS = [
  ["7", "Últimos 7 dias"],
  ["30", "Últimos 30 dias"],
  ["mes", "Este mês"],
] as const;

function intervalo(p: string): [Date, Date] {
  const agora = new Date();
  if (p === "mes") return [new Date(agora.getFullYear(), agora.getMonth(), 1), agora];
  const dias = p === "30" ? 30 : 7;
  return [new Date(agora.getTime() - dias * 86_400_000), agora];
}

export default async function AbaNumeros({ params, searchParams }: PageProps<"/clinicas/[id]/numeros">) {
  const { id } = await params;
  const { periodo } = await searchParams;
  const c = await clinicaDaRota(id);
  const p = PERIODOS.some(([v]) => v === periodo) ? String(periodo) : "7";
  const [de, ate] = intervalo(p);
  const m = await metricasClinica(await db(), id, de, ate);
  const taxa = m.recebidas ? Math.round((m.respondidas / m.recebidas) * 100) : null;

  const linhas: [string, number | string, string][] = [
    ["Mensagens recebidas", m.recebidas, "Tudo o que os pacientes mandaram."],
    ["Respondidas pela IA", m.respondidas, taxa === null ? "" : `${taxa}% das recebidas.`],
    ["Novos interessados", m.leads, "Pacientes que pediram preço, horário ou agendamento."],
    ["Agendamentos", m.agendamentos, "Consultas marcadas pela IA."],
    ["Passaram para humano", m.transferencias, "Conversas que a IA entregou para a equipe."],
  ];

  const dinheiro: [string, string, string][] = [
    ["Mensalidade", reais(c.mensalidadeCentavos), "border-t-secundaria"],
    ["Gasto com IA no mês", reais(c.ia.gastoMesCentavos), "border-t-acao"],
    ["Limite de IA no mês", c.ia.limiteMensalCentavos ? dolares(c.ia.limiteMensalCentavos) : "Sem limite", "border-t-[#9d8cf0]"],
    ["Sobra no mês", reais(c.mensalidadeCentavos - c.ia.gastoMesCentavos), "border-t-secundaria"],
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dinheiro.map(([rotulo, valor, cor]) => (
          <div key={rotulo} className={`cartao border-t-[6px] p-3 ${cor}`}>
            <p className="text-xs font-bold text-tinta-suave">{rotulo}</p>
            <p className="font-titulo text-lg font-extrabold tabular-nums sm:text-xl">{valor}</p>
          </div>
        ))}
      </div>
      <nav aria-label="Período" className="flex flex-wrap gap-2">
        {PERIODOS.map(([v, texto]) => (
          <Link
            key={v}
            href={`?periodo=${v}`}
            scroll={false}
            aria-current={v === p ? "true" : undefined}
            className="pilula"
          >
            {texto}
          </Link>
        ))}
      </nav>
      <Painel faixa="verde">
        <dl className="divide-y-2 divide-dashed divide-linha">
          {linhas.map(([rotulo, valor, nota]) => (
            <div key={rotulo} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-2">
              <dt>
                <span className="font-medium">{rotulo}</span>
                {nota && <span className="block text-sm text-tinta-suave">{nota}</span>}
              </dt>
              <dd className="font-titulo text-3xl font-extrabold tabular-nums">{valor}</dd>
            </div>
          ))}
        </dl>
      </Painel>
      <p className="text-sm text-tinta-suave">
        Os números vêm dos eventos que o n8n grava a cada atendimento.
      </p>
    </div>
  );
}
