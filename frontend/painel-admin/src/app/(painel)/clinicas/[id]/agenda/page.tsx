import Link from "next/link";
import {
  CalendarCheck,
  CalendarClock,
  CalendarX,
  Check,
  Circle,
} from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { FUSOS_BR, previaAgenda } from "@/lib/agenda-ia";
import {
  COMBINADOS,
  fichaParaCliente,
  hojeBrasilia,
  horariosEmTexto,
  lerConfigAgenda,
  PEDIR_AO_AGENDAR,
  progressoAgenda,
} from "@/lib/agenda-config";
import { conexaoCliente, contaGoogle, donoCliente, listarAgendas } from "@/lib/integracoes/google";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import {
  acaoDefinirAgenda,
  acaoDesconectarGoogleCliente,
  acaoEscolherAgendaCliente,
  acaoSalvarAgendaGoogle,
  acaoSalvarBaseAgenda,
} from "./acoes";
import { CopiarFicha, EditorAgenda } from "./editor";

const ANCORA: Record<string, string> = {
  ligada: "#pode-agendar",
  google: "#google",
  horario: "#horario",
  servicos: "#servicos",
  profissionais: "#profissionais",
  pedir: "#pedir",
  combinados: "#combinados",
};

/**
 * Aba Agenda (24/11/2026; base completa em 03/12/2026, pedido do Matheus: "facilite a agenda em TUDO").
 * Em cima, o que já está pronto e o que falta (cada item leva ao bloco). Depois, em ordem: a IA pode
 * agendar, a agenda do Google, o horário de atendimento e a base da agenda (serviços, quem atende,
 * regras de horário, dias fechados, o que pedir, combinados). A ficha copia as perguntas para o
 * cliente responder pelo WhatsApp.
 */
