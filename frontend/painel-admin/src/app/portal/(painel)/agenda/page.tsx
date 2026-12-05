import { CalendarCheck } from "lucide-react";
import { Suspense } from "react";
import { AgendaCarregando, AgendaDoCliente, chaveDaAgenda } from "@/components/agenda/agenda-do-cliente";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { conexaoCliente } from "@/lib/integracoes/google";
import { acaoDesconectarGoogle } from "../configuracoes/acoes";
import { acaoApagarEvento, acaoCriarEvento, acaoMudarEvento } from "./acoes";

/**
 * Agenda (painel do cliente, 03/12/2026, pedido do Matheus). Sem Google conectado: só o botão
 * "Conectar Google Agenda". Conectado: a agenda dele com cara de Google Agenda (dia, semana, mês),
 * para ver, criar, mudar e apagar horários. É a mesma agenda que a IA usa para marcar.
 */
export default async function AgendaCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const google = await conexaoCliente(await db(), c.clinicaId);
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">Agenda</h1>
        {google?.status === "conectado" && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-tinta-suave">
              Conectado como <b className="text-tinta">{google.email}</b>
            </span>
            <Formulario
              acao={acaoDesconectarGoogle}
              textoBotao="Desconectar"
              textoEnviando="Desconectando…"
              variante="secundario"
              className=""
              confirmar="A IA vai parar de marcar na sua agenda. Desconectar?"
            />
          </div>
        )}
      </div>
      {sp.google === "ok" && (
        <p role="status" className="rounded-xl border border-ok/40 bg-ok/10 p-3 text-sm text-tinta">
          Google Agenda conectado. A IA já usa a sua agenda para oferecer e marcar horários.
        </p>
      )}
      {sp.google === "erro" && (
        <p role="alert" className="rounded-xl border border-falha/40 bg-falha/10 p-3 text-sm text-tinta">
          Não deu para conectar o Google Agenda. {typeof sp.motivo === "string" ? sp.motivo.slice(0, 200) : ""}
        </p>
      )}
      {google?.status === "conectado" ? (
        <section className="cartao p-3 sm:p-4">
          <Suspense key={chaveDaAgenda(sp)} fallback={<AgendaCarregando />}>
            <AgendaDoCliente
              clinicaId={c.clinicaId}
              endereco="/agenda"
              busca={sp}
              linkGoogle={!c.admin}
              acoes={{ criar: acaoCriarEvento, mudar: acaoMudarEvento, apagar: acaoApagarEvento }}
            />
          </Suspense>
        </section>
      ) : (
        <section className="cartao mx-auto max-w-xl p-6 text-center sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-superficie-2 text-azul">
            <CalendarCheck className="size-7" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-tinta">
            {google?.status === "revogado" ? "A permissão foi cancelada no Google" : "Conecte o seu Google Agenda"}
          </h2>
          <p className="mt-1 text-sm text-tinta-suave">
            {google?.status === "revogado"
              ? "Conecte de novo para a IA voltar a marcar os horários na sua agenda."
              : "É só entrar na sua conta Google e clicar em Permitir. A IA passa a oferecer só os horários livres e a marcar direto na sua agenda, e você vê tudo aqui."}
          </p>
          {c.admin ? (
            // modo admin (04/12/2026): o Google aberto no navegador é o do admin; só o cliente conecta o dele
            <p className="mt-4 rounded-xl bg-superficie-2 p-3 text-sm text-tinta-media">
              Você está no modo admin. Cada cliente conecta a própria conta Google: peça para o cliente entrar no painel dele e clicar em <b>Conectar Google Agenda</b>.
            </p>
          ) : (
            // link comum (não <Link>): a rota manda para o Google, fora do painel
            <a href="/api/portal/google/conectar" className="botao botao-primario mt-4 inline-flex">
              Conectar Google Agenda
            </a>
          )}
        </section>
      )}
    </div>
  );
}
