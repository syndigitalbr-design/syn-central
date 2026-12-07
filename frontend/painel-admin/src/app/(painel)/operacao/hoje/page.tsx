import Link from "next/link";
import { CalendarClock, Check, MessageCircle } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_ETAPA, type Etapa } from "@/lib/crm";
import { filaDeHoje } from "@/lib/crm-hoje";
import { textosDasTarefas } from "@/lib/crm-cadencias";
import { NOMES_TIPO } from "@/lib/crm-interacoes";
import { MensagemPronta } from "../mensagens";
import { AbasOperacao } from "../abas";
import { acaoAdiar, acaoConcluirTarefa } from "../acoes";
import { paraWhatsapp } from "../lead";
import { BotaoAdiar } from "./adiar";
import { PedidosDoSite } from "../pedidos-site";
import { pedidosDoSiteEsperando } from "@/lib/site/pedidos";

const hora = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const NOME_TIPO = { followup: "Follow-up", ligacao: "Ligação", reuniao: "Reunião", tarefa: "Tarefa" } as const;

/** Operação → Hoje (etapa 4): a fila do dia, com botões de 1 clique, e a meta de contatos. */
export default async function Hoje() {
  await exigirAdmin();
  const banco = await db();
  const [f, pedidosSite] = await Promise.all([filaDeHoje(banco), pedidosDoSiteEsperando(banco)]);
  const textos = await textosDasTarefas(banco, [...f.atrasadas, ...f.hoje].map((t) => t.chave));
  const pct = Math.min(100, Math.round((f.feitosHoje / Math.max(1, f.meta)) * 100));
  type Tarefa = (typeof f.hoje)[number];

  const linha = (t: Tarefa, atrasada: boolean) => {
    const tel = t.whatsapp || t.telefone;
    const pronto = t.chave ? textos.get(t.chave) : undefined;
    return (
      <li key={t.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-2 bg-superficie px-3 py-2 ${atrasada ? "border-falha" : "border-linha"}`}>
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-bold">
            {t.contatoId ? (
              <Link href={`/operacao?lead=${t.contatoId}`} className="hover:underline">
                {t.empresa}
              </Link>
            ) : (
              t.titulo
            )}
          </p>
          <p className={`text-xs ${atrasada ? "font-bold text-falha" : "text-tinta-suave"}`}>
            {pronto ? `${NOMES_TIPO[pronto.canal]} (cadência)` : NOME_TIPO[t.tipo]} · {hora(t.inicio)}
            {t.etapa ? ` · ${NOMES_ETAPA[t.etapa as Etapa]}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {pronto && <MensagemPronta canal={pronto.canal} texto={pronto.texto} tel={tel} email={t.email} pequeno />}
          {tel && !pronto && (
            <a href={`https://wa.me/${paraWhatsapp(tel)}`} target="_blank" rel="noreferrer" className="botao botao-secundario px-2.5 py-1 text-xs">
              <MessageCircle aria-hidden className="size-3.5" /> WhatsApp
            </a>
          )}
          {t.contatoId && <BotaoAdiar ids={[t.contatoId]} adiar={acaoAdiar} />}
          <Formulario acao={acaoConcluirTarefa.bind(null, t.id)} textoBotao="✓ Feito" textoEnviando="…" className="[&_button]:px-2.5 [&_button]:py-1 [&_button]:text-xs" />
        </div>
      </li>
    );
  };

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Hoje: o que fazer agora, do mais atrasado para o mais novo." />
      <AbasOperacao atual="/operacao/hoje" />
      <PedidosDoSite pedidos={pedidosSite} agora={new Date()} linkFicha={(id) => `/operacao?lead=${id}`} />
      <div className="space-y-4">
        <Painel faixa="amarelo" titulo="Meta do dia" descricao="Contatos feitos hoje (ligações, WhatsApp, e-mail, DMs, reuniões). A meta muda em Operação → Metas.">
          <p className="font-titulo text-3xl font-extrabold tabular-nums">
            {f.feitosHoje} <span className="text-base font-normal text-tinta-suave">de {f.meta}</span>
          </p>
          <div className="mt-2 h-4 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2">
            <div className={`h-full ${pct >= 100 ? "bg-ok" : "bg-acao"}`} style={{ width: `${pct}%` }} />
          </div>
          {pct >= 100 && <p className="mt-1 text-sm font-bold text-ok">Meta batida! 🎉</p>}
        </Painel>

        <Painel faixa="roxo" titulo={`Fila de hoje (${f.atrasadas.length + f.hoje.length})`} descricao="Atrasados em vermelho. ✓ Feito tira da fila; para registrar o que aconteceu, abra o lead.">
          {f.atrasadas.length + f.hoje.length === 0 ? (
            <p className="flex items-center gap-2 font-bold">
              <Check aria-hidden className="size-5 text-ok" /> Nada pendente para hoje.
            </p>
          ) : (
            <ul className="space-y-2">
              {f.atrasadas.map((t) => linha(t, true))}
              {f.hoje.map((t) => linha(t, false))}
            </ul>
          )}
        </Painel>

        {f.semProximo.length > 0 && (
          <Painel titulo={`Sem próximo passo (${f.semProximo.length})`} descricao="Lead ativo sem nada marcado. Abra e registre o próximo passo.">
            <ul className="flex flex-wrap gap-2">
              {f.semProximo.map((l) => (
                <li key={l.id}>
                  <Link href={`/operacao?lead=${l.id}`} className="pilula inline-flex items-center gap-1.5 text-sm">
                    <CalendarClock aria-hidden className="size-4" /> {l.empresa}
                  </Link>
                </li>
              ))}
            </ul>
          </Painel>
        )}
      </div>
    </>
  );
}
