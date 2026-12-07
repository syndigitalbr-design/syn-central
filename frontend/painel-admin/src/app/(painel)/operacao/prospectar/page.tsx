import Link from "next/link";
import { ChevronRight, Plus, Search, Sparkles } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { COR_SITUACAO, NOMES_SITUACAO, SITUACOES, type Situacao } from "@/lib/crm-funil-base";
import { funilDeProspeccao } from "@/lib/crm-funil";
import { linhaDoTempo, NOMES_RESULTADO, NOMES_TIPO } from "@/lib/crm-interacoes";
import { listarModelos, preencherModelo } from "@/lib/crm-cadencias";
import { lerModeloMensagem, MODELO_PADRAO_MENSAGEM } from "@/lib/crm-ia-followup";
import { acaoSalvarModeloMensagem } from "../acoes";
import { foneBonito } from "@/lib/prospeccao-ia";
import { AbasOperacao } from "../abas";
import { FichaDoLead } from "../lead";

const texto = (v: unknown) => (typeof v === "string" ? v : "");
/** Quem ainda está "em prospecção" (o padrão da lista). */
const PARA_PROSPECTAR: Situacao[] = ["respondeu", "interessado", "nao_respondeu", "novo", "enviado"];
const LIMITE = 300;
const campo = "rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

/**
 * PROSPECTAR (07/12/2026, pedido do Matheus): a mesa de trabalho da prospecção. À esquerda, os leads
 * (os que vieram do "Leads com IA" e os outros), com filtros; clicou, a ficha completa abre à direita.
 * Tudo o que muda na ficha (registrar contato, etapa, próximo passo) é o mesmo lead do Pipeline.
 */
