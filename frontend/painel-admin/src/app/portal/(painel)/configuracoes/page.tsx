import Link from "next/link";
import { Bot, Clock, Crown, LogOut, MessageCircle, Smartphone } from "lucide-react";
import { CampoFoto } from "@/components/campo-foto";
import { Formulario } from "@/components/formulario";
import { Campo } from "@/components/ui";
import { db } from "@/db";
import { SENHA_MINIMA_CLIENTE } from "@/lib/cliente/auth";
import { configuracaoCliente, DIAS, NOMES_DIA, resumoHorarios } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { telefone } from "@/lib/formato";
import { sairDoPainelCliente } from "../../entrar/acoes";
import { EscolhaTema } from "../tema";
import { CabecalhoTela, IconeInstagram, IconeWhatsapp, LogoSyn } from "../ui";
import { acaoForaDoHorario, acaoHorarioCliente, acaoPerfilCliente, acaoSenhaCliente } from "./acoes";
import { Interruptor } from "./interruptor";
import { FalarComSyn } from "../suporte";

const ABAS: [string, string][] = [
  ["geral", "Geral"],
  ["integracoes", "Integrações"],
  ["ia", "IA"],
  ["notificacoes", "Notificações"],
  ["plano", "Plano"],
];
const botaoPequeno = "rounded-lg border border-linha-forte bg-superficie-2 px-3 py-1.5 text-xs font-medium text-tinta transition hover:border-[#3b82f6]";
const subcartao = "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-linha bg-superficie/80 p-4";

