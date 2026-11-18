import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Cabecalho, Sinal } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";
import { dataHora } from "@/lib/formato";
import { checarServicos, SERVICOS_SYN } from "@/lib/saude";

export default async function Servidor() {
  await exigirAdmin();
  const servicos = await checarServicos(SERVICOS_SYN);
  const fora = servicos.filter((s) => !s.ok).length;

  return (
    <>
      <Cabecalho
        titulo="Servidor"
        descricao={
          fora === 0
            ? "Todos os serviços estão respondendo."
            : `${fora} ${fora === 1 ? "serviço não está" : "serviços não estão"} respondendo. Confira no Easypanel.`
        }
        acoes={
          <Link
            href="/servidor"
            className="inline-flex items-center gap-2 rounded-campo border border-linha-forte bg-superficie px-4 py-2 text-sm font-semibold hover:bg-papel"
          >
            <RefreshCw aria-hidden className="size-4" /> Verificar de novo
          </Link>
        }
      />
      <ul className="divide-y divide-linha rounded-painel border border-linha bg-superficie">
        {servicos.map((s) => (
          <li key={s.nome} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_200px_90px] sm:items-center">
            <div>
              <p className="font-titulo text-[17px] font-semibold">{s.nome}</p>
              <p className="text-sm text-tinta-suave">{s.descricao}</p>
            </div>
            <Sinal estado={s.ok ? "ok" : "falha"} rotulo={s.detalhe} />
            <p className="text-sm text-tinta-suave sm:text-right">{s.ms} ms</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-tinta-suave">
        Conferido em {dataHora(new Date())}. Uso de memória e disco: veja no Easypanel (painel.syngroup.online).
      </p>
    </>
  );
}
