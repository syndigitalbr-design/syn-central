import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Avatar } from "@/components/avatar";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { PERIODOS_META, TIPOS_META } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_META, NOMES_PERIODO_META, painelMetas, ritmoMeta, type LinhaMeta, type SituacaoRitmo, type TipoMeta } from "@/lib/crm-metas";
import { BotaoModal } from "@/components/modal";
import { AbasOperacao } from "../abas";
import { acaoConcluirTarefa, acaoExcluirMeta, acaoNovaAtividade, acaoSalvarMeta } from "../acoes";
import { atividadesDaEquipe } from "@/lib/crm-agenda";

const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";

/** Cor do ritmo (04/12/2026): verde = batida ou no ritmo; amarelo = um pouco atrás; vermelho = bem atrás. */
const COR_RITMO: Record<SituacaoRitmo, { barra: string; texto: string }> = {
  batida: { barra: "bg-ok", texto: "text-ok" },
  no_ritmo: { barra: "bg-ok", texto: "text-ok" },
  atras: { barra: "bg-atencao", texto: "text-atencao" },
  muito_atras: { barra: "bg-falha", texto: "text-falha" },
};

/** Barra de uma meta: feito / alvo, o ritmo esperado agora e quanto falta. */
function BarraMeta({ m, apagar, agora }: { m: LinhaMeta; apagar?: boolean; agora: Date }) {
  const pct = Math.min(100, Math.round((m.feito / m.alvo) * 100));
  const r = ritmoMeta(m, agora);
  const cor = COR_RITMO[r.situacao];
  const marca = Math.min(100, Math.round((r.esperado / m.alvo) * 100));
  return (
    <li className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span className="font-bold">
          {NOMES_META[m.tipo]} <span className="font-normal text-tinta-suave">{NOMES_PERIODO_META[m.periodo]}</span>
        </span>
        <span className={`tabular-nums ${cor.texto}`}>
          <b>{m.feito}</b> de {m.alvo}
          {r.situacao === "batida" ? <span className="font-bold"> ✓ batida</span> : <span className="text-tinta-suave"> · esperado agora: {r.esperado} · faltam {r.faltam}</span>}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative h-3 flex-1 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="progressbar" aria-valuenow={m.feito} aria-valuemax={m.alvo} aria-label={NOMES_META[m.tipo]}>
          <div className={`h-full ${cor.barra}`} style={{ width: `${pct}%` }} />
          {/* onde devia estar agora */}
          {r.situacao !== "batida" && marca > 0 && <span className="absolute inset-y-0 w-0.5 bg-tinta" style={{ left: `${marca}%` }} aria-hidden />}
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
export default async function Metas({ searchParams }: PageProps<"/operacao/metas">) {
  await exigirAdmin();
  const sp = await searchParams;
  const banco = await db();
  const agora = new Date();
  const [p, atividades] = await Promise.all([painelMetas(banco), atividadesDaEquipe(banco, agora)]);
  const resumo: [string, TipoMeta, (x: (typeof p.pessoas)[number]["hoje"]) => number][] = [
    ["Contatos", "contatos", (x) => x.contatos],
    ["Ligações", "ligacoes", (x) => x.ligacoes],
    ["Atendidas", "atendidas", (x) => x.atendidas],
    ["WhatsApp", "whatsapp", (x) => x.whatsapp],
    ["DMs", "dm", (x) => x.dm],
    ["Respostas", "respostas", (x) => x.respostas],
    ["Reuniões", "reunioes", (x) => x.reunioes],
    ["Fechados", "fechados", (x) => x.fechados],
  ];
  // 04/12/2026: a tabela mostra só as colunas com meta ativa (o resto com "ver todas as colunas")
  const todasMetas = [...p.equipe.metas, ...p.pessoas.flatMap((a) => a.metas)];
  const comMeta = new Set(todasMetas.map((m) => m.tipo));
  const verTodas = sp.colunas === "todas" || comMeta.size === 0;
  const colunas = verTodas ? resumo : resumo.filter(([, tipo]) => comMeta.has(tipo));
  const atrasados = p.pessoas.filter((a) => a.atrasadas > 0);
  const primeiro = (nome: string) => nome.trim().split(/\s+/)[0];

  // modelos de um clique + formulário (o mesmo de antes), agora dentro da janela "+ Nova meta"
  const novaMeta = (
    <BotaoModal rotulo="+ Nova meta" titulo="Nova meta">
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
    </BotaoModal>
  );

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Metas: quanto a equipe e cada pessoa precisa fazer, e quanto já fez. Conta sozinho pelo que é registrado nos leads." acoes={novaMeta} />
      <AbasOperacao atual="/operacao/metas" />
      <div className="space-y-4">
        {/* tarefas atrasadas de qualquer pessoa: alerta no topo (04/12/2026) */}
        {atrasados.length > 0 && (
          <div role="alert" className="flex flex-wrap gap-2">
            {atrasados.map((a) => (
              <a key={a.id} href={`#atividades-${a.id}`} className="rounded-full border-2 border-falha/60 bg-falha/15 px-3 py-1 text-sm font-bold">
                {primeiro(a.nome)} tem {a.atrasadas} {a.atrasadas === 1 ? "tarefa atrasada" : "tarefas atrasadas"} → ver
              </a>
            ))}
          </div>
        )}

        {/* o andamento fica em cima (04/12/2026); a explicação só aparece sem nenhuma meta */}
        {todasMetas.length > 0 ? (
          <>
            <Painel faixa="amarelo" titulo="Metas da equipe" descricao="Somando todo mundo. A risca na barra mostra onde devia estar agora.">
              {p.equipe.metas.length === 0 ? (
                <p className="text-sm text-tinta-suave">Nenhuma meta da equipe ainda.</p>
              ) : (
                <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2">
                  {p.equipe.metas.map((m) => (
                    <BarraMeta key={m.id} m={m} apagar agora={agora} />
                  ))}
                </ul>
              )}
            </Painel>
            <div className="grid gap-4 md:grid-cols-2">
              {p.pessoas
                .filter((a) => a.metas.length)
                .map((a) => (
                  <Painel key={a.id} titulo={`Metas de ${primeiro(a.nome)}`}>
                    <ul className="space-y-3">
                      {a.metas.map((m) => (
                        <BarraMeta key={m.id} m={m} apagar agora={agora} />
                      ))}
                    </ul>
                  </Painel>
                ))}
            </div>
          </>
        ) : (
        <Painel faixa="verde" titulo="Criar uma meta" descricao="Em 3 passos: de quem é, o que contar e quanto. O andamento conta sozinho. Use o botão “+ Nova meta”.">
          <ol className="grid gap-2 text-sm sm:grid-cols-3">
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
        </Painel>
        )}

        <Painel
          titulo="Quem fez o quê"
          descricao={verTodas ? "Hoje e nesta semana, por pessoa. Clique no nome para ver o relatório completo dela." : "Hoje e nesta semana, só o que tem meta ativa. Clique no nome para ver o relatório completo."}
          acoes={
            comMeta.size > 0 ? (
              <Link href={verTodas ? "/operacao/metas" : "/operacao/metas?colunas=todas"} scroll={false} className="text-sm font-bold underline">
                {verTodas ? "só as colunas com meta" : "ver todas as colunas"}
              </Link>
            ) : undefined
          }
        >
          <div className="-mx-1 overflow-x-auto">
            <table className={`w-full text-sm ${colunas.length > 4 ? "min-w-[640px]" : ""}`}>
              <thead>
                <tr className="text-left text-xs text-tinta-suave uppercase">
                  <th className="px-1 py-1">Pessoa</th>
                  {colunas.map(([n]) => (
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
                    {colunas.map(([n, , f]) => (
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
                <div key={a.id} id={`atividades-${a.id}`} className="scroll-mt-24 rounded-xl border-2 border-linha p-3">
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
