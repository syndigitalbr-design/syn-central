import Link from "next/link";
import type { ReactNode } from "react";
import { BellRing, Bot, CalendarCheck, Mic, Check, Clock, Crown, KeyRound, Lock, LogOut, MoonStar, Repeat, Timer, UtensilsCrossed } from "lucide-react";
import { CampoFoto } from "@/components/campo-foto";
import { Formulario } from "@/components/formulario";
import { Campo } from "@/components/ui";
import { db } from "@/db";
import { configuracaoCliente, DIAS, NOMES_DIA, resumoHorarios } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FOLLOWUP_MAX } from "@/lib/ia-followup";
import { telefone } from "@/lib/formato";
import { conexaoCliente } from "@/lib/integracoes/google";
import { sairDoPainelCliente } from "../../entrar/acoes";
import { EscolhaTema } from "../tema";
import { CabecalhoTela, IconeInstagram, IconeWhatsapp, LogoSyn } from "../ui";
import { acaoAgenda, acaoAudioCliente, acaoDesconectarGoogle, acaoEspera, acaoFollowup, acaoFollowupLigado, acaoForaDoHorario, acaoHorarioCliente, acaoLigarIa, acaoPerfilCliente } from "./acoes";
import { Interruptor } from "./interruptor";
import { FalarComSyn } from "../suporte";
import { textoLimites } from "@/lib/audio-ia";
import { CONVITE, NOME_PAINEL, NOME_PLANO, nivelDoPlano, PLANO_MINIMO, temAcesso, type RecursoPainel } from "@/lib/cliente/planos";

const ABAS: [string, string][] = [
  ["ia", "IA e atendimento"],
  ["geral", "Empresa e perfil"],
  ["integracoes", "WhatsApp e canais"],
  ["notificacoes", "Avisos"],
  ["plano", "Plano"],
];
const HORAS = [1, 2, 3, 6, 12, 24, 48, 72];
const ESPERAS: [number, string][] = [
  [0, "Na hora"],
  [5, "5 segundos"],
  [10, "10 segundos"],
  [15, "15 segundos"],
  [30, "30 segundos"],
  [60, "1 minuto"],
  [120, "2 minutos"],
];
const botaoPequeno = "rounded-lg border border-linha-forte bg-superficie-2 px-3 py-1.5 text-xs font-medium text-tinta transition hover:border-azul";
const subcartao = "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-linha bg-superficie/80 p-4";
const seletor = "rounded-lg border border-linha bg-papel px-2.5 py-1.5 text-sm text-tinta";

/** Uma linha de ajuste: ícone, nome, explicação curta e o controle à direita. */
function Ajuste({ Icone, cor, titulo, texto, children, embaixo }: { Icone: typeof Bot; cor: string; titulo: string; texto: ReactNode; children?: ReactNode; embaixo?: ReactNode }) {
  return (
    <section className="cartao p-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${cor}`}>
          <Icone className="size-5" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-[15px] font-semibold text-tinta">{titulo}</p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-tinta-suave">{texto}</p>
        </div>
        {children}
      </div>
      {embaixo && <div className="mt-3 border-t border-linha pt-3">{embaixo}</div>}
    </section>
  );
}

/**
 * CONFIGURAÇÕES do cliente (reorganizada em 28/11/2026): tudo o que se liga e desliga fica aqui.
 * "IA e atendimento" (IA, agenda, follow-up, espera, horário, fora do horário), "Empresa e perfil"
 * (dados, foto e nome, tema; a senha só a SYN troca), "WhatsApp e canais", "Avisos" e "Plano".
 */
