import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Avatar } from "@/components/avatar";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { PERIODOS_META, TIPOS_META } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_META, NOMES_PERIODO_META, painelMetas, type LinhaMeta } from "@/lib/crm-metas";
import { AbasOperacao } from "../abas";
import { acaoConcluirTarefa, acaoExcluirMeta, acaoNovaAtividade, acaoSalvarMeta } from "../acoes";
import { atividadesDaEquipe } from "@/lib/crm-agenda";

const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";

/** Barra de uma meta: feito / alvo, verde quando bate. */
function BarraMeta({ m, apagar }: { m: LinhaMeta; apagar?: boolean }) {
  const pct = Math.min(100, Math.round((m.feito / m.alvo) * 100));
  const bateu = m.feito >= m.alvo;
  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-bold">
          {NOMES_META[m.tipo]} <span className="font-normal text-tinta-suave">{NOMES_PERIODO_META[m.periodo]}</span>
        </span>
        <span className="tabular-nums">
          <b>{m.feito}</b> / {m.alvo} {bateu && <span className="font-bold text-ok">✓</span>}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="progressbar" aria-valuenow={m.feito} aria-valuemax={m.alvo} aria-label={NOMES_META[m.tipo]}>
          <div className={`h-full ${bateu ? "bg-ok" : "bg-acao"}`} style={{ width: `${pct}%` }} />
        </div>
        {apagar && (
          <Formulario acao={acaoExcluirMeta.bind(null, m.id)} textoBotao="Tirar" textoEnviando="…" variante="discreto" className="[&_button]:px-2 [&_button]:py-0.5 [&_button]:text-xs" confirmar={`Tirar a meta "${NOMES_META[m.tipo]} ${NOMES_PERIODO_META[m.periodo]}"?`} />
        )}
      </div>
    </li>
  );
}

/**
 * Operação → Metas: metas da equipe e de cada pessoa (dia, semana, mês) com o andamento contado
 * sozinho, e a divisão de trabalho (o que cada um fez hoje e na semana, leads e tarefas de cada um).
 */
