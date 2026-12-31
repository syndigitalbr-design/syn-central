import { EditorDiasIa } from "@/components/horario-ia/editor-dias";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { configuracaoCliente, DIAS, NOMES_DIA } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { agoraEmBrasilia, lerDiasIa } from "@/lib/horario-ia-dias";
import { iaAtendeAgora } from "@/lib/regras";
import { acaoForaDoHorario, acaoHorarioCliente } from "../configuracoes/acoes";
import { Interruptor } from "../configuracoes/interruptor";
import { CabecalhoTela } from "../ui";
import { acaoDiasIaCliente } from "./acoes";

const hora = "min-w-0 rounded-lg border border-linha bg-papel px-2 py-1 text-sm text-tinta max-sm:text-center max-sm:[&::-webkit-calendar-picker-indicator]:hidden";

/**
 * HORÁRIO DA IA (painel do cliente, 31/12/2026, pedido do Breno, para todos): o horário da semana, os dias
 * específicos e "responder fora do horário" num lugar só. São os mesmos dados da aba Horário da IA do admin.
 */
export default async function HorarioDaIa() {
  const c = await exigirCliente();
  const banco = await db();
  const agora = new Date();
  const [cfg, dias] = await Promise.all([configuracaoCliente(banco, c.clinicaId), lerDiasIa(banco, c.clinicaId)]);
  const hoje = agoraEmBrasilia(agora).data;
  const atende = await iaAtendeAgora(banco, c.clinicaId, cfg && { horarios: cfg.horarios, responderForaHorario: !!cfg.responderForaHorario }, agora);
  const ligada = cfg?.modo === "ia";
  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <CabecalhoTela titulo="Horário da IA" subtitulo="Escolha quando a IA responde os seus clientes no WhatsApp. Fora do horário, ela fica quieta." />

      <p className="cartao p-4 text-sm font-semibold text-tinta">
        {!ligada ? "⚪ A IA está desligada agora. O horário vale quando ela for ligada." : atende ? "🟢 Agora a IA está no horário de atendimento." : "🌙 Agora a IA está fora do horário: ela não responde."}
      </p>

      <section className="cartao p-4 sm:p-5">
        <h2 className="font-semibold text-tinta">Horário da semana</h2>
        <p className="mt-0.5 mb-3 text-sm text-tinta-suave">Marque os dias em que a IA atende e o horário. Dia sem marcar = ela não responde. Nenhum dia marcado = ela responde o tempo todo.</p>
        <Formulario acao={acaoHorarioCliente} textoBotao="Salvar horário da semana" className="space-y-2" manterCampos semRascunho>
          {DIAS.map((d) => {
            const faixa = cfg?.horarios?.[d]?.[0];
            return (
              <div key={d} className="grid grid-cols-[4rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-linha bg-superficie/60 px-3 py-2 sm:flex sm:gap-3">
                <label className="flex items-center gap-2 text-sm font-semibold text-tinta sm:w-20">
                  <input type="checkbox" name={`${d}_aberto`} defaultChecked={!!faixa} className="size-4 accent-azul" />
                  {NOMES_DIA[d]}
                </label>
                <input type="time" name={`${d}_de`} defaultValue={faixa?.[0] ?? "08:00"} aria-label={`${NOMES_DIA[d]}: começa`} className={hora} />
                <span className="text-xs text-tinta-suave">até</span>
                <input type="time" name={`${d}_ate`} defaultValue={faixa?.[1] ?? "18:00"} aria-label={`${NOMES_DIA[d]}: para`} className={hora} />
              </div>
            );
          })}
        </Formulario>
      </section>

      <section className="cartao p-4 sm:p-5">
        <h2 className="font-semibold text-tinta">Dias específicos</h2>
        <p className="mt-0.5 mb-3 text-sm text-tinta-suave">
          Quer um horário diferente só num dia, como um feriado? Cadastre aqui. Nesse dia vale <b>só o que está aqui</b>, no lugar do horário da semana. Depois que o dia passa, ele sai sozinho.
        </p>
        <EditorDiasIa inicial={dias.filter((d) => d.data >= hoje)} salvar={acaoDiasIaCliente} hoje={hoje} />
      </section>

      <section className="cartao flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="font-semibold text-tinta">Responder fora do horário</h2>
          <p className="mt-0.5 text-sm text-tinta-suave">Ligado, a IA responde a qualquer hora, mesmo fora do horário da semana. Os dias específicos continuam valendo.</p>
        </div>
        <Interruptor ligado={!!cfg?.responderForaHorario} mudar={acaoForaDoHorario} rotulo="Responder fora do horário" />
      </section>
    </div>
  );
}
