import { Formulario } from "@/components/formulario";
import { AreaTexto, Painel } from "@/components/ui";
import { FOLLOWUP_HORAS_MAX, FOLLOWUP_HORAS_MIN, FOLLOWUP_MAX } from "@/lib/ia-followup";
import { acaoSalvarFollowup } from "./acoes";

/**
 * Follow-up com IA do cliente: quando o contato para de responder, a IA retoma a conversa sozinha
 * depois de X horas (no máximo N vezes seguidas; zera quando o contato responde).
 */
export function PainelFollowup({
  id,
  ia,
  resumo,
}: {
  id: string;
  ia: { followupLigado: boolean; followupHoras: number; followupMax: number; followupInstrucao: string; modoResposta: string };
  resumo: { enviados: number; responderam: number };
}) {
  const caixa = "w-24 bg-transparent px-3 py-2 tabular-nums outline-none";
  const moldura = "flex items-center rounded-xl border-2 border-contorno bg-superficie focus-within:border-tinta/40 focus-within:ring-[3px] focus-within:ring-tinta/10";
  return (
    <Painel
      titulo="Follow-up com IA"
      faixa={ia.followupLigado ? "verde" : undefined}
      descricao="Quando o contato para de responder, a IA manda uma mensagem curta retomando a conversa. Só funciona no modo IA e segue as mesmas regras do atendimento (horário, pausa humana, números, limite de gasto, nunca em grupo). Se a conversa já terminou (o contato agradeceu ou se despediu), a IA não manda."
    >
      {ia.modoResposta !== "ia" && ia.followupLigado && (
        <p className="mb-3 rounded-xl border-2 border-atencao bg-atencao/15 p-2 text-sm font-semibold">Ligado, mas só começa quando o cliente estiver no modo IA (aba IA).</p>
      )}
      <Formulario
        key={`${ia.followupLigado}|${ia.followupHoras}|${ia.followupMax}|${ia.followupInstrucao}`}
        acao={acaoSalvarFollowup.bind(null, id)}
        textoBotao="Salvar follow-up"
        variante="secundario"
        className="space-y-3"
      >
        <label className="flex items-center gap-2 font-bold">
          <input type="checkbox" name="ligado" defaultChecked={ia.followupLigado} className="size-4 accent-[var(--acao)]" /> Ligar o follow-up com IA
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Esperar sem resposta</span>
            <span className={moldura}>
              <input name="horas" type="number" min={FOLLOWUP_HORAS_MIN} max={FOLLOWUP_HORAS_MAX} defaultValue={ia.followupHoras} required className={caixa} />
              <span className="pr-3 font-bold text-tinta-suave">horas</span>
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">No máximo</span>
            <span className={moldura}>
              <input name="maximo" type="number" min={1} max={FOLLOWUP_MAX} defaultValue={ia.followupMax} required className={caixa} />
              <span className="pr-3 font-bold text-tinta-suave">vezes seguidas</span>
            </span>
          </label>
        </div>
        <AreaTexto
          rotulo="Como a IA deve fazer o follow-up (opcional)"
          name="instrucao"
          rows={3}
          defaultValue={ia.followupInstrucao}
          placeholder="ex.: Lembre que a primeira avaliação é gratuita e ofereça dois horários. Nunca insista mais de uma vez no mesmo dia."
        />
      </Formulario>
      <p className="mt-2 text-xs text-tinta-suave">
        Últimos 30 dias: {resumo.enviados} {resumo.enviados === 1 ? "follow-up enviado" : "follow-ups enviados"}
        {resumo.enviados > 0 && `, ${resumo.responderam} ${resumo.responderam === 1 ? "contato respondeu" : "contatos responderam"} depois`}. Cada follow-up conta no gasto da IA e aparece em Conversas.
      </p>
    </Painel>
  );
}
