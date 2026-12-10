import { CalendarCheck, CalendarX, Check, Circle, Eye, Settings2 } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { FUSOS_BR, previaAgenda } from "@/lib/agenda-ia";
import { COMBINADOS, fichaParaCliente, hojeBrasilia, lerConfigAgenda, PEDIR_AO_AGENDAR, progressoAgenda, resumoQuandoMarca } from "@/lib/agenda-config";
import { conexaoCliente, contaGoogle, donoCliente, listarAgendas } from "@/lib/integracoes/google";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { Suspense } from "react";
import { AgendaCarregando, AgendaDoCliente, chaveDaAgenda } from "@/components/agenda/agenda-do-cliente";
import {
  acaoApagarEventoCliente,
  acaoCriarEventoCliente,
  acaoDefinirAgenda,
  acaoDesconectarGoogleCliente,
  acaoEscolherAgendaCliente,
  acaoMudarEventoCliente,
  acaoSalvarAgendaGoogle,
  acaoSalvarBaseAgenda,
  acaoSalvarHorarioAgenda,
} from "./acoes";
import { EditorAgenda } from "./editor";
import { FichaAgenda } from "./ficha";
import { lerFormulario, progresso as progressoFicha, respostasEmTexto } from "@/lib/formulario-cliente";
import { EditorHorario } from "./horario";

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
 * Aba Agenda (24/11/2026; base em 03/12/2026; refeita em 03/12/2026, pedido do Matheus: "mais fácil de
 * bater o olho e configurar tudo"). De cima para baixo:
 * 1. o que falta para a IA agendar sozinha (só 4 coisas essenciais; o resto é opcional);
 * 2. o interruptor "A IA marca horários sozinha?";
 * 3. a agenda de verdade do cliente (calendário igual ao da Operação);
 * 4. o que a IA vê agora (a frase das regras e os horários livres);
 * 5. configurar: horário de atendimento, serviços, quando a IA pode marcar e os opcionais;
 * 6. a conexão com o Google (recolhida: só precisa abrir para trocar a agenda ou desconectar).
 */
export default async function AbaAgenda({ params, searchParams }: PageProps<"/clinicas/[id]/agenda">) {
  const { id } = await params;
  const busca = await searchParams;
  const c = await clinicaDaRota(id);
  const ligada = c.ia.agendaLigada;
  const banco = await db();
  // tudo ao mesmo tempo (04/12/2026, "a agenda trava para entrar"): antes a lista de agendas do Google
  // esperava as outras leituras terminarem; o calendário em si carrega à parte (Suspense, mais abaixo)
  const [ficha, syn, previa, config, [google, agendas]] = await Promise.all([
    lerFormulario(banco, id, "agenda"),
    contaGoogle(banco, "syn"),
    previaAgenda(banco, id),
    lerConfigAgenda(banco, id),
    conexaoCliente(banco, id).then(async (google) => {
      // agendas da conta do cliente, para escolher (só com a conexão ativa)
      const agendas =
        google?.status === "conectado"
          ? await listarAgendas(banco, donoCliente(id)).then(
              (lista) => ({ ok: true as const, lista }),
              (e: unknown) => ({ ok: false as const, erro: e instanceof Error ? e.message : "Não deu para listar as agendas." }),
            )
          : null;
      return [google, agendas] as const;
    }),
  ]);
  // 05/12/2026: o horário da AGENDA é separado do das Regras (a IA responde pelo das Regras)
  const { horariosDaAgenda } = await import("@/lib/agenda-horario");
  const horarios = await horariosDaAgenda(banco, id);
  const temHorario = Object.values(horarios).some((f) => (f ?? []).length > 0);
  const temAgenda = google?.status === "conectado" || (!google && !!c.ia.agendaCalendario);
  const progresso = progressoAgenda(config, { iaPodeAgendar: ligada, temGoogle: temAgenda, temHorario });
  const essenciais = progresso.itens.filter((i) => i.essencial);
  const extras = progresso.itens.filter((i) => !i.essencial);
  const pronto = progresso.faltaEssencial.length === 0;
  const hoje = hojeBrasilia();

  return (
    <div className="space-y-6">
      {/* 1. o que falta para a IA agendar sozinha */}
      <section className={`cartao p-4 sm:p-5 ${pronto ? "border-ok" : ""}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">Agenda de {c.nome}</h2>
            <p className={`mt-0.5 font-titulo text-xl font-extrabold ${pronto ? "text-ok" : ""}`}>
              {pronto
                ? "✓ Tudo pronto: a IA já marca horários sozinha"
                : `Falta${progresso.faltaEssencial.length > 1 ? "m" : ""} ${progresso.faltaEssencial.length} ${progresso.faltaEssencial.length > 1 ? "coisas" : "coisa"} para a IA marcar horários sozinha`}
            </p>
          </div>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {essenciais.map((i) => (
            <li key={i.id}>
              <a
                href={ANCORA[i.id]}
                className={`flex h-full items-start gap-2.5 rounded-xl border-2 px-3 py-2 text-sm transition ${i.feito ? "border-transparent bg-ok/10" : "border-dashed border-contorno hover:bg-superficie-2"}`}
              >
                {i.feito ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-ok" strokeWidth={3} /> : <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-tinta-suave" />}
                <span>
                  <b>{i.nome}</b>
                  {!i.feito && <span className="block text-tinta-suave">{i.falta}</span>}
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
          <span>Para ficar ainda melhor (opcional):</span>
          {extras.map((i) => (
            <a key={i.id} href={ANCORA[i.id]} className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${i.feito ? "bg-ok/15 text-tinta" : "border border-dashed border-contorno hover:text-tinta"}`}>
              {i.feito ? "✓ " : ""}
              {i.nome}
            </a>
          ))}
        </p>
        <FichaAgenda
          clinicaId={id}
          status={ficha?.status ?? null}
          enviadoEm={ficha?.enviadoEm}
          respondidoEm={ficha?.respondidoEm}
          respondidoPor={ficha?.respondidoPor}
          {...(ficha ? progressoFicha(ficha) : { feitas: 0, total: 0 })}
          respostas={ficha ? respostasEmTexto(ficha) : ""}
          textoWhatsapp={fichaParaCliente(c.nome)}
        />
      </section>

      {/* 2. liga e desliga */}
      <div id="pode-agendar" className="scroll-mt-24">
        <section className={`cartao flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5 ${ligada ? "border-ok" : ""}`}>
          <div className="min-w-0 flex-1 basis-80">
            <p className="flex items-center gap-2 font-titulo text-xl font-extrabold">
              {ligada ? <CalendarCheck aria-hidden className="size-7 text-ok" /> : <CalendarX aria-hidden className="size-7 text-falha" />}
              {ligada ? "A IA marca horários sozinha" : "A IA não marca horários"}
            </p>
            <p className="mt-1 text-sm text-tinta-suave">
              {!ligada
                ? "Desligado: a IA nunca marca, remarca nem cancela. Quando a pessoa quer horário, ela diz que alguém da equipe vai cuidar."
                : temAgenda
                  ? "Ligado: a IA oferece só os horários livres da agenda do cliente, marca quando a pessoa confirma, remarca, cancela e manda o lembrete."
                  : "Ligado, mas o Google do cliente ainda não está conectado: por enquanto a IA só anota o serviço, o dia e o período que a pessoa quer e passa para a equipe confirmar."}
            </p>
          </div>
          <Formulario
            acao={acaoDefinirAgenda.bind(null, id, !ligada)}
            textoBotao={ligada ? "Desligar" : "Ligar: a IA marca horários"}
            textoEnviando="Salvando…"
            variante={ligada ? "secundario" : "primario"}
            confirmar={ligada ? `A IA de ${c.nome} vai parar de marcar horários. Desligar?` : undefined}
          />
        </section>
      </div>

      {/* 3. a agenda de verdade do cliente, no visual da agenda da Operação */}
      <section className="cartao p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <CalendarCheck aria-hidden className="size-5" /> Agenda do cliente
          </h2>
          {google?.status === "conectado" ? (
            <span className="rounded-full bg-ok/15 px-3 py-1 text-sm font-bold">✓ Google conectado e verificado: {google.email}</span>
          ) : google?.status === "revogado" ? (
            <span className="rounded-full bg-atencao/15 px-3 py-1 text-sm font-bold">Permissão cancelada no Google: {google.email}</span>
          ) : c.ia.agendaCalendario ? (
            <span className="rounded-full bg-superficie-2 px-3 py-1 text-sm font-bold">Agenda compartilhada com a SYN (jeito antigo)</span>
          ) : (
            <span className="rounded-full border border-dashed border-contorno px-3 py-1 text-sm font-bold text-tinta-suave">Google não conectado</span>
          )}
        </div>
        {google?.status === "revogado" ? (
          <p className="text-sm text-tinta-suave">
            O cliente cancelou a permissão no Google. Peça para ele conectar de novo no painel dele, em <b>Agenda</b>.
          </p>
        ) : google || c.ia.agendaCalendario ? (
          <Suspense key={chaveDaAgenda(busca)} fallback={<AgendaCarregando />}>
            <AgendaDoCliente
              clinicaId={id}
              endereco={`/clinicas/${id}/agenda`}
              busca={busca}
              acoes={{ criar: acaoCriarEventoCliente.bind(null, id), mudar: acaoMudarEventoCliente.bind(null, id), apagar: acaoApagarEventoCliente.bind(null, id) }}
            />
          </Suspense>
        ) : (
          <p className="text-sm text-tinta-suave">
            O cliente ainda não conectou o Google Agenda. Só ele conecta: no painel dele (clientes.syngroup.online), no menu <b>Agenda</b>, entra na conta Google e
            clica em Permitir. Assim que conectar, a agenda aparece aqui.
          </p>
        )}
      </section>

      {/* 4. o que a IA vê agora */}
      <section className={`cartao p-4 sm:p-5 ${previa.ok ? "border-ok" : ""}`}>
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <Eye aria-hidden className="size-5" /> O que a IA vê agora
        </h2>
        <p className="mt-1 text-sm">{resumoQuandoMarca(config, c.ia.agendaDuracaoMin)}</p>
        <div className={`mt-3 rounded-xl border-2 p-3 text-sm ${previa.ok ? "border-ok bg-ok/10" : "border-linha bg-superficie-2"}`}>
          <p className="font-bold">{previa.ok ? "Próximos horários livres que ela pode oferecer" : "Ainda não está lendo a agenda"}</p>
          <p className="mt-1 whitespace-pre-line text-tinta-suave">{previa.ok ? previa.texto : previa.erro}</p>
        </div>
      </section>

      {/* 5. configurar */}
      <div>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-extrabold">
          <Settings2 aria-hidden className="size-5" /> Configurar
        </h2>
        <p className="mb-3 text-sm text-tinta-suave">
          Comece pelo <b>essencial</b> (horário e serviços). O resto é opcional e deixa a IA ainda mais certeira.
        </p>
        <div id="horario" className="scroll-mt-24">
          <Painel
            titulo="Horário da agenda (essencial)"
            descricao="Os dias e horas em que dá para marcar. A IA só oferece e marca horários dentro disso. Não muda o horário em que a IA responde (esse fica na aba Regras). Marque a pausa se fecha para o almoço."
            faixa={temHorario ? "verde" : "amarelo"}
          >
            {!temHorario && <p className="mb-2 text-sm text-tinta-suave">Ainda sem horário: enquanto isso, a IA usa segunda a sexta, das 8h às 18h.</p>}
            <EditorHorario inicial={horarios} salvar={acaoSalvarHorarioAgenda.bind(null, id)} />
          </Painel>
        </div>
        <div className="mt-4">
          <EditorAgenda
            inicial={config}
            salvar={acaoSalvarBaseAgenda.bind(null, id)}
            pedirOpcoes={PEDIR_AO_AGENDAR}
            combinados={COMBINADOS}
            duracaoPadrao={c.ia.agendaDuracaoMin}
            fuso={c.ia.agendaFuso}
            fusos={Object.entries(FUSOS_BR).map(([k, f]) => [k, f.nome])}
            hoje={hoje}
            linkGrupos={`/controle/grupos?cliente=${id}`}
          />
        </div>
      </div>

      {/* 6. conexão com o Google (recolhida) */}
      <details id="google" className="cartao scroll-mt-24 p-4 sm:p-5" open={google?.status === "revogado" || undefined}>
        <summary className="cursor-pointer text-lg font-extrabold">
          Conexão com o Google{" "}
          <span className="text-sm font-bold text-tinta-suave">
            {google?.status === "conectado" ? `· ${google.email}` : google?.status === "revogado" ? "· permissão cancelada" : c.ia.agendaCalendario ? "· jeito antigo" : "· não conectado"}
          </span>
        </summary>
        <div className="mt-3 space-y-3 text-sm">
          {!google ? (
            <p className="text-tinta-suave">
              O cliente ainda não conectou o Google dele. Só ele conecta, no painel dele, no menu <b>Agenda</b> (um clique: entra na conta Google e clica em Permitir).
            </p>
          ) : google.status === "revogado" ? (
            <p className="rounded-lg border border-atencao/40 bg-atencao/10 p-2">
              O cliente cancelou a permissão no Google ({google.email}). A IA não confirma horários até ele conectar de novo no painel dele (menu Agenda).
            </p>
          ) : (
            <>
              <p className="text-tinta-suave">
                ✓ Conectado e verificado como <b className="text-tinta">{google.email}</b> desde {google.conectadoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. A IA lê e marca os
                horários nesta conta.
              </p>
              {agendas?.ok ? (
                <Formulario acao={acaoEscolherAgendaCliente.bind(null, id)} textoBotao="Usar esta agenda" className="flex flex-wrap items-end gap-3">
                  <label className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
                    <span className="block font-bold">Qual agenda da conta a IA usa</span>
                    <select
                      name="calendario"
                      defaultValue={agendas.lista.find((a) => a.principal && google.calendario === "primary")?.id ?? google.calendario}
                      className="rounded-lg border border-linha bg-papel px-2.5 py-2"
                    >
                      {!agendas.lista.some((a) => a.id === google.calendario || (a.principal && google.calendario === "primary")) && <option value={google.calendario}>{google.calendario}</option>}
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
                agendas && <p className="text-falha">{agendas.erro}</p>
              )}
            </>
          )}
          {google && (
            <Formulario
              acao={acaoDesconectarGoogleCliente.bind(null, id)}
              textoBotao="Desconectar o Google do cliente"
              variante="secundario"
              className=""
              confirmar={`Desconectar o Google Agenda de ${c.nome}? A IA para de marcar na agenda dele até ele conectar de novo.`}
            />
          )}
          {/* jeito antigo (agenda compartilhada com o Google da SYN): só aparece para quem já usa */}
          {!google && c.ia.agendaCalendario && (
            <div className="rounded-xl border border-linha bg-superficie-2 p-3">
              <p className="mb-2 font-bold">Jeito antigo: agenda compartilhada com o Google da SYN ({syn?.email ?? "Google da SYN não conectado"})</p>
              <Formulario acao={acaoSalvarAgendaGoogle.bind(null, id)} textoBotao="Salvar ID" variante="secundario" className="flex flex-wrap items-end gap-3">
                <Campo rotulo="ID da agenda (vazio = parar de usar)" name="calendario" defaultValue={c.ia.agendaCalendario} className="min-w-0 flex-1 basis-72" />
                <input type="hidden" name="duracao" value={c.ia.agendaDuracaoMin} />
                <input type="hidden" name="fuso" value={c.ia.agendaFuso} />
              </Formulario>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
