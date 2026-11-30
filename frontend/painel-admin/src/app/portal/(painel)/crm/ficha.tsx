import Link from "next/link";
import { MessagesSquare, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import type { atividadesDoContato, CartaoFunil, Etapa } from "@/lib/cliente/crm";
import { centavosParaCampo } from "@/lib/dinheiro";
import { telefone } from "@/lib/formato";
import { FotoContato } from "../ui";
import { acaoAnotar, acaoConcluirTarefa, acaoCriarTarefa, acaoSalvarCrm } from "./acoes";
import { ConcluirTarefa } from "./quadro";

const FUSO = { timeZone: "America/Sao_Paulo" } as const;
const dataBr = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const campo = "mt-1 block w-full rounded-lg border border-linha-forte bg-superficie px-3 py-2 text-sm font-normal text-tinta";
const rotulo = "block text-[13px] font-medium text-tinta-media";

/** Ficha do contato no CRM (gaveta à direita): dados, tarefas e histórico. */
export function FichaCrm({ x, etapas, atividades, voltar, hoje, listas }: { x: CartaoFunil; etapas: Etapa[]; atividades: Awaited<ReturnType<typeof atividadesDoContato>>; voltar: string; hoje: string; listas: { responsaveis: string[]; motivos: string[] } }) {
  const perdido = etapas.find((e) => e.chave === x.etapa)?.tipo === "perdido";
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <Link href={voltar} scroll={false} aria-label="Fechar" className="flex-1 bg-black/40" />
      <aside className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-linha bg-superficie">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-linha bg-superficie px-5 py-4">
          <FotoContato foto={x.foto} className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold text-tinta">{x.nome || telefone(x.telefone)}</p>
            <p className="truncate text-[13px] text-tinta-suave">{telefone(x.telefone)}</p>
          </div>
          <Link href={`/conversas?c=${x.id}`} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-linha-forte px-3 py-2 text-[13px] font-medium text-tinta hover:bg-realce">
            <MessagesSquare className="size-4" /> Conversa
          </Link>
          <Link href={voltar} scroll={false} aria-label="Fechar" className="rounded-lg p-2 text-tinta-media hover:bg-realce">
            <X className="size-5" />
          </Link>
        </header>

        <div className="space-y-6 p-5">
          <section>
            <h2 className="text-[15px] font-semibold text-tinta">Próximos passos</h2>
            {atividades.tarefas.length === 0 ? (
              <p className="mt-1 text-sm text-tinta-suave">Nenhuma tarefa. Crie uma para não esquecer deste cliente.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {atividades.tarefas.map((t) => (
                  <li key={t.id} className="flex items-start gap-2.5 text-sm text-tinta">
                    <ConcluirTarefa id={t.id} concluir={acaoConcluirTarefa} />
                    <span className="min-w-0 flex-1">{t.texto}</span>
                    {t.venceEm && <span className={`shrink-0 text-[13px] tabular-nums ${t.venceEm <= hoje ? "font-semibold text-vermelho-suave" : "text-tinta-suave"}`}>{dataBr(t.venceEm)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <Formulario acao={acaoCriarTarefa.bind(null, x.id)} textoBotao="Criar tarefa" variante="secundario" className="mt-3 flex flex-wrap items-end gap-2">
              <input name="texto" required maxLength={160} placeholder="Ex.: mandar orçamento" aria-label="Tarefa" className="min-w-0 flex-1 basis-44 rounded-lg border border-linha-forte bg-superficie px-3 py-2 text-sm text-tinta" />
              <input type="date" name="venceEm" aria-label="Vence em" className="rounded-lg border border-linha-forte bg-superficie px-3 py-2 text-sm text-tinta" />
            </Formulario>
          </section>

          <section className="border-t border-linha pt-5">
            <h2 className="mb-3 text-[15px] font-semibold text-tinta">Dados do negócio</h2>
            <Formulario key={`${x.id}:${x.etapa}`} acao={acaoSalvarCrm.bind(null, x.id)} textoBotao="Salvar dados" className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={rotulo}>
                  Etapa
                  <select name="etapa" defaultValue={x.etapa} className={campo}>
                    {etapas.map((e) => (
                      <option key={e.chave} value={e.chave}>
                        {e.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={rotulo}>
                  Valor (R$)
                  <input name="valor" inputMode="decimal" defaultValue={centavosParaCampo(x.valorCentavos)} placeholder="1.500,00" className={campo} />
                </label>
                <label className={rotulo}>
                  Interesse
                  <input name="interesse" maxLength={80} defaultValue={x.interesse} placeholder="Ex.: implante" className={campo} />
                </label>
                <label className={rotulo}>
                  Próximo contato
                  <input type="date" name="proximo" defaultValue={x.proximoContato ?? ""} className={campo} />
                </label>
                <label className={rotulo}>
                  Responsável
                  <input name="responsavel" maxLength={60} defaultValue={x.responsavel} list="crm-responsaveis" placeholder="Quem cuida" className={campo} />
                </label>
                <label className={rotulo}>
                  Origem
                  <input name="origem" maxLength={40} defaultValue={x.origem} list="crm-origens" className={campo} />
                </label>
                <label className={rotulo}>
                  E-mail
                  <input name="email" type="email" maxLength={120} defaultValue={x.email} className={campo} />
                </label>
                <label className={rotulo}>
                  Etiquetas (separe por vírgula)
                  <input name="etiquetas" defaultValue={x.etiquetas.join(", ")} placeholder="vip, retorno" className={campo} />
                </label>
              </div>
              <label className={rotulo}>
                Motivo da perda {perdido ? "" : "(só vale na etapa de perdido)"}
                <input name="motivoPerda" maxLength={80} defaultValue={x.motivoPerda} list="crm-motivos" placeholder="Ex.: preço" className={campo} />
              </label>
              <label className={rotulo}>
                Resumo
                <textarea name="notas" rows={3} maxLength={5000} defaultValue={x.notas} className={campo} />
              </label>
              <datalist id="crm-responsaveis">{listas.responsaveis.map((r) => <option key={r} value={r} />)}</datalist>
              <datalist id="crm-origens">{["WhatsApp", "Instagram", "Indicação", "Google", "Anúncio", "Passou na frente"].map((o) => <option key={o} value={o} />)}</datalist>
              <datalist id="crm-motivos">{[...new Set([...listas.motivos, "Preço", "Parou de responder", "Escolheu outra empresa", "Fora do perfil"])].map((m) => <option key={m} value={m} />)}</datalist>
            </Formulario>
          </section>

          <section className="border-t border-linha pt-5">
            <h2 className="text-[15px] font-semibold text-tinta">Histórico</h2>
            <Formulario key={atividades.historico[0]?.id ?? "vazio"} acao={acaoAnotar.bind(null, x.id)} textoBotao="Anotar" variante="secundario" className="mt-2 flex flex-wrap items-end gap-2">
              <input name="texto" required maxLength={2000} placeholder="Ex.: ligou pedindo desconto" aria-label="Anotação" className="min-w-0 flex-1 basis-44 rounded-lg border border-linha-forte bg-superficie px-3 py-2 text-sm text-tinta" />
            </Formulario>
            <ol className="mt-4 space-y-3 border-l border-linha pl-4">
              {atividades.historico.map((a) => (
                <li key={a.id} className="text-sm">
                  <p className="whitespace-pre-wrap wrap-anywhere text-tinta">
                    {a.tipo === "etapa" ? `Mudou de ${a.texto}` : a.tipo === "tarefa" ? `Tarefa feita: ${a.texto}` : a.texto}
                  </p>
                  <p className="mt-0.5 text-xs text-tinta-suave">
                    {(a.feitaEm ?? a.criadoEm).toLocaleString("pt-BR", { ...FUSO, dateStyle: "short", timeStyle: "short" })}
                    {a.autor ? `, ${a.autor}` : ""}
                  </p>
                </li>
              ))}
              <li className="text-sm text-tinta">
                Primeiro contato
                <p className="mt-0.5 text-xs text-tinta-suave">{x.desde.toLocaleString("pt-BR", { ...FUSO, dateStyle: "short", timeStyle: "short" })}</p>
              </li>
            </ol>
          </section>
        </div>
      </aside>
    </div>
  );
}