export default async function Metas() {
  await exigirAdmin();
  const banco = await db();
  const agora = new Date();
  const [p, atividades] = await Promise.all([painelMetas(banco), atividadesDaEquipe(banco, agora)]);
  const resumo: [string, (x: (typeof p.pessoas)[number]["hoje"]) => number][] = [
    ["Contatos", (x) => x.contatos],
    ["Ligações", (x) => x.ligacoes],
    ["Atendidas", (x) => x.atendidas],
    ["WhatsApp", (x) => x.whatsapp],
    ["DMs", (x) => x.dm],
    ["Respostas", (x) => x.respostas],
    ["Reuniões", (x) => x.reunioes],
    ["Fechados", (x) => x.fechados],
  ];

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Metas: quanto a equipe e cada pessoa precisa fazer, e quanto já fez. Conta sozinho pelo que é registrado nos leads." />
      <AbasOperacao atual="/operacao/metas" />
      <div className="space-y-4">
        {/* criar meta em primeiro lugar, com instruções e metas prontas (03/12/2026) */}
        <Painel faixa="verde" titulo="Criar uma meta" descricao="Em 3 passos: de quem é, o que contar e quanto. O andamento conta sozinho.">
          <ol className="mb-4 grid gap-2 text-sm sm:grid-cols-3">
            <li className="rounded-xl border-2 border-linha p-3">
              <b>1. De quem</b>
              <span className="block text-tinta-suave">A equipe toda (soma de todo mundo), uma pessoa, ou &quot;Cada pessoa&quot; para dar a mesma meta a todos de uma vez.</span>
            </li>
            <li className="rounded-xl border-2 border-linha p-3">
              <b>2. O quê e quanto</b>
              <span className="block text-tinta-suave">Ex.: 30 contatos por dia. Conta o que for registrado nos leads: Registrar contato, mudança de etapa, fechamento.</span>
            </li>
            <li className="rounded-xl border-2 border-linha p-3">
              <b>3. Pronto</b>
              <span className="block text-tinta-suave">Aparece aqui, no Início e no Hoje de cada um. Fica verde quando bate. Criar de novo a mesma meta só troca o número.</span>
            </li>
          </ol>
          <p className="mb-2 text-sm font-bold">Metas prontas (um clique):</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {(
              [
                ["cada", "contatos", 30, "dia", "30 contatos por dia (cada pessoa)"],
                ["", "reunioes", 5, "semana", "5 reuniões por semana (equipe)"],
                ["", "leads_novos", 50, "semana", "50 leads novos por semana (equipe)"],
                ["", "fechados", 4, "mes", "4 fechados por mês (equipe)"],
                ["cada", "whatsapp", 20, "dia", "20 WhatsApps por dia (cada pessoa)"],
              ] as const
            ).map(([pessoa, tipo, alvo, periodo, rotulo]) => (
              <Formulario key={rotulo} acao={acaoSalvarMeta} textoBotao={`+ ${rotulo}`} textoEnviando="…" variante="secundario" className="[&_button]:px-3 [&_button]:py-1 [&_button]:text-xs">
                <input type="hidden" name="pessoa" value={pessoa} />
                <input type="hidden" name="tipo" value={tipo} />
                <input type="hidden" name="alvo" value={alvo} />
                <input type="hidden" name="periodo" value={periodo} />
              </Formulario>
            ))}
          </div>
          <p className="mb-2 text-sm font-bold">Ou monte a sua:</p>
          <Formulario acao={acaoSalvarMeta} textoBotao="Salvar meta" className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-bold">
              De quem
              <select name="pessoa" defaultValue="" className={`${campo} block`}>
                <option value="">Equipe toda</option>
                <option value="cada">Cada pessoa (a mesma para todos)</option>
                {p.pessoas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold">
              O quê
              <select name="tipo" defaultValue="contatos" className={`${campo} block`}>
                {TIPOS_META.map((t) => (
                  <option key={t} value={t}>
                    {NOMES_META[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold">
              Quanto
              <input name="alvo" type="number" min={1} max={100000} required defaultValue={10} className={`${campo} block w-28`} />
            </label>
            <label className="text-sm font-bold">
              Período
              <select name="periodo" defaultValue="dia" className={`${campo} block`}>
                {PERIODOS_META.map((x) => (
                  <option key={x} value={x}>
                    {NOMES_PERIODO_META[x]}
                  </option>
                ))}
              </select>
            </label>
          </Formulario>
        </Painel>

        <Painel faixa="amarelo" titulo="Metas da equipe" descricao="Somando todo mundo.">
          {p.equipe.metas.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhuma meta da equipe ainda. Use uma meta pronta acima, com um clique.</p>
          ) : (
            <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2">
              {p.equipe.metas.map((m) => (
                <BarraMeta key={m.id} m={m} apagar />
              ))}
            </ul>
          )}
        </Painel>

        <Painel titulo="Quem fez o quê" descricao="Hoje e nesta semana, por pessoa. Clique no nome para ver o relatório completo dela.">
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs text-tinta-suave uppercase">
                  <th className="px-1 py-1">Pessoa</th>
                  {resumo.map(([n]) => (
                    <th key={n} className="px-1 py-1 text-right">
                      {n}
                    </th>
                  ))}
                  <th className="px-1 py-1 text-right">Leads</th>
                  <th className="px-1 py-1 text-right">Tarefas hoje</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-dashed divide-linha tabular-nums">
                {p.pessoas.map((a) => (
                  <tr key={a.id}>
                    <td className="px-1 py-2">
                      <Link href={`/operacao/relatorios?periodo=semana&pessoa=${a.id}`} className="flex items-center gap-2 font-bold hover:underline">
                        <Avatar nome={a.nome} foto={a.fotoUrl} tamanho="size-7 text-xs" />
                        {a.nome.trim().split(/\s+/)[0]}
                      </Link>
                    </td>
                    {resumo.map(([n, f]) => (
                      <td key={n} className="px-1 py-2 text-right">
                        <b>{f(a.hoje)}</b> <span className="text-xs text-tinta-suave">/ {f(a.semana)} sem.</span>
                      </td>
                    ))}
                    <td className="px-1 py-2 text-right">{a.leadsAtivos}</td>
                    <td className="px-1 py-2 text-right">
                      {a.tarefasHoje}
                      {a.atrasadas > 0 && <span className="ml-1 rounded-full bg-falha/20 px-1.5 text-xs font-bold text-falha">{a.atrasadas} atrasadas</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {p.semDono > 0 && (
            <p className="mt-2 text-sm text-tinta-suave">
              {p.semDono} {p.semDono === 1 ? "lead ativo está" : "leads ativos estão"} sem responsável.{" "}
              <Link href="/operacao/followups" className="font-bold underline">
                Dividir em Follow-ups
              </Link>
            </p>
          )}
        </Painel>

        <div className="grid gap-4 md:grid-cols-2">
          {p.pessoas
            .filter((a) => a.metas.length)
            .map((a) => (
              <Painel key={a.id} titulo={`Metas de ${a.nome.trim().split(/\s+/)[0]}`}>
                <ul className="space-y-3">
                  {a.metas.map((m) => (
                    <BarraMeta key={m.id} m={m} apagar />
                  ))}
                </ul>
              </Painel>
            ))}
        </div>

        <Painel faixa="roxo" titulo="Atividades de cada pessoa" descricao="O que cada um precisa fazer, para a equipe se organizar (fora dos leads). Aparece também no Hoje e na Agenda de quem recebeu. As feitas ficam aqui por 7 dias.">
          <Formulario acao={acaoNovaAtividade} textoBotao="Criar atividade" className="mb-4 flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 basis-64 text-sm font-bold">
              O que fazer
              <input name="titulo" required maxLength={200} placeholder="Ex.: Gravar vídeo de apresentação da SYN" className={`${campo} block w-full`} />
            </label>
            <label className="text-sm font-bold">
              Quem
              <select name="pessoa" defaultValue="" className={`${campo} block`}>
                <option value="">Eu</option>
                {p.pessoas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold">
              Até quando
              <input name="ate" type="date" className={`${campo} block`} />
            </label>
          </Formulario>
          <div className="grid gap-3 md:grid-cols-2">
            {p.pessoas.map((a) => {
              const minhas = atividades.filter((t) => t.usuarioId === a.id);
              return (
                <div key={a.id} className="rounded-xl border-2 border-linha p-3">
                  <p className="font-bold">
                    {a.nome.trim().split(/\s+/)[0]} <span className="text-xs font-normal text-tinta-suave">({minhas.filter((t) => !t.concluida).length} abertas)</span>
                  </p>
                  {minhas.length === 0 && <p className="text-sm text-tinta-suave">Nada por enquanto.</p>}
                  <ul className="mt-1 space-y-1">
                    {minhas.map((t) => (
                      <li key={t.id} className="flex items-center gap-2 text-sm">
                        {t.concluida ? (
                          <span className="text-ok" aria-label="Feita">✓</span>
                        ) : (
                          <Formulario acao={acaoConcluirTarefa.bind(null, t.id)} textoBotao="Feito" textoEnviando="…" variante="discreto" />
                        )}
                        <span className={`min-w-0 flex-1 ${t.concluida ? "text-tinta-suave line-through" : ""}`}>{t.titulo}</span>
                        <span className={`shrink-0 text-xs ${!t.concluida && t.inicio < agora ? "font-bold text-falha" : "text-tinta-suave"}`}>
                          {t.inicio.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </Painel>

      </div>
    </>
  );
}