export default async function Prospectar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirAdmin();
  const sp = await searchParams;
  const filtro = {
    nicho: texto(sp.nicho),
    cidade: texto(sp.cidade),
    grupo: texto(sp.grupo),
    situacao: texto(sp.situacao),
    busca: texto(sp.busca),
  };
  const leadId = texto(sp.lead);
  const banco = await db();
  const [funil, modeloMensagem] = await Promise.all([funilDeProspeccao(banco, filtro), lerModeloMensagem(banco)]);
  const lista = (filtro.situacao ? funil.lista : funil.lista.filter((l) => PARA_PROSPECTAR.includes(l.situacao))).slice(0, LIMITE);
  const aberto = leadId ? funil.lista.find((l) => l.id === leadId) : undefined;
  const [linhas, modelos] = aberto ? await Promise.all([linhaDoTempo(banco, aberto.id), listarModelos(banco)]) : [[], []];

  const link = (troca: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ ...filtro, lead: leadId, ...troca }).filter(([, v]) => v));
    return `/operacao/prospectar${p.size ? `?${p}` : ""}`;
  };
  const i = aberto ? lista.findIndex((l) => l.id === aberto.id) : -1;
  const proximo = i >= 0 ? lista[i + 1] : lista[0];

  return (
    <>
      <Cabecalho
        titulo="Operação"
        descricao="Prospectar: escolha um lead na lista e a ficha completa abre ao lado. O que mudar aqui vale no Pipeline."
        acoes={
          <Link href="/operacao/prospeccao" className="botao botao-primario">
            <Plus aria-hidden className="size-4" strokeWidth={3} /> Adicionar leads com IA
          </Link>
        }
      />
      <AbasOperacao atual="/operacao/prospectar" />

      {/* o modelo que a IA segue ao escrever a mensagem (07/12/2026) */}
      <details className="mb-3 rounded-2xl border-2 border-contorno bg-superficie p-3">
        <summary className="cursor-pointer font-extrabold">
          <Sparkles aria-hidden className="mr-1 inline size-4" /> Modelo da mensagem da IA
        </summary>
        <p className="mt-2 text-sm text-tinta-suave">
          Na ficha do lead, em &quot;Follow-up com IA&quot;, a IA escreve a mensagem seguindo este modelo. Ela lê a ficha inteira e adapta ao ramo do
          lead (numa clínica de estética não fala de &quot;cortar&quot;), troca o nome pelo de quem está logado e acerta a saudação pelo horário de
          Brasília: bom dia até 12h, boa tarde de 12h01 até 18h59, boa noite das 19h até meia-noite. Usa a chave de IA da SYN (gasta tokens nossos).
        </p>
        <Formulario acao={acaoSalvarModeloMensagem} textoBotao="Salvar modelo" manterCampos className="mt-2 space-y-2">
          <textarea
            name="modelo"
            defaultValue={modeloMensagem}
            rows={4}
            maxLength={2000}
            placeholder={MODELO_PADRAO_MENSAGEM}
            aria-label="Modelo da mensagem"
            className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm"
          />
          <p className="text-xs text-tinta-suave">Deixe vazio e salve para voltar ao modelo padrão.</p>
        </Formulario>
      </details>

      <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
          <input name="busca" defaultValue={filtro.busca} placeholder="Buscar empresa, telefone, bairro…" className={`${campo} w-full pl-9`} aria-label="Buscar" />
        </label>
        <select name="grupo" defaultValue={filtro.grupo} className={campo} aria-label="Grupo de leads">
          <option value="">Todos os grupos</option>
          {funil.opcoes.grupos.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select name="nicho" defaultValue={filtro.nicho} className={campo} aria-label="Nicho">
          <option value="">Todos os nichos</option>
          {funil.opcoes.nichos.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select name="cidade" defaultValue={filtro.cidade} className={campo} aria-label="Cidade">
          <option value="">Todas as cidades</option>
          {funil.opcoes.cidades.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select name="situacao" defaultValue={filtro.situacao} className={campo} aria-label="Situação">
          <option value="">Para prospectar</option>
          {SITUACOES.map((s) => (
            <option key={s} value={s}>
              {NOMES_SITUACAO[s]} ({funil.contagem[s]})
            </option>
          ))}
        </select>
        <button className="botao">Filtrar</button>
      </form>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {/* a lista */}
        <section aria-label="Leads" className="rounded-2xl border-2 border-contorno bg-superficie lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <p className="sticky top-0 z-10 border-b-2 border-dashed border-linha bg-superficie px-4 py-2 text-sm font-bold">
            {lista.length} {lista.length === 1 ? "lead" : "leads"}
            {lista.length === LIMITE ? ` (os primeiros ${LIMITE})` : ""}
          </p>
          <ul className="divide-y divide-linha">
            {lista.map((l) => {
              const ativo = l.id === aberto?.id;
              return (
                <li key={l.id}>
                  <Link
                    href={link({ lead: l.id })}
                    scroll={false}
                    aria-current={ativo ? "true" : undefined}
                    className={`block px-4 py-3 hover:bg-superficie-2 ${ativo ? "bg-acao/15" : ""}`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-extrabold">{l.empresa}</span>
                      <span className={`shrink-0 rounded-full px-2 text-xs font-bold ${COR_SITUACAO[l.situacao]}`}>{NOMES_SITUACAO[l.situacao]}</span>
                    </span>
                    <span className="block truncate text-xs text-tinta-suave">
                      {[l.nicho, [l.cidade, l.bairro].filter(Boolean).join(" · "), foneBonito(l.whatsapp || l.telefone || "")].filter(Boolean).join(" · ")}
                    </span>
                    {l.porque && <span className="mt-0.5 line-clamp-2 block text-xs">💡 {l.porque}</span>}
                    {l.ultimo && (
                      <span className="mt-0.5 block text-xs text-tinta-suave">
                        Último: {NOMES_TIPO[l.ultimo.tipo as keyof typeof NOMES_TIPO] ?? l.ultimo.tipo}
                        {l.ultimo.resultado ? `, ${NOMES_RESULTADO[l.ultimo.resultado]}` : ""} em {dia(l.ultimo.data)}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
            {lista.length === 0 && (
              <li className="px-4 py-6 text-sm text-tinta-suave">
                Nenhum lead aqui. <Link href="/operacao/prospeccao" className="font-bold underline">Adicione leads com IA</Link>.
              </li>
            )}
          </ul>
        </section>

        {/* a ficha */}
        <section aria-label="Ficha do lead" className="min-w-0">
          {aberto ? (
            <div className="rounded-2xl border-2 border-contorno bg-superficie shadow-[4px_4px_0_var(--sombra)]">
              {proximo && (
                <div className="flex justify-end border-b-2 border-dashed border-linha px-4 py-2">
                  <Link href={link({ lead: proximo.id })} scroll={false} className="inline-flex items-center gap-1 text-sm font-bold hover:underline">
                    Próximo lead: {proximo.empresa} <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </div>
              )}
              <FichaDoLead
                key={aberto.id}
                lead={aberto}
                linhas={linhas}
                modelos={modelos.map((m) => ({ id: m.id, canal: m.canal, nome: m.nome, texto: preencherModelo(m.texto, aberto) }))}
              />
            </div>
          ) : (
            <div className="grid min-h-64 place-items-center rounded-2xl border-2 border-dashed border-linha p-8 text-center text-tinta-suave">
              <p>
                <Sparkles aria-hidden className="mx-auto mb-2 size-6" />
                Clique num lead da lista para ver tudo dele: contatos, por que é um bom lead, mensagens prontas, registrar contato e a linha do tempo.
                {lista[0] && (
                  <>
                    <br />
                    <Link href={link({ lead: lista[0].id })} scroll={false} className="botao botao-primario mt-4">
                      Começar pelo primeiro <ChevronRight aria-hidden className="size-4" />
                    </Link>
                  </>
                )}
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
