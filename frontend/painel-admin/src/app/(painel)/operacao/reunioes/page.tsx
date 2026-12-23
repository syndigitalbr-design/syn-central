import Link from "next/link";
import { asc, notInArray } from "drizzle-orm";
import { admins } from "@/db/schema";
import { adminOnline } from "@/lib/auth/presenca";
import { ChamarSocio } from "./chamar";
import { CalendarCheck, Video } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { crmContatos } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { listarReunioes } from "@/lib/crm-google";
import { contaGoogle } from "@/lib/integracoes/google";
import { AbasOperacao } from "../abas";
import { acaoCancelarReuniao, acaoChamarParaReuniao, acaoCriarReuniao, acaoDuracaoReuniao, acaoRegistrarReuniao } from "../acoes";
import { duracaoMin, historicoReunioes, horasEmTexto, totaisDeHoras } from "@/lib/reunioes";
import { comContagem, lerContagens, type ContagemMeet } from "@/lib/reunioes-meet";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { MensagemPronta } from "../mensagens";

const campo = "w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";
const quando = (d: Date, semHorario = false) =>
  semHorario
    ? `${d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" })} · sem horário`
    : d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const mesAno = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
/** De onde veio a duração, quando foi o Google Meet que contou. */
const contada = (c: ContagemMeet | undefined) =>
  !c || c.manual
    ? ""
    : c.ninguem
      ? " · ninguém entrou na sala: não conta"
      : c.andamento && c.entrou
        ? ` · contando desde ${hora(c.entrou)}`
        : c.entrou && c.saiu
          ? ` · contada pelo Meet: ${hora(c.entrou)} às ${hora(c.saiu)}`
          : "";
const DURACOES = [15, 30, 45, 60, 90, 120, 180, 240];

/**
 * Operação → Reuniões (etapa 10): cria reunião no Google Meet, na hora ou agendada. A sala sai no
 * Google de quem criou; o evento vai para o Google Agenda da SYN com os convidados.
 */