/** Configurações do cliente (layout SYN). */
export default async function ConfiguracoesCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const aba = ABAS.some(([k]) => k === sp.aba) ? (sp.aba as string) : "geral";
  const cfg = await configuracaoCliente(await db(), c.clinicaId);
  const horarios = resumoHorarios(cfg?.horarios);
  const iaLigada = cfg?.modo === "ia";

  return (
    <div>
      <CabecalhoTela titulo="Configurações" subtitulo="Personalize o sistema do seu jeito." />
      <nav aria-label="Partes das configurações" className="mb-5 flex flex-wrap gap-2">
        {ABAS.map(([k, nome]) => (
          <Link
            key={k}
            href={`/configuracoes?aba=${k}`}
            aria-current={aba === k ? "page" : undefined}
            className={`rounded-full border px-5 py-2 text-xs font-medium transition ${aba === k ? "border-[#3b82f6] bg-[#2563eb] text-white shadow-[0_6px_18px_-8px_rgb(37_99_235/0.9)]" : "border-linha bg-superficie text-tinta-media hover:text-tinta"}`}
          >
            {nome}
          </Link>
        ))}
      </nav>

      {aba === "geral" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="cartao p-4">
              <h2 className="mb-3 text-[14px] font-semibold text-tinta">Informações da Empresa</h2>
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
                  <p className="text-xs text-tinta-suave">{cfg?.nicho ? `Sua ${cfg.nicho.toLowerCase()} / empresa` : "Sua clínica / empresa"}</p>
                </div>
                <details className="relative">
                  <summary className={`${botaoPequeno} list-none`}>Alterar</summary>
                  <div className="syn-surgir absolute right-0 z-10 mt-2 w-72 space-y-3 rounded-xl border border-linha bg-superficie p-4 text-xs text-tinta-media shadow-2xl">
                    <p>A foto é a do WhatsApp conectado. Para mudar o nome ou os dados da empresa, peça para a SYN:</p>
                    <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero mudar os dados da empresa no painel.`}>Pedir alteração</FalarComSyn>
                  </div>
                </details>
              </div>
            </section>
            <section className="cartao p-4">
              <h2 className="mb-3 text-[14px] font-semibold text-tinta">Horário de Atendimento</h2>
              <div className={subcartao}>
                <Clock className="size-8 shrink-0 text-[#3b82f6]" strokeWidth={1.8} />
                <div className="min-w-0 flex-1 basis-24">
                  {horarios.length === 0 ? (
                    <p className="text-[14px] font-semibold text-tinta">Todos os dias, o dia todo</p>
                  ) : (
                    horarios.slice(0, 2).map((h) => (
                      <p key={h.dias} className="text-[14px] leading-tight text-tinta">
                        <span className="font-semibold">{h.dias}</span>
                        <br />
                        <span className="text-xs text-tinta-media">{h.horas}</span>
                      </p>
                    ))
                  )}
                </div>
                <a href="#editar-horario" className={botaoPequeno}>
                  Editar
                </a>
              </div>
            </section>
          </div>
          <section className="cartao p-4">
            <div className={`${subcartao} justify-between`}>
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">Responder fora do horário</p>
                <p className="mt-1 text-xs text-tinta-media">Ative para manter a IA respondendo mesmo fora do horário.</p>
              </div>
              <Interruptor ligado={!!cfg?.responderForaHorario} mudar={acaoForaDoHorario} rotulo="Responder fora do horário" />
            </div>
          </section>
          <section className="cartao p-4">
            <div className={`${subcartao} flex-wrap justify-between`}>
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">Tema do painel</p>
                <p className="mt-1 text-xs text-tinta-media">Escuro ou claro, como ficar melhor para os seus olhos. Vale para este aparelho.</p>
              </div>
              <EscolhaTema grande />
            </div>
          </section>

          <section id="editar-horario" className="cartao scroll-mt-6 p-5">
            <h2 className="mb-1 text-[14px] font-semibold text-tinta">Editar horário de atendimento</h2>
            <p className="mb-4 text-xs text-tinta-suave">Marque os dias em que a empresa atende e o horário. Nenhum dia marcado = atende o tempo todo.</p>
            <Formulario acao={acaoHorarioCliente} textoBotao="Salvar horário" className="space-y-2">
              {DIAS.map((d) => {
                const faixa = cfg?.horarios?.[d]?.[0];
                return (
                  <div key={d} className="grid grid-cols-[4rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-linha bg-superficie/60 px-3 py-2 sm:flex sm:gap-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-tinta sm:w-20">
                      <input type="checkbox" name={`${d}_aberto`} defaultChecked={!!faixa} className="size-4 accent-[#2563eb]" />
                      {NOMES_DIA[d]}
                    </label>
                    <input type="time" name={`${d}_de`} defaultValue={faixa?.[0] ?? "08:00"} aria-label={`${NOMES_DIA[d]}: abre`} className="min-w-0 rounded-lg border border-linha bg-papel px-2 py-1 text-sm text-tinta max-sm:text-center max-sm:[&::-webkit-calendar-picker-indicator]:hidden" />
                    <span className="text-xs text-tinta-suave">até</span>
                    <input type="time" name={`${d}_ate`} defaultValue={faixa?.[1] ?? "18:00"} aria-label={`${NOMES_DIA[d]}: fecha`} className="min-w-0 rounded-lg border border-linha bg-papel px-2 py-1 text-sm text-tinta max-sm:text-center max-sm:[&::-webkit-calendar-picker-indicator]:hidden" />
                  </div>
                );
              })}
            </Formulario>
          </section>

          {c.admin ? (
            <form action={sairDoPainelCliente} className="cartao p-5">
              <p className="mb-2 text-sm text-tinta-suave">Você está no modo administrador (login <b className="text-tinta">{c.email}</b>). Perfil e senha dele são cuidados no admin.</p>
              <button type="submit" className="inline-flex items-center gap-2 text-sm font-semibold text-vermelho-suave hover:underline">
                <LogOut className="size-4" /> Sair deste aparelho
              </button>
            </form>
          ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="cartao space-y-3 p-5">
              <h2 className="text-[14px] font-semibold text-tinta">Seu perfil</h2>
              <Formulario acao={acaoPerfilCliente} textoBotao="Salvar perfil">
                <CampoFoto nome={c.nome} fotoAtual={c.fotoUrl} />
                <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required maxLength={60} />
                <p className="text-xs text-tinta-suave">
                  E-mail de acesso: <b className="text-tinta">{c.email}</b>. Para trocar o e-mail, peça para a SYN.
                </p>
              </Formulario>
            </section>
            <section className="cartao space-y-3 p-5">
              <h2 className="text-[14px] font-semibold text-tinta">Trocar senha</h2>
              <Formulario acao={acaoSenhaCliente} textoBotao="Trocar senha" textoEnviando="Trocando…">
                <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
                <Campo rotulo="Nova senha" name="nova" type="password" autoComplete="new-password" minLength={SENHA_MINIMA_CLIENTE} required ajuda={`Mínimo ${SENHA_MINIMA_CLIENTE} caracteres.`} />
                <Campo rotulo="Repita a nova senha" name="repetir" type="password" autoComplete="new-password" required />
              </Formulario>
              <form action={sairDoPainelCliente} className="border-t border-linha pt-3">
                <button type="submit" className="inline-flex items-center gap-2 text-sm font-semibold text-vermelho-suave hover:underline">
                  <LogOut className="size-4" /> Sair deste aparelho
                </button>
              </form>
            </section>
          </div>
          )}
        </div>
      )}

      {aba === "integracoes" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="cartao p-4">
            <div className={subcartao}>
              <IconeWhatsapp className="size-12" />
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">WhatsApp</p>
                <p className="text-xs text-tinta-suave">{cfg?.whatsapp === "conectado" ? `Conectado${cfg.numero ? ` · ${telefone(cfg.numero)}` : ""}` : "Desconectado"}</p>
              </div>
              <Link href="/whatsapp" className={botaoPequeno}>
                {cfg?.whatsapp === "conectado" ? "Ver" : "Conectar"}
              </Link>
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

      {aba === "ia" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="cartao p-4">
            <div className={subcartao}>
              <Bot className="size-9 shrink-0 text-[#3b82f6]" />
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">{iaLigada ? "IA atendendo" : "IA desligada"}</p>
                <p className="text-xs text-tinta-suave">
                  {iaLigada ? `Responde ${cfg?.esperaSegundos ? `${cfg.esperaSegundos} segundos depois` : "assim que"} da última mensagem do cliente.` : "A SYN liga a IA para você."}
                </p>
              </div>
              <FalarComSyn mensagem={iaLigada ? `Olá! Sou da ${c.clinicaNome} e quero ajustar o jeito da nossa IA.` : `Olá! Sou da ${c.clinicaNome} e quero ligar a IA no nosso WhatsApp.`}>
                {iaLigada ? "Ajustar" : "Ligar a IA"}
              </FalarComSyn>
            </div>
          </section>
          <section className="cartao p-4">
            <div className={subcartao}>
              <MessageCircle className="size-9 shrink-0 text-[#3b82f6]" />
              <div className="min-w-0 flex-1 basis-44">
                <p className="text-[14px] font-semibold text-tinta">Follow-up com IA</p>
                <p className="text-xs text-tinta-suave">
                  {cfg?.followupLigado ? `Ligado: retoma a conversa depois de ${cfg.followupHoras} h sem resposta (até ${cfg.followupMax}x).` : "Desligado."} Mais detalhes em Automações IA.
                </p>
              </div>
              <Link href="/automacoes" className={botaoPequeno}>
                Ver
              </Link>
            </div>
          </section>
        </div>
      )}

      {aba === "notificacoes" && (
        <section className="cartao p-4">
          <div className={subcartao}>
            <Smartphone className="size-9 shrink-0 text-[#3b82f6]" />
            <div className="min-w-0 flex-1 basis-44">
              <p className="text-[14px] font-semibold text-tinta">Avisos para a sua equipe</p>
              <p className="text-xs text-tinta-suave">Quando um cliente pede para falar com uma pessoa, a SYN avisa a sua equipe no grupo combinado. Também dá para pausar a IA em qualquer conversa (Conversas → abrir a conversa → “Vou atender eu”).</p>
            </div>
            <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero mudar quem recebe os avisos do atendimento.`}>Mudar quem recebe</FalarComSyn>
          </div>
        </section>
      )}

      {aba === "plano" && (
        <section className="cartao p-4">
          <div className={subcartao}>
            <Crown className="size-9 shrink-0 text-[#f5b301]" />
            <div className="min-w-0 flex-1 basis-44">
              <p className="text-xs text-tinta-suave">Plano Atual</p>
              <p className="text-[18px] font-semibold text-tinta">{cfg?.plano?.trim() || "SYN"}</p>
              <p className="mt-1 text-xs text-tinta-suave">A mensalidade vence todo dia {cfg?.vencimentoDia ?? 10}.</p>
            </div>
            <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero falar sobre o nosso plano.`}>Mudar de plano</FalarComSyn>
          </div>
        </section>
      )}
    </div>
  );
}
