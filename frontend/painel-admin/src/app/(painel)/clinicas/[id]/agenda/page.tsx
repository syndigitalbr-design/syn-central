import { CalendarCheck, CalendarX } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Painel } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { acaoDefinirAgenda } from "./acoes";

/** Aba Agenda (24/11/2026): a IA pode ou não falar de agendamento. */
export default async function AbaAgenda({ params }: PageProps<"/clinicas/[id]/agenda">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const ligada = c.ia.agendaLigada;
  const Icone = ligada ? CalendarCheck : CalendarX;
  return (
    <Painel
      titulo="A IA pode agendar?"
      descricao="Desmarcado, a IA nunca marca, remarca, cancela nem confirma horários, nem diz que vai agendar, mesmo que o prompt mande. Ela avisa que alguém da equipe vai cuidar disso. A ligação com a agenda (Google Agenda) entra depois."
      faixa={ligada ? "verde" : "amarelo"}
    >
      <div className="flex flex-wrap items-center gap-4">
        <p className="flex items-center gap-2 font-titulo text-xl font-extrabold">
          <Icone aria-hidden className={`size-7 ${ligada ? "text-ok" : "text-falha"}`} />
          {ligada ? "Sim, a IA pode falar de agendamento" : "Não, a IA nunca agenda"}
        </p>
        <Formulario
          acao={acaoDefinirAgenda.bind(null, id, !ligada)}
          textoBotao={ligada ? "Não deixar a IA agendar" : "Deixar a IA agendar"}
          textoEnviando="Salvando…"
          variante={ligada ? "secundario" : "primario"}
          confirmar={ligada ? undefined : `Deixar a IA de ${c.nome} falar de agendamento? Ela segue o que o prompt disser sobre isso.`}
        />
      </div>
    </Painel>
  );
}
