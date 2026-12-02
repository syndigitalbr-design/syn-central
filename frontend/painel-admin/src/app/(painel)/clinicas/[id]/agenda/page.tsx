import { CalendarCheck, CalendarX } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { previaAgenda } from "@/lib/agenda-ia";
import { contaGoogle } from "@/lib/integracoes/google";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { acaoDefinirAgenda, acaoSalvarAgendaGoogle } from "./acoes";

/** Aba Agenda (24/11/2026): a IA pode ou não falar de agendamento. */
export default async function AbaAgenda({ params }: PageProps<"/clinicas/[id]/agenda">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const ligada = c.ia.agendaLigada;
  const Icone = ligada ? CalendarCheck : CalendarX;
  const banco = await db();
  const [syn, previa] = await Promise.all([contaGoogle(banco, "syn"), previaAgenda(banco, id)]);
  return (
    <div className="space-y-6">
    <Painel
      titulo="A IA pode agendar?"
      descricao="Desmarcado, a IA nunca marca, remarca, cancela nem confirma horários, nem diz que vai agendar, mesmo que o prompt mande. Ela avisa que alguém da equipe vai cuidar disso. Com a agenda do Google ligada abaixo, ela só oferece horários livres de verdade."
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

    <Painel
      titulo="Agenda do Google (agenda real)"
      faixa={c.ia.agendaCalendario ? "verde" : "amarelo"}
      descricao="A cada resposta, o sistema lê esta agenda, calcula os horários livres dentro do horário de atendimento (aba Regras) e entrega só esses à IA. Quando a pessoa confirma, o horário vira evento nesta agenda e o grupo de avisos fica sabendo. Precisa da opção acima ligada."
    >
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm">
        <li>
          No Google Agenda da clínica: <b>Configurações da agenda → Compartilhar com pessoas específicas</b> → adicione{" "}
          <b>{syn?.email ?? "o e-mail Google da SYN (conecte em Configurações → APIs)"}</b> com a permissão <b>Fazer alterações nos eventos</b>.
        </li>
        <li>
          Na mesma tela, em <b>Integrar agenda</b>, copie o <b>ID da agenda</b> e cole aqui. Se a clínica usar uma agenda criada dentro do Google da SYN, o ID está no mesmo lugar.
        </li>
        <li>Escolha quanto dura um atendimento: é o tamanho de cada horário livre oferecido.</li>
      </ol>
      <Formulario acao={acaoSalvarAgendaGoogle.bind(null, id)} textoBotao="Salvar agenda" className="flex flex-wrap items-end gap-3">
        <Campo rotulo="ID da agenda" name="calendario" defaultValue={c.ia.agendaCalendario} placeholder="ex.: abc123@group.calendar.google.com" className="min-w-0 flex-1 basis-72" />
        <Campo rotulo="Duração (min)" name="duracao" type="number" min={10} max={480} defaultValue={c.ia.agendaDuracaoMin} className="w-36" />
      </Formulario>
      <div className={`mt-4 rounded-xl border-2 p-3 text-sm ${previa.ok ? "border-ok bg-ok/10" : "border-linha bg-superficie-2"}`}>
        <p className="font-bold">{previa.ok ? "Horários livres que a IA vê agora" : "Ainda não está lendo a agenda"}</p>
        <p className="mt-1 whitespace-pre-line text-tinta-suave">{previa.ok ? previa.texto : previa.erro}</p>
      </div>
    </Painel>
    </div>
  );
}
