import { Painel, Sinal } from "@/components/ui";
import { db } from "@/db";
import { rotuloDaAcao } from "@/lib/acoes";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { dataHora } from "@/lib/formato";
import { historicoDaClinica, LIMITE_HISTORICO } from "@/lib/historico";

/** Histórico da clínica (item K da lista A–L): quem mudou o quê e quando, só desta clínica. */
export default async function HistoricoClinica({ params }: PageProps<"/clinicas/[id]/historico">) {
  const { id } = await params;
  await clinicaDaRota(id);
  const linhas = await historicoDaClinica(await db(), id);
  return (
    <Painel
      titulo="Histórico"
      faixa="roxo"
      descricao={`Tudo o que foi feito nesta clínica, do mais novo para o mais antigo (até ${LIMITE_HISTORICO}). O resto está na Auditoria.`}
    >
      {linhas.length === 0 ? (
        <p className="text-sm text-tinta-suave">Nada registrado ainda.</p>
      ) : (
        <ol className="divide-y-2 divide-dashed divide-linha">
          {linhas.map((l) => (
            <li key={l.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-2.5">
              <time dateTime={l.criadoEm.toISOString()} className="w-32 shrink-0 text-sm text-tinta-suave tabular-nums">
                {dataHora(l.criadoEm)}
              </time>
              <div className="min-w-0 flex-1">
                <p>
                  <strong>{l.quem ?? "Sistema"}</strong> · {rotuloDaAcao(l.acao)}
                </p>
                {l.mudancas.length > 0 && (
                  <ul className="mt-0.5 space-y-0.5 text-sm text-tinta-suave">
                    {l.mudancas.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
              {!l.sucesso && <Sinal estado="falha" rotulo="Falhou" />}
            </li>
          ))}
        </ol>
      )}
    </Painel>
  );
}