export default async function Reunioes() {
  const admin = await exigirAdmin();
  const banco = await db();
  const agora = new Date();
  const [meuGoogle, googleSyn, leads, lista, pessoas, historico] = await Promise.all([
    contaGoogle(banco, admin.id),
    contaGoogle(banco, "syn"),
    banco.select({ id: crmContatos.id, empresa: crmContatos.empresa }).from(crmContatos).where(notInArray(crmContatos.etapa, ["perdido"])).orderBy(asc(crmContatos.empresa)),
    listarReunioes(banco, agora),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
    historicoReunioes(banco, agora),
  ]);
  // horas contadas pelo Google Meet (23/12/2026): do momento em que a equipe entrou até sair
  const contagens = await lerContagens(banco, [...new Set([...historico, ...lista.proximas].map((h) => h.t.id))]);
  const valendo = (t: (typeof historico)[number]["t"]) => comContagem(t, contagens.get(t.id), agora);
  const rolando = [...contagens.values()].some((c) => c.andamento);
  const tot = totaisDeHoras(historico.filter((h) => !contagens.get(h.t.id)?.ninguem).map((h) => valendo(h.t)), agora);
  // histórico agrupado por mês
  const porMes = new Map<string, typeof historico>();
  for (const h of historico) {
    const k = mesAno(h.t.inicio);
    porMes.set(k, [...(porMes.get(k) ?? []), h]);
  }
  // para o "Chamar sócio": a equipe menos eu, com quem está com o painel aberto agora
  const equipe = pessoas.filter((p) => p.id !== admin.id).map((p) => ({ id: p.id, nome: p.nome.trim().split(/\s+/)[0], online: adminOnline(p.id) }));

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Reuniões no Google Meet: a sala sai no seu Google (você é o anfitrião) e a reunião vai para a agenda da SYN, com convite por e-mail para os convidados." />
      <AbasOperacao atual="/operacao/reunioes" />
      <AtualizarSozinho segundos={rolando ? 20 : 60} />
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-sm">
          <span className={`rounded-full border-2 px-3 py-1 font-bold ${meuGoogle ? "border-ok" : "border-atencao"}`}>
            <Video aria-hidden className="mr-1 inline size-4" />
            Seu Google: {meuGoogle ? meuGoogle.email : <Link href="/configuracoes?aba=perfil" className="underline">conectar (Configurações → Perfil)</Link>}
          </span>
          <span className={`rounded-full border-2 px-3 py-1 font-bold ${googleSyn ? "border-ok" : "border-atencao"}`}>
            <CalendarCheck aria-hidden className="mr-1 inline size-4" />
            Agenda da SYN: {googleSyn ? googleSyn.email : <Link href="/configuracoes?aba=apis" className="underline">conectar (Configurações → APIs)</Link>}
          </span>
        </div>

        {/* horas em reunião (03/12/2026) */}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["Reuniões no mês", String(tot.nMes)],
              ["Horas no mês", horasEmTexto(tot.mes)],
              ["Horas no mês passado", horasEmTexto(tot.mesPassado)],
              ["Horas desde sempre", `${horasEmTexto(tot.total)} · ${tot.n} ${tot.n === 1 ? "reunião" : "reuniões"}`],
            ] as const
          ).map(([nome, valor]) => (
            <li key={nome} className="cartao p-3">
              <span className="block text-xs font-bold text-tinta-suave">{nome}</span>
              <span className="block font-titulo text-2xl font-extrabold tabular-nums">{valor}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-tinta-suave">
          As horas das reuniões criadas aqui são contadas sozinhas: começam quando alguém da equipe entra na sala do Google Meet e param quando todos da equipe saem. Se você mudar a duração à mão, vale a sua.
        </p>

        <Painel faixa="verde" titulo="Nova reunião">
          <Formulario
            acao={acaoCriarReuniao}
            textoBotao="Criar reunião"
            textoEnviando="Criando a sala…"
            className="space-y-3 [&:has(input[value=agendar]:checked)_.so-agendar]:block"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold">
                Nome da reunião
                <input name="titulo" required maxLength={200} className={campo} placeholder="Ex.: Apresentação SYN para a Clínica Alfa" />
              </label>
              <label className="block text-sm font-bold">
                Lead (opcional)
                <select name="lead" defaultValue="" className={campo}>
                  <option value="">Nenhum</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.empresa}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-full border-2 border-linha px-3 py-1.5 text-sm font-bold has-[:checked]:border-contorno has-[:checked]:bg-acao has-[:checked]:text-acao-texto">
                <input type="radio" name="quando_tipo" value="agora" defaultChecked className="sr-only" /> Na hora
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-full border-2 border-linha px-3 py-1.5 text-sm font-bold has-[:checked]:border-contorno has-[:checked]:bg-acao has-[:checked]:text-acao-texto">
                <input type="radio" name="quando_tipo" value="agendar" className="sr-only" /> Agendar
              </label>
              <label className="so-agendar hidden text-sm font-bold">
                Dia e hora
                <input type="datetime-local" name="quando" className={campo} />
              </label>
              <label className="text-sm font-bold">
                Duração
                <select name="duracao" defaultValue="30" className={campo}>
                  {[15, 30, 45, 60, 90, 120].map((m) => (
                    <option key={m} value={m}>
                      {m < 60 ? `${m} min` : `${m / 60} h`.replace(".5", ",5")}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-sm font-bold">
              Convidados (e-mails, separados por vírgula ou um por linha)
              <textarea name="convidados" rows={2} className={campo} placeholder="dono@clinicaalfa.com.br, breno@…" />
            </label>
            <label className="block text-sm font-bold">
              Pauta (opcional, vai no convite)
              <textarea name="pauta" rows={2} maxLength={2000} className={campo} />
            </label>
            <p className="text-xs text-tinta-suave">
              Quem pede para entrar na reunião é aceito pelo anfitrião (quem criou) dentro do próprio Meet. O Google manda o convite e o lembrete por e-mail.
            </p>
          </Formulario>
        </Painel>

        <Painel titulo={`Próximas reuniões (${lista.proximas.length})`}>
          {lista.proximas.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhuma reunião marcada.</p>
          ) : (
            <ul className="divide-y-2 divide-dashed divide-linha">
              {lista.proximas.map(({ t, empresa }) => {
                const link = t.localOuLink && /^https?:\/\//.test(t.localOuLink) ? t.localOuLink : null;
                const c = contagens.get(t.id);
                const acontecendo = c?.andamento || (!c?.saiu && t.inicio <= agora && (t.fim ?? t.inicio) >= agora);
                return (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="font-bold">
                        {t.titulo}
                        {acontecendo && <span className="ml-2 rounded-full bg-falha px-2 text-xs text-white">agora</span>}
                      </p>
                      <p className="text-xs text-tinta-suave">
                        {quando(t.inicio, t.semHorario)}
                        {` · ${horasEmTexto(duracaoMin(valendo(t)))}`}
                        {contada(c)}
                        {empresa ? ` · ${empresa}` : ""}
                        {t.googleEventoId ? " · no Google Agenda" : ""}
                      </p>
                    </div>
                    {link && (
                      <>
                        <a href={link} target="_blank" rel="noreferrer" className="botao botao-primario px-3 py-1 text-xs">
                          Entrar ↗
                        </a>
                        <MensagemPronta canal="" texto={link} pequeno />
                        <ChamarSocio tarefaId={t.id} equipe={equipe} chamar={acaoChamarParaReuniao} />
                      </>
                    )}
                    <Formulario
                      acao={acaoCancelarReuniao.bind(null, t.id)}
                      textoBotao="Cancelar reunião"
                      textoEnviando="Cancelando…"
                      variante="discreto"
                      className="[&_button]:px-2.5 [&_button]:py-1 [&_button]:text-xs"
                      confirmar={`Cancelar a reunião "${t.titulo}"? Ela sai da agenda do painel e do Google Agenda da SYN, e os convidados recebem o aviso de cancelamento.`}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Painel>

        <div className="flex flex-wrap gap-2">
          <a href="https://meet.google.com" target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1.5 text-sm">
            Abrir o Google Meet ↗
          </a>
          <a href="https://calendar.google.com" target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1.5 text-sm">
            Abrir o Google Agenda ↗
          </a>
        </div>

        {/* registrar reunião sem Meet: já aconteceu, ou sem horário específico (03/12/2026) */}
        <Painel titulo="Registrar uma reunião (sem criar sala no Meet)">
          <p className="mb-3 text-sm text-tinta-suave">
            Para anotar uma reunião que já aconteceu (presencial, por ligação, em outro app) ou marcar uma sem horário certo. Deixe a hora em branco para valer só o dia.
          </p>
          <Formulario acao={acaoRegistrarReuniao} textoBotao="Registrar reunião" textoEnviando="Registrando…" className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold">
                Nome da reunião
                <input name="titulo" required maxLength={200} className={campo} placeholder="Ex.: Café com a Clínica Beta" />
              </label>
              <label className="block text-sm font-bold">
                Lead (opcional)
                <select name="lead" defaultValue="" className={campo}>
                  <option value="">Nenhum</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.empresa}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="block text-sm font-bold">
                Dia
                <input type="date" name="dia" required className={campo} />
              </label>
              <label className="block text-sm font-bold">
                Hora (opcional)
                <input type="time" name="hora" className={campo} />
              </label>
              <label className="block text-sm font-bold">
                Durou / vai durar
                <select name="duracao" defaultValue="60" className={campo}>
                  {DURACOES.map((m) => (
                    <option key={m} value={m}>
                      {horasEmTexto(m)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-bold">
                Onde (opcional)
                <input name="local" maxLength={300} className={campo} placeholder="Ex.: na clínica" />
              </label>
            </div>
          </Formulario>
        </Painel>

        {/* histórico de todas, por mês, com a duração de cada uma */}
        {historico.length > 0 && (
          <Painel titulo={`Histórico de reuniões (${historico.length})`}>
            <div className="space-y-3">
              {[...porMes.entries()].map(([mes, itens], i) => (
                <details key={mes} open={i === 0} className="rounded-xl border-2 border-linha p-3">
                  <summary className="cursor-pointer font-bold">
                    {mes}{" "}
                    <span className="font-normal normal-case text-tinta-suave">
                      · {itens.length} {itens.length === 1 ? "reunião" : "reuniões"} · {horasEmTexto(itens.reduce((a, h) => a + duracaoMin(valendo(h.t)), 0))}
                    </span>
                  </summary>
                  <ul className="mt-2 divide-y-2 divide-dashed divide-linha text-sm">
                    {itens.map(({ t, empresa }) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                        <span className="min-w-0 flex-1 basis-56">
                          <b>{t.titulo}</b>
                          <span className="block text-xs text-tinta-suave">
                            {quando(t.inicio, t.semHorario)}
                            {empresa ? ` · ${empresa}` : ""}
                            {t.localOuLink && !/^https?:/.test(t.localOuLink) ? ` · ${t.localOuLink}` : ""}
                            {contada(contagens.get(t.id))}
                          </span>
                        </span>
                        <Formulario
                          acao={acaoDuracaoReuniao.bind(null, t.id)}
                          textoBotao="Salvar"
                          textoEnviando="…"
                          variante="discreto"
                          className="flex items-center gap-1 [&_button]:px-2 [&_button]:py-0.5 [&_button]:text-xs"
                        >
                          <select name="minutos" defaultValue={String(duracaoMin(t))} aria-label="Duração" className="rounded-lg border-2 border-linha bg-superficie px-1.5 py-0.5 text-xs font-bold">
                            {[...new Set([...DURACOES, duracaoMin(t)])]
                              .filter((m) => m > 0)
                              .sort((a, b) => a - b)
                              .map((m) => (
                                <option key={m} value={m}>
                                  {horasEmTexto(m)}
                                </option>
                              ))}
                          </select>
                        </Formulario>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </Painel>
        )}
      </div>
    </>
  );
}