export default async function ConfiguracoesCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const aba = ABAS.some(([k]) => k === sp.aba) ? (sp.aba as string) : "ia";
  const cfg = await configuracaoCliente(await db(), c.clinicaId);
  const { lerConfigReservas, resumoDiasReserva } = await import("@/lib/reservas");
  const reservas = await lerConfigReservas(await db(), c.clinicaId);
  const { semAgenda } = reservas;
  const horarios = resumoHorarios(cfg?.horarios);
  const iaLigada = cfg?.modo === "ia";
  const whatsOk = cfg?.whatsapp === "conectado";
  const google = aba === "integracoes" ? await conexaoCliente(await db(), c.clinicaId) : null;
  const comFollowup = temAcesso(cfg?.plano, "followup");
  const nivel = nivelDoPlano(cfg?.plano);
  const recursos: RecursoPainel[] = ["relatorioCompleto", "bi", "crm", "followup"];

  return (
    <div>
      <CabecalhoTela titulo="Configurações" subtitulo="Tudo o que você liga, desliga e ajusta fica aqui." />
      {/* 09/12/2026 (pedido do Matheus): sair da conta logo na primeira tela, em qualquer aba */}
      <form action={sairDoPainelCliente} className="cartao mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="min-w-0 text-[13px] text-tinta-media">
          Você entrou como <b className="text-tinta">{c.admin ? `administrador (${c.email})` : `${c.nome} · ${c.email}`}</b>
        </p>
        <button type="submit" className="inline-flex items-center gap-2 rounded-full border border-linha px-4 py-1.5 text-sm font-semibold text-vermelho-suave hover:bg-vermelho-suave/10">
          <LogOut className="size-4" /> Sair da conta
        </button>
      </form>
      <nav aria-label="Partes das configurações" className="mb-5 flex flex-wrap gap-2">
        {ABAS.map(([k, nome]) => (
          <Link
            key={k}
            href={`/configuracoes?aba=${k}`}
            aria-current={aba === k ? "page" : undefined}
            className={`rounded-full border px-5 py-2 text-xs font-medium transition ${aba === k ? "border-azul bg-marca text-white " : "border-linha bg-superficie text-tinta-media hover:text-tinta"}`}
          >
            {nome}
          </Link>
        ))}
      </nav>

      {aba === "ia" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Ajuste
            Icone={Bot}
            cor={iaLigada ? "bg-[#2f7d57]/15 text-[#2f7d57]" : "bg-[#b4403a]/15 text-[#b4403a]"}
            titulo={iaLigada ? "A IA está atendendo" : "A IA está desligada"}
            texto={
              <>
                {iaLigada ? "Ela responde sozinha as mensagens do seu WhatsApp." : "Ligada, ela responde sozinha as mensagens do seu WhatsApp."}
                {!whatsOk && (
                  <>
                    {" "}
                    <Link href="/whatsapp" className="font-semibold text-azul underline">
                      Conecte o WhatsApp
                    </Link>{" "}
                    para ela poder responder.
                  </>
                )}
              </>
            }
          >
            <Interruptor ligado={iaLigada} mudar={acaoLigarIa} rotulo="IA atendendo" />
          </Ajuste>

          {!semAgenda && (
          <Ajuste
            Icone={CalendarCheck}
            cor="bg-superficie-2 text-tinta-media"
            titulo="Combinar horários com o cliente"
            texto="Ligado, a IA combina o dia e a hora na conversa e registra no CRM e nos relatórios. Com o Google Agenda conectado (em WhatsApp e canais), ela só oferece horários livres e já marca na agenda. Desligado, passa o pedido para a equipe."
          >
            <Interruptor ligado={!!cfg?.agendaLigada} mudar={acaoAgenda} rotulo="Combinar horários com o cliente" />
          </Ajuste>
          )}

          <Ajuste
            Icone={Mic}
            cor="bg-superficie-2 text-tinta-media"
            titulo="Ouvir áudios"
            texto={`Ligado, a IA escuta os áudios que os seus clientes mandam e responde normalmente. ${textoLimites(nivel)}`}
          >
            {nivel === "start" ? (
              <span className="text-xs text-tinta-suave">Disponível a partir do plano SYN PRO.</span>
            ) : (
              <Interruptor ligado={!!cfg?.audioLigado} mudar={acaoAudioCliente} rotulo="Ouvir áudios" />
            )}
          </Ajuste>

          {comFollowup ? (
          <Ajuste
            Icone={Repeat}
            cor="bg-superficie-2 text-tinta-media"
            titulo="Follow-up (retomar a conversa)"
            texto="Se o cliente parar de responder, a IA manda uma mensagem curta retomando a conversa."
            embaixo={
              <Formulario acao={acaoFollowup} textoBotao="Salvar" variante="secundario" className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-tinta-suave">
                  Depois de
                  <select name="horas" defaultValue={String(cfg?.followupHoras ?? 24)} className={`${seletor} mt-1 block`}>
                    {(HORAS.includes(cfg?.followupHoras ?? 24) ? HORAS : [...HORAS, cfg?.followupHoras ?? 24].sort((a, b) => a - b)).map((h) => (
                      <option key={h} value={h}>
                        {h} {h === 1 ? "hora" : "horas"} sem resposta
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-tinta-suave">
                  No máximo
                  <select name="maximo" defaultValue={String(cfg?.followupMax ?? 1)} className={`${seletor} mt-1 block`}>
                    {Array.from({ length: FOLLOWUP_MAX }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "vez" : "vezes"}
                      </option>
                    ))}
                  </select>
                </label>
              </Formulario>
            }
          >
            <Interruptor ligado={!!cfg?.followupLigado} mudar={acaoFollowupLigado} rotulo="Follow-up" />
          </Ajuste>
          ) : (
            // follow-up é do ELITE (28/11/2026): aparece, com cadeado e o convite para mudar de plano
            <Ajuste
              Icone={Repeat}
              cor="bg-superficie-2 text-tinta-media"
              titulo="Follow-up (retomar a conversa)"
              texto={
                <>
                  <span className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-[#a9701f]/15 px-2 py-0.5 text-[11px] font-semibold text-laranja-suave">
                    <Lock className="size-3" /> Disponível no plano {NOME_PLANO[PLANO_MINIMO.followup]}
                  </span>
                  {CONVITE.followup.texto}
                </>
              }
            >
              <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero mudar para o plano ${NOME_PLANO[PLANO_MINIMO.followup]} para ter o follow-up automático.`}>
                Quero o {NOME_PLANO[PLANO_MINIMO.followup]}
              </FalarComSyn>
            </Ajuste>
          )}

          <Ajuste
            Icone={Timer}
            cor="bg-superficie-2 text-tinta-media"
            titulo="Tempo para responder"
            texto="Quanto a IA espera o cliente terminar de escrever antes de responder (quem manda várias mensagens seguidas recebe uma resposta só)."
            embaixo={
              <Formulario acao={acaoEspera} textoBotao="Salvar" variante="secundario" className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-tinta-suave">
                  Responder
                  <select name="segundos" defaultValue={String(cfg?.esperaSegundos ?? 0)} className={`${seletor} mt-1 block`}>
                    {(ESPERAS.some(([s]) => s === (cfg?.esperaSegundos ?? 0)) ? ESPERAS : [...ESPERAS, [cfg?.esperaSegundos ?? 0, `${cfg?.esperaSegundos} segundos`] as [number, string]].sort((a, b) => a[0] - b[0])).map(
                      ([s, nome]) => (
                        <option key={s} value={s}>
                          {nome}
                          {s ? " depois" : ""}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </Formulario>
            }
          />

          <Ajuste
            Icone={Clock}
            cor="bg-superficie-2 text-tinta-media"
            titulo="Horário de atendimento"
            texto={horarios.length === 0 ? "Todos os dias, o dia todo." : horarios.map((h) => `${h.dias}: ${h.horas}`).join(" · ")}
            embaixo={
              <details>
                <summary className="cursor-pointer text-[13px] font-semibold text-azul">Editar o horário</summary>
                <p className="mt-2 mb-3 text-xs text-tinta-suave">Marque os dias em que a empresa atende e o horário. Nenhum dia marcado = atende o tempo todo.</p>
                <Formulario acao={acaoHorarioCliente} textoBotao="Salvar horário" className="space-y-2">
                  {DIAS.map((d) => {
                    const faixa = cfg?.horarios?.[d]?.[0];
                    return (
                      <div key={d} className="grid grid-cols-[4rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-linha bg-superficie/60 px-3 py-2 sm:flex sm:gap-3">
                        <label className="flex items-center gap-2 text-sm font-semibold text-tinta sm:w-20">
                          <input type="checkbox" name={`${d}_aberto`} defaultChecked={!!faixa} className="size-4 accent-azul" />
                          {NOMES_DIA[d]}
                        </label>
                        <input type="time" name={`${d}_de`} defaultValue={faixa?.[0] ?? "08:00"} aria-label={`${NOMES_DIA[d]}: abre`} className="min-w-0 rounded-lg border border-linha bg-papel px-2 py-1 text-sm text-tinta max-sm:text-center max-sm:[&::-webkit-calendar-picker-indicator]:hidden" />
                        <span className="text-xs text-tinta-suave">até</span>
                        <input type="time" name={`${d}_ate`} defaultValue={faixa?.[1] ?? "18:00"} aria-label={`${NOMES_DIA[d]}: fecha`} className="min-w-0 rounded-lg border border-linha bg-papel px-2 py-1 text-sm text-tinta max-sm:text-center max-sm:[&::-webkit-calendar-picker-indicator]:hidden" />
                      </div>
                    );
                  })}
                </Formulario>
              </details>
            }
          />

          {/* 23/12/2026 (Matheus): os horários de reserva são os mesmos do admin (um registro só) */}
          {reservas.ligado && (
            <Ajuste
              Icone={UtensilsCrossed}
              cor="bg-superficie-2 text-tinta-media"
              titulo="Dias e horários que aceitam reserva"
              texto={`${resumoDiasReserva(reservas)}. A IA reserva sozinha até ${reservas.maxPorReserva} pessoas.`}
              embaixo={
                <Link href="/reservas#configuracao" className="text-[13px] font-semibold text-azul underline">
                  Mudar dias, horários, limites e lembrete
                </Link>
              }
            />
          )}

          <Ajuste
            Icone={MoonStar}
            cor="bg-superficie-2 text-tinta-media"
            titulo="Responder fora do horário"
            texto="Ligado, a IA continua respondendo à noite, nos fins de semana e nos dias fechados."
          >
            <Interruptor ligado={!!cfg?.responderForaHorario} mudar={acaoForaDoHorario} rotulo="Responder fora do horário" />
          </Ajuste>

          <p className="text-xs text-tinta-suave xl:col-span-2">
            Quer mudar o jeito de a IA falar ou o que ela sabe sobre a empresa?{" "}
            <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero ajustar o jeito da nossa IA.`} className="inline-flex items-center gap-1 font-semibold text-azul underline">
              Fale com a SYN
            </FalarComSyn>
          </p>
        </div>
      )}

      {aba === "geral" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="cartao p-4">
            <h2 className="mb-3 text-[14px] font-semibold text-tinta">Informações da empresa</h2>
            <div className={subcartao}>
              <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-linha bg-papel">
                {cfg?.foto ? (
                  // eslint-disable-next-line @next/next/no-img-element -- foto do WhatsApp da empresa
                  <img src={cfg.foto} alt="" className="size-full object-cover" />
                ) : (
                  <LogoSyn tamanho="text-[14px]" />
                )}
              </span>
              <div className="min-w-0 flex-1 basis-24">
                <p className="truncate text-[14px] font-semibold text-tinta">{cfg?.nome ?? c.clinicaNome}</p>
                <p className="text-xs text-tinta-suave">A foto é a do WhatsApp conectado.</p>
              </div>
              <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero mudar os dados da empresa no painel.`} className={`${botaoPequeno} inline-flex items-center gap-1.5`}>
                Pedir alteração
              </FalarComSyn>
            </div>
          </section>

          <section className="cartao p-4">
            <h2 className="mb-3 text-[14px] font-semibold text-tinta">Tema do painel</h2>
            <div className={`${subcartao} justify-between`}>
              <p className="min-w-0 flex-1 basis-44 text-xs text-tinta-media">Claro (padrão) ou escuro, como ficar melhor para os seus olhos. Vale para este aparelho.</p>
              <EscolhaTema grande />
            </div>
          </section>

          {c.admin ? (
            <form action={sairDoPainelCliente} className="cartao p-5 lg:col-span-2">
              <p className="mb-2 text-sm text-tinta-suave">
                Você está no modo administrador (login <b className="text-tinta">{c.email}</b>). Perfil e senha dele são cuidados no admin.
              </p>
              <button type="submit" className="inline-flex items-center gap-2 text-sm font-semibold text-vermelho-suave hover:underline">
                <LogOut className="size-4" /> Sair deste aparelho
              </button>
            </form>
          ) : (
            <>
              <section className="cartao space-y-3 p-5">
                <h2 className="text-[14px] font-semibold text-tinta">Seu perfil</h2>
                <Formulario acao={acaoPerfilCliente} textoBotao="Salvar perfil">
                  <CampoFoto nome={c.nome} fotoAtual={c.fotoUrl} />
                  <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required maxLength={60} />
                </Formulario>
              </section>
              <section className="cartao flex flex-col gap-3 p-5">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-tinta">
                  <KeyRound className="size-4 text-azul" /> E-mail e senha
                </h2>
                <p className="text-[13px] text-tinta-media">
                  Você entra com <b className="text-tinta">{c.email}</b>. Para trocar o e-mail ou a senha, fale com a SYN: a gente troca para você na hora.
                </p>
                <div>
                  <FalarComSyn mensagem={`Olá! Sou ${c.nome}, da ${c.clinicaNome}, e quero trocar a minha senha do painel.`}>Pedir troca de senha</FalarComSyn>
                </div>
                <form action={sairDoPainelCliente} className="mt-auto border-t border-linha pt-3">
                  <button type="submit" className="inline-flex items-center gap-2 text-sm font-semibold text-vermelho-suave hover:underline">
                    <LogOut className="size-4" /> Sair deste aparelho
                  </button>
                </form>
              </section>
            </>
          )}
        </div>
      )}

      {aba === "integracoes" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {sp.google === "ok" && (
            <p role="status" className="rounded-xl border border-ok/40 bg-ok/10 p-3 text-sm text-tinta lg:col-span-2">
              Google Agenda conectado. A IA já usa a sua agenda para oferecer e marcar horários.
            </p>
          )}
          {sp.google === "erro" && (
            <p role="alert" className="rounded-xl border border-falha/40 bg-falha/10 p-3 text-sm text-tinta lg:col-span-2">
              Não deu para conectar o Google Agenda. {typeof sp.motivo === "string" ? sp.motivo.slice(0, 200) : ""}
            </p>
          )}
          <section className="cartao p-4">
            <div className={subcartao}>
              <IconeWhatsapp className="size-12" />
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">WhatsApp</p>
                <p className={`text-xs font-semibold ${whatsOk ? "text-[#2f7d57]" : "text-[#b4403a]"}`}>{whatsOk ? `Conectado${cfg?.numero ? ` · ${telefone(cfg.numero)}` : ""}` : "Desconectado"}</p>
              </div>
              <Link href="/whatsapp" className={botaoPequeno}>
                {whatsOk ? "Ver" : "Conectar"}
              </Link>
            </div>
          </section>
          <section className="cartao p-4">
            <div className={subcartao}>
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-superficie-2 text-azul">
                <CalendarCheck className="size-6" />
              </span>
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">Google Agenda</p>
                <p className={`text-xs ${google?.status === "conectado" ? "font-semibold text-[#2f7d57]" : "font-semibold text-[#b4403a]"}`}>
                  {!google
                    ? "Não conectado. A IA marca os horários direto na sua agenda."
                    : google.status === "revogado"
                      ? "A permissão foi cancelada no Google. Conecte de novo."
                      : `Conectado como ${google.email}`}
                </p>
              </div>
              {google?.status === "conectado" ? (
                <Formulario
                  acao={acaoDesconectarGoogle}
                  textoBotao="Desconectar"
                  textoEnviando="Desconectando…"
                  variante="secundario"
                  className=""
                  confirmar="A IA vai parar de marcar na sua agenda. Desconectar?"
                />
              ) : c.admin ? (
                // modo admin (04/12/2026): só o cliente conecta a conta Google dele
                <span className="text-[12.5px] text-tinta-suave">O cliente conecta com a conta Google dele</span>
              ) : (
                // link comum (não <Link>): a rota manda para o Google, fora do painel
                <a href="/api/portal/google/conectar" className={botaoPequeno}>
                  Conectar Google Agenda
                </a>
              )}
            </div>
          </section>
          <section className="cartao p-4">
            <div className={subcartao}>
              <IconeInstagram className="size-12" />
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">Instagram</p>
                <p className="text-xs text-tinta-suave">Em breve: a IA respondendo também as mensagens do Instagram.</p>
              </div>
            </div>
          </section>
        </div>
      )}

      {aba === "notificacoes" && (
        <Ajuste
          Icone={BellRing}
          cor="bg-superficie-2 text-tinta-media"
          titulo="Avisos para a sua equipe"
          texto="Quando um cliente pede para falar com uma pessoa, a SYN avisa a sua equipe no grupo combinado. Para pausar a IA numa conversa: Conversas → abrir a conversa → “Vou atender eu”."
        >
          <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero mudar quem recebe os avisos do atendimento.`}>Mudar quem recebe</FalarComSyn>
        </Ajuste>
      )}

      {aba === "plano" && (
        <section className="cartao p-4">
          <div className={subcartao}>
            <Crown className="size-9 shrink-0 text-[#a9701f]" />
            <div className="min-w-0 flex-1 basis-44">
              <p className="text-xs text-tinta-suave">Plano Atual</p>
              <p className="text-[18px] font-semibold text-tinta">{cfg?.plano?.trim() || "SYN"}</p>
              {cfg?.plano?.trim() && <p className="text-[13px] text-tinta-media">{NOME_PAINEL[nivel]}</p>}
              <p className="mt-1 text-xs text-tinta-suave">A mensalidade vence todo dia {cfg?.vencimentoDia ?? 10}.</p>
            </div>
            <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero falar sobre o nosso plano.`}>Mudar de plano</FalarComSyn>
          </div>
          {/* o que o plano libera no painel (e o que fica com cadeado) */}
          <ul className="mt-3 grid gap-2 sm:grid-cols-3">
            {recursos.map((r) => {
              const tem = temAcesso(cfg?.plano, r);
              return (
                <li key={r} className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[13px] ${tem ? "border-linha text-tinta" : "border-dashed border-linha text-tinta-suave"}`}>
                  {tem ? <Check className="mt-0.5 size-4 shrink-0 text-[#2f7d57]" strokeWidth={2.6} /> : <Lock className="mt-0.5 size-4 shrink-0 text-laranja-suave" />}
                  <span>
                    {CONVITE[r].titulo}
                    {!tem && <span className="block text-[11.5px]">no plano {NOME_PLANO[PLANO_MINIMO[r]]}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