export default async function AbaAgenda({
  params,
}: PageProps<"/clinicas/[id]/agenda">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const ligada = c.ia.agendaLigada;
  const Icone = ligada ? CalendarCheck : CalendarX;
  const banco = await db();
  const [syn, previa, config, google] = await Promise.all([
    contaGoogle(banco, "syn"),
    previaAgenda(banco, id),
    lerConfigAgenda(banco, id),
    conexaoCliente(banco, id),
  ]);
  // agendas da conta do cliente, para escolher (só com a conexão ativa)
  const agendas =
    google?.status === "conectado"
      ? await listarAgendas(banco, donoCliente(id)).then(
          (lista) => ({ ok: true as const, lista }),
          (e: unknown) => ({ ok: false as const, erro: e instanceof Error ? e.message : "Não deu para listar as agendas." }),
        )
      : null;
  const horarios = c.regras?.horarios ?? {};
  const temHorario = Object.values(horarios).some((f) => (f ?? []).length > 0);
  const progresso = progressoAgenda(config, {
    iaPodeAgendar: ligada,
    temGoogle: previa.ok,
    temHorario,
  });
  const hoje = hojeBrasilia();

  return (
    <div className="space-y-6">
      {/* o mapa: o que está pronto e o que falta, cada item leva ao bloco */}
      <section className="cartao p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold">
              <CalendarClock aria-hidden className="size-5" /> Agenda de{" "}
              {c.nome}
            </h2>
            <p className="text-sm text-tinta-suave">
              {progresso.feitos === progresso.total
                ? "Tudo pronto: a IA tem o que precisa para agendar certo."
                : `${progresso.feitos} de ${progresso.total} prontos. Clique no que falta para ir direto ao lugar.`}
            </p>
          </div>
          <CopiarFicha texto={fichaParaCliente(c.nome)} />
        </div>
        <div
          aria-hidden
          className="mt-3 h-2 overflow-hidden rounded-full bg-superficie-2"
        >
          <div
            className="h-full rounded-full bg-ok transition-all"
            style={{ width: `${(progresso.feitos / progresso.total) * 100}%` }}
          />
        </div>
        <ul className="mt-3 flex flex-wrap gap-2">
          {progresso.itens.map((i) => (
            <li key={i.id}>
              <a
                href={ANCORA[i.id]}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold transition ${i.feito ? "bg-ok/15 text-tinta" : "border-2 border-dashed border-contorno text-tinta-suave hover:text-tinta"}`}
              >
                {i.feito ? (
                  <Check
                    aria-hidden
                    className="size-4 text-ok"
                    strokeWidth={3}
                  />
                ) : (
                  <Circle aria-hidden className="size-3.5" />
                )}
                {i.nome}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-tinta-suave">
          Dica: copie a ficha, mande no WhatsApp do cliente e, com as respostas,
          preencha os blocos abaixo. É a base que a IA usa para agendar.
        </p>
      </section>

      <div id="pode-agendar" className="scroll-mt-24">
        <Painel
          titulo="1. A IA pode agendar?"
          descricao="Desmarcado, a IA nunca marca, remarca, cancela nem confirma horários, nem diz que vai agendar, mesmo que o prompt mande. Ela avisa que alguém da equipe vai cuidar disso. Com a agenda do Google ligada abaixo, ela só oferece horários livres de verdade."
          faixa={ligada ? "verde" : "amarelo"}
        >
          <div className="flex flex-wrap items-center gap-4">
            <p className="flex items-center gap-2 font-titulo text-xl font-extrabold">
              <Icone
                aria-hidden
                className={`size-7 ${ligada ? "text-ok" : "text-falha"}`}
              />
              {ligada
                ? "Sim, a IA pode falar de agendamento"
                : "Não, a IA nunca agenda"}
            </p>
            <Formulario
              acao={acaoDefinirAgenda.bind(null, id, !ligada)}
              textoBotao={
                ligada ? "Não deixar a IA agendar" : "Deixar a IA agendar"
              }
              textoEnviando="Salvando…"
              variante={ligada ? "secundario" : "primario"}
              confirmar={
                ligada
                  ? undefined
                  : `Deixar a IA de ${c.nome} falar de agendamento? Ela segue o que o prompt disser sobre isso.`
              }
            />
          </div>
        </Painel>
      </div>

      <div id="google" className="scroll-mt-24">
        <Painel
          titulo="2. Agenda do Google (agenda real)"
          faixa={google?.status === "conectado" || c.ia.agendaCalendario ? "verde" : "amarelo"}
          descricao="A cada resposta, o sistema lê esta agenda, calcula os horários livres (horário de atendimento, regras e dias fechados abaixo) e entrega só esses à IA. Quando a pessoa confirma, o horário vira evento nesta agenda, com a duração do serviço."
        >
          <div className="mb-4 rounded-xl border border-linha bg-superficie-2 p-3 text-sm">
            <p className="font-bold">Google Agenda do próprio cliente</p>
            {!google ? (
              <p className="mt-1 text-tinta-suave">
                O cliente ainda não conectou o Google dele. Ele conecta em{" "}
                <b>clientes.syngroup.online → Configurações → WhatsApp e canais</b>{" "}
                (um clique: entra na conta Google e clica em Permitir). Enquanto isso, dá para usar
                uma agenda compartilhada com o Google da SYN, logo abaixo.
              </p>
            ) : google.status === "revogado" ? (
              <p className="mt-1 rounded-lg border border-atencao/40 bg-atencao/10 p-2 text-tinta">
                O cliente cancelou a permissão no Google ({google.email}). A IA não confirma
                horários até ele conectar de novo no painel dele (Configurações → WhatsApp e canais).
              </p>
            ) : (
              <>
                <p className="mt-1 text-tinta-suave">
                  Conectado como <b className="text-tinta">{google.email}</b> desde{" "}
                  {google.conectadoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. A IA lê
                  e marca os horários nesta conta.
                </p>
                {agendas?.ok ? (
                  <Formulario
                    acao={acaoEscolherAgendaCliente.bind(null, id)}
                    textoBotao="Usar esta agenda"
                    className="mt-3 flex flex-wrap items-end gap-3"
                  >
                    <label className="flex min-w-0 flex-1 basis-72 flex-col gap-1 text-sm">
                      <span className="block text-sm font-bold">Agenda usada pela IA</span>
                      <select
                        name="calendario"
                        defaultValue={agendas.lista.find((a) => a.principal && google.calendario === "primary")?.id ?? google.calendario}
                        className="rounded-lg border border-linha bg-papel px-2.5 py-2 text-sm"
                      >
                        {!agendas.lista.some((a) => a.id === google.calendario || (a.principal && google.calendario === "primary")) && (
                          <option value={google.calendario}>{google.calendario}</option>
                        )}
                        {agendas.lista.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nome}
                            {a.principal ? " (principal)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  </Formulario>
                ) : (
                  agendas && <p className="mt-2 text-falha">{agendas.erro}</p>
                )}
                <div className="mt-3">
                  <Formulario
                    acao={acaoDesconectarGoogleCliente.bind(null, id)}
                    textoBotao="Desconectar o Google do cliente"
                    variante="secundario"
                    className=""
                    confirmar={`Desconectar o Google Agenda de ${c.nome}? A IA para de marcar na agenda dele até ele conectar de novo.`}
                  />
                </div>
              </>
            )}
          </div>
          {google?.status !== "conectado" && (
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm">
            <li>
              No Google Agenda da clínica:{" "}
              <b>
                Configurações da agenda → Compartilhar com pessoas específicas
              </b>{" "}
              → adicione{" "}
              <b>
                {syn?.email ??
                  "o e-mail Google da SYN (conecte em Configurações → APIs)"}
              </b>{" "}
              com a permissão <b>Fazer alterações nos eventos</b>.
            </li>
            <li>
              Na mesma tela, em <b>Integrar agenda</b>, copie o{" "}
              <b>ID da agenda</b> e cole aqui. Se a clínica usar uma agenda
              criada dentro do Google da SYN, o ID está no mesmo lugar.
            </li>
            <li>
              Escolha a duração padrão: vale para o que não estiver na lista de
              serviços.
            </li>
          </ol>
          )}
          <Formulario
            acao={acaoSalvarAgendaGoogle.bind(null, id)}
            textoBotao={google?.status === "conectado" ? "Salvar duração e fuso" : "Salvar agenda"}
            className="flex flex-wrap items-end gap-3"
          >
            {google?.status === "conectado" ? (
              // com o Google do cliente conectado, o ID colado fica guardado (volta a valer se desconectar)
              <input type="hidden" name="calendario" value={c.ia.agendaCalendario} />
            ) : (
              <Campo
                rotulo="ID da agenda (compartilhada com o Google da SYN)"
                name="calendario"
                defaultValue={c.ia.agendaCalendario}
                placeholder="ex.: abc123@group.calendar.google.com"
                className="min-w-0 flex-1 basis-72"
              />
            )}
            <Campo
              rotulo="Duração padrão (min)"
              name="duracao"
              type="number"
              min={10}
              max={480}
              defaultValue={c.ia.agendaDuracaoMin}
              className="w-44"
            />
            <label className="flex min-w-0 basis-72 flex-col gap-1 text-sm">
              <span className="block text-sm font-bold">Fuso horário</span>
              <select
                name="fuso"
                defaultValue={c.ia.agendaFuso}
                className="rounded-lg border border-linha bg-papel px-2.5 py-2 text-sm"
              >
                {Object.entries(FUSOS_BR).map(([k, f]) => (
                  <option key={k} value={k}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </label>
          </Formulario>
          <div
            className={`mt-4 rounded-xl border-2 p-3 text-sm ${previa.ok ? "border-ok bg-ok/10" : "border-linha bg-superficie-2"}`}
          >
            <p className="font-bold">
              {previa.ok
                ? "Horários livres que a IA vê agora"
                : "Ainda não está lendo a agenda"}
            </p>
            <p className="mt-1 whitespace-pre-line text-tinta-suave">
              {previa.ok ? previa.texto : previa.erro}
            </p>
          </div>
        </Painel>
      </div>

      <div id="horario" className="scroll-mt-24">
        <Painel
          titulo="3. Horário de atendimento"
          descricao="Os dias e horas em que a clínica atende. Fica na aba Regras (vale também para a IA saber quando está fechado)."
          faixa={temHorario ? "verde" : "amarelo"}
        >
          <ul className="grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {horariosEmTexto(horarios).map((l) => (
              <li
                key={l}
                className={`rounded-lg bg-superficie-2 px-3 py-1.5 ${l.endsWith("fechado") ? "text-tinta-suave" : "font-bold"}`}
              >
                {l}
              </li>
            ))}
          </ul>
          {!temHorario && (
            <p className="mt-2 text-sm text-tinta-suave">
              Sem horário cadastrado, a IA usa segunda a sexta, das 8h às 18h.
            </p>
          )}
          <Link
            href={`/clinicas/${id}/regras`}
            className="mt-3 inline-flex items-center gap-1 text-sm font-bold underline-offset-2 hover:underline"
          >
            Mudar o horário em Regras →
          </Link>
        </Painel>
      </div>

      <div>
        <h2 className="mb-1 text-lg font-extrabold">Base da agenda</h2>
        <p className="mb-3 text-sm text-tinta-suave">
          Tudo o que a IA precisa saber para agendar sem errar. Preencha o que
          se aplica e salve no fim.
        </p>
        <EditorAgenda
          inicial={config}
          salvar={acaoSalvarBaseAgenda.bind(null, id)}
          pedirOpcoes={PEDIR_AO_AGENDAR}
          combinados={COMBINADOS}
          duracaoPadrao={c.ia.agendaDuracaoMin}
          hoje={hoje}
        />
      </div>
    </div>
  );
}
