import Link from "next/link";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { nomeStatus } from "@/lib/rotulos";
import { resultadosDosClientes } from "@/lib/resultados-clientes";

const FUSO_MS = 3 * 3600_000;
const nomeMes = (m: string) => {
  const t = new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const usd = (micro: number) => `US$ ${(micro / 1_000_000).toFixed(2).replace(".", ",")}`;
const n = (v: number) => v.toLocaleString("pt-BR");

/**
 * Dashboard → Resultados (02/12/2026): o atendimento de cada cliente no mês, para os sócios terem
 * visão de tudo: o que chegou, o que a IA resolveu, quanto tempo economizou e quanto custou.
 */
export default async function Resultados({ searchParams }: PageProps<"/dashboard/resultados">) {
  await exigirAdmin();
  const sp = await searchParams;
  const agora = new Date();
  const atual = new Date(agora.getTime() - FUSO_MS).toISOString().slice(0, 7);
  const mes = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : atual;
  const [a, m] = mes.split("-").map(Number);
  const de = new Date(Date.UTC(a, m - 1, 1) + FUSO_MS);
  const ate = new Date(Date.UTC(a, m, 1) + FUSO_MS);
  const vizinho = (d: number) => new Date(Date.UTC(a, m - 1 + d, 15)).toISOString().slice(0, 7);
  const linhas = await resultadosDosClientes(await db(), de, ate);
  const soma = (k: keyof (typeof linhas)[number]) => linhas.reduce((t, l) => t + Number(l[k]), 0);
  const totais: [string, string, string][] = [
    ["Mensagens recebidas", n(soma("recebidas")), "de contatos, em todos os clientes"],
    ["Respostas da IA", n(soma("respostasIa")), "mensagens que a IA mandou"],
    ["Horas economizadas", `${n(Math.round(soma("horas") * 10) / 10)} h`, "estimativa: 3 min por resposta"],
    ["Contatos atendidos pela IA", n(soma("contatos")), `${n(soma("semHumano"))} sem precisar de ninguém`],
    ["Pediram uma pessoa", n(soma("pediuPessoa")), "vendedor ou equipe"],
    ["Horários combinados", n(soma("agendados")), "marcados pela IA"],
    ["Follow-ups enviados", n(soma("followups")), "retomadas da IA"],
    ["Custo da IA", usd(soma("custoUsdMicro")), "no mês"],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/dashboard/resultados?mes=${vizinho(-1)}`} scroll={false} className="botao botao-secundario px-3 py-1.5 text-sm">
          ← Mês anterior
        </Link>
        <p className="font-titulo text-lg font-extrabold">{nomeMes(mes)}</p>
        {mes < atual && (
          <Link href={`/dashboard/resultados?mes=${vizinho(1)}`} scroll={false} className="botao botao-secundario px-3 py-1.5 text-sm">
            Próximo mês →
          </Link>
        )}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {totais.map(([t, v, d]) => (
          <li key={t} className="cartao p-3">
            <p className="text-xs font-bold text-tinta-suave">{t}</p>
            <p className="font-titulo text-2xl font-extrabold tabular-nums">{v}</p>
            <p className="text-xs text-tinta-suave">{d}</p>
          </li>
        ))}
      </ul>
      <Painel
        faixa="roxo"
        titulo="Cliente por cliente"
        descricao="Tudo contado das conversas de verdade. “Sem ninguém” = conversas em que a IA resolveu e ninguém da equipe precisou entrar. Clique no nome para abrir o cliente."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm tabular-nums">
            <thead className="border-b-2 border-contorno text-tinta-suave">
              <tr>
                {["Cliente", "Recebidas", "Respostas IA", "Contatos", "Sem ninguém", "Pediram pessoa", "Horários", "Follow-ups", "Horas econ.", "Custo IA"].map((h, i) => (
                  <th key={h} className={`px-2 py-2 font-bold ${i ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {linhas.map((l) => (
                <tr key={l.id} className="item-lista relative">
                  <td className="px-2 py-2">
                    <Link href={`/clinicas/${l.id}`} className="font-bold after:absolute after:inset-0 hover:underline">
                      {l.nome}
                    </Link>
                    <span className="block text-xs text-tinta-suave">{nomeStatus(l.status as never)}</span>
                  </td>
                  <td className="px-2 py-2 text-right">{n(l.recebidas)}</td>
                  <td className="px-2 py-2 text-right">{n(l.respostasIa)}</td>
                  <td className="px-2 py-2 text-right">{n(l.contatos)}</td>
                  <td className="px-2 py-2 text-right">{n(l.semHumano)}</td>
                  <td className="px-2 py-2 text-right">{n(l.pediuPessoa)}</td>
                  <td className="px-2 py-2 text-right">{n(l.agendados)}</td>
                  <td className="px-2 py-2 text-right">{n(l.followups)}</td>
                  <td className="px-2 py-2 text-right">{n(l.horas)} h</td>
                  <td className="px-2 py-2 text-right">{usd(l.custoUsdMicro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Painel>
    </div>
  );
}
