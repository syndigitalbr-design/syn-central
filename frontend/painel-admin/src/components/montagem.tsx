import { Check, CircleDashed, LoaderCircle, SkipForward, X } from "lucide-react";
import { ETAPAS } from "@/lib/etapas";
import { haQuanto } from "@/lib/formato";
import type { LinhaEtapa, Operacao } from "@/lib/provisao";
import { Formulario, type Resultado } from "./formulario";
import { Painel } from "./ui";

const TITULO: Record<Operacao, string> = {
  criar: "Montagem",
  sincronizar: "Sincronização",
  excluir: "Exclusão",
};

const ESTILO = {
  ok: { Icone: Check, cor: "bg-ok text-[#211d3a]", nome: "Feito" },
  pulada: { Icone: SkipForward, cor: "bg-superficie-2 text-tinta", nome: "Não precisou" },
  fazendo: { Icone: LoaderCircle, cor: "bg-acao text-acao-texto", nome: "Fazendo agora" },
  erro: { Icone: X, cor: "bg-falha text-white", nome: "Deu erro" },
  pendente: { Icone: CircleDashed, cor: "bg-superficie text-tinta-suave", nome: "Esperando" },
} as const;

/**
 * Quadro das etapas de montagem (✅ / ⏳ / ❌), atualizado ao vivo. Com `tentarDeNovo`, mostra o
 * botão quando alguma etapa deu erro (continua da que falhou).
 */
export function QuadroMontagem({
  operacao,
  etapas,
  tentarDeNovo,
}: {
  operacao: Operacao;
  etapas: LinhaEtapa[];
  tentarDeNovo?: (estado: Resultado, form: FormData) => Promise<Resultado>;
}) {
  const comErro = etapas.some((e) => e.status === "erro");
  const rodando = etapas.some((e) => e.status === "fazendo");
  const feitas = etapas.filter((e) => e.status === "ok" || e.status === "pulada").length;
  const resumo = rodando
    ? "Em andamento…"
    : comErro
      ? "Parou numa etapa. Corrija o motivo e tente de novo."
      : feitas === etapas.length
        ? "Tudo pronto."
        : `${feitas} de ${etapas.length} etapas.`;

  return (
    <Painel
      faixa={comErro ? undefined : "verde"}
      className={comErro ? "border-t-[6px] border-t-falha" : ""}
      titulo={TITULO[operacao]}
      descricao={resumo}
      acoes={
        comErro && !rodando && tentarDeNovo ? (
          <Formulario acao={tentarDeNovo} textoBotao="Tentar de novo" textoEnviando="Tentando…" variante="secundario" />
        ) : undefined
      }
    >
      <ol className="space-y-2" aria-live="polite">
        {etapas.map((e) => {
          const estilo = ESTILO[e.status];
          const info = ETAPAS[e.etapa];
          return (
            <li key={e.etapa} className="flex items-start gap-3">
              <span
                aria-hidden
                className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border-2 border-contorno ${estilo.cor}`}
              >
                <estilo.Icone className={`size-4 ${e.status === "fazendo" ? "animate-spin" : ""}`} strokeWidth={3} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-bold">{info?.nome ?? e.etapa}</span>
                  <span className="sr-only">: {estilo.nome}.</span>
                  {e.tentativas > 1 && <span className="text-xs text-tinta-suave">{e.tentativas} tentativas</span>}
                </p>
                <p className={`text-sm ${e.status === "erro" ? "font-semibold text-falha" : "text-tinta-suave"}`}>
                  {e.detalhe ?? info?.explica ?? ""}
                </p>
              </div>
              <time dateTime={e.atualizadoEm.toISOString()} className="shrink-0 text-xs text-tinta-suave tabular-nums">
                {e.status === "pendente" ? "" : haQuanto(e.atualizadoEm)}
              </time>
            </li>
          );
        })}
      </ol>
    </Painel>
  );
}
