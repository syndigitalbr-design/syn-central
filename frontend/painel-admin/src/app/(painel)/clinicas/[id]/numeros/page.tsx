import Link from "next/link";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { QuadroGastoIa } from "@/components/gasto-ia";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { reais } from "@/lib/formato";
import { brl, cortes, resumoGastoIa } from "@/lib/gasto-ia";
import { metricasClinica } from "@/lib/metricas";

const PERIODOS = [
  ["hoje", "Hoje"],
  ["7", "Últimos 7 dias"],
  ["30", "Últimos 30 dias"],
  ["mes", "Este mês"],
] as const;

/** Início e fim do período (dia e mês no horário de Brasília). */
function intervalo(p: string, agora: Date): [Date, Date] {
  const c = cortes(agora);
  if (p === "hoje") return [c.hoje, agora];
  if (p === "mes") return [c.mes, agora];
  const dias = p === "30" ? 30 : 7;
  return [new Date(agora.getTime() - dias * 86_400_000), agora];
}

/**
 * Números do cliente (revisado em 24/11/2026): contados direto das conversas do painel (antes
 * vinham do n8n e pararam de mudar), atualizando sozinhos, com "Hoje" e o gasto da IA em detalhe.
 */
export default async function AbaNumeros({ params, searchParams }: PageProps<"/clinicas/[id]/numeros">) {
  const { id } = await params;
  const { periodo } = await searchParams;
  const c = await clinicaDaRota(id);
  const p = PERIODOS.some(([v]) => v === periodo) ? String(periodo) : "hoje";
  const agora = new Date();
  const [de, ate] = intervalo(p, agora);
  const banco = await db();
  const [m, gasto] = await Promise.all([
    metricasClinica(banco, id, de, new Date(ate.getTime() + 1)),
    resumoGastoIa(banco, { clinicaId: id, agora }),
  ]);
  const taxa = m.recebidas ? Math.round((m.respondidas / m.recebidas) * 100) : null;
  const iaReais = Math.round((gasto.mesMicro / 1_000_000) * gasto.cotacao * 100);
  const sobra = c.mensalidadeCentavos - iaReais;

  const linhas: [string, number | string, string][] = [
    ["Mensagens recebidas", m.recebidas, "Tudo o que os contatos mandaram."],
    ["Respondidas pela IA", m.respondidas, taxa === null ? "" : `${taxa}% das recebidas.`],
    ["Contatos novos", m.leads, "Gente que mandou mensagem pela primeira vez."],
    ["Humano assumiu", m.transferencias, "Conversas em que alguém da empresa respondeu pelo celular."],
    ["Agendamentos", m.agendamentos, "Entra quando a IA estiver ligada à agenda."],
  ];

  const dinheiro: { rotulo: string; valor: string; cor: string; nota?: string; tom?: string }[] = [
    { rotulo: "Mensalidade", valor: reais(c.mensalidadeCentavos), cor: "border-t-secundaria" },
    { rotulo: "IA no mês", valor: brl(gasto.mesMicro, gasto.cotacao), cor: "border-t-acao", nota: "pela cotação de Configurações" },
    {
      rotulo: "Sobra no mês",
      valor: reais(sobra),
      cor: sobra >= 0 ? "border-t-ok" : "border-t-falha",
      nota: sobra >= 0 ? "lucro" : "prejuízo",
      tom: sobra >= 0 ? "text-ok" : "text-falha",
    },
    { rotulo: "IA prevista no mês", valor: brl(gasto.previsaoMicro, gasto.cotacao), cor: "border-t-[#9d8cf0]", nota: "no ritmo atual" },
  ];

  return (
    <div className="space-y-3">
      <AtualizarSozinho segundos={15} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dinheiro.map((d) => (
          <div key={d.rotulo} className={`cartao border-t-[6px] p-3 ${d.cor}`}>
            <p className="text-xs font-bold text-tinta-suave">{d.rotulo}</p>
            <p className={`font-titulo text-lg font-extrabold tabular-nums sm:text-xl ${d.tom ?? ""}`}>{d.valor}</p>
            {d.nota && <p className="text-xs text-tinta-suave">{d.nota}</p>}
          </div>
        ))}
      </div>
      <nav aria-label="Período" className="flex flex-wrap gap-2">
        {PERIODOS.map(([v, texto]) => (
          <Link key={v} href={`?periodo=${v}`} scroll={false} aria-current={v === p ? "true" : undefined} className="pilula">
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
      <Painel titulo="IA neste mês" descricao="Tokens gastos, quanto falta para o limite e quando ele acaba no ritmo atual.">
        <QuadroGastoIa g={gasto} />
      </Painel>
      <p className="text-sm text-tinta-suave">Atualiza sozinho. Contado direto das conversas do painel.</p>
    </div>
  );
}
