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
import { acaoCancelarReuniao, acaoChamarParaReuniao, acaoCriarReuniao } from "../acoes";
import { MensagemPronta } from "../mensagens";

const campo = "w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";
const quando = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Operação → Reuniões (etapa 10): cria reunião no Google Meet, na hora ou agendada. A sala sai no
 * Google de quem criou; o evento vai para o Google Agenda da SYN com os convidados.
 */
export default async function Reunioes() {
  const admin = await exigirAdmin();
  const banco = await db();
  const agora = new Date();
  const [meuGoogle, googleSyn, leads, lista, pessoas] = await Promise.all([
    contaGoogle(banco, admin.id),
    contaGoogle(banco, "syn"),
    banco.select({ id: crmContatos.id, empresa: crmContatos.empresa }).from(crmContatos).where(notInArray(crmContatos.etapa, ["perdido"])).orderBy(asc(crmContatos.empresa)),
    listarReunioes(banco, agora),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
  ]);
  // para o "Chamar sócio": a equipe menos eu, com quem está com o painel aberto agora
  const equipe = pessoas.filter((p) => p.id !== admin.id).map((p) => ({ id: p.id, nome: p.nome.trim().split(/\s+/)[0], online: adminOnline(p.id) }));

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Reuniões no Google Meet: a sala sai no seu Google (você é o anfitrião) e a reunião vai para a agenda da SYN, com convite por e-mail para os convidados." />
      <AbasOperacao atual="/operacao/reunioes" />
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
                const acontecendo = t.inicio <= agora && (t.fim ?? t.inicio) >= agora;
                return (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="font-bold">
                        {t.titulo}
                        {acontecendo && <span className="ml-2 rounded-full bg-falha px-2 text-xs text-white">agora</span>}
                      </p>
                      <p className="text-xs text-tinta-suave">
                        {quando(t.inicio)}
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

        {lista.passadas.length > 0 && (
          <details className="cartao p-4">
            <summary className="cursor-pointer font-bold">Últimas 2 semanas ({lista.passadas.length})</summary>
            <ul className="mt-2 divide-y-2 divide-dashed divide-linha text-sm">
              {lista.passadas.map(({ t, empresa }) => (
                <li key={t.id} className="py-1.5">
                  {quando(t.inicio)} · <b>{t.titulo}</b>
                  {empresa ? ` · ${empresa}` : ""}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}
