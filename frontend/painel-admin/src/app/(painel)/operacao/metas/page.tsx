import Link from "next/link";
import { Inbox, Target } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Avatar } from "@/components/avatar";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { PERIODOS_META } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { listarMetas, NOMES_META, painelMetas, ritmoMeta, type LinhaMeta, type PeriodoMeta, type SituacaoRitmo, type TipoMeta } from "@/lib/crm-metas";
import { triagem } from "@/lib/crm-triagem";
import { foneBonito } from "@/lib/prospeccao-ia";
import { atividadesDaEquipe } from "@/lib/crm-agenda";
import { AbasOperacao } from "../abas";
import { acaoConcluirTarefa, acaoDistribuir, acaoNovaAtividade, acaoPuxar, acaoSalvarMetasGrade } from "../acoes";
import { Triagem } from "./triagem";

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const primeiro = (n: string) => n.trim().split(/\s+/)[0];
const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";

/** O que dá para medir na grade (os mais usados; o resto continua no banco). */
const TIPOS_GRADE: TipoMeta[] = ["contatos", "whatsapp", "ligacoes", "respostas", "reunioes", "leads_novos", "fechados"];
const TITULO_PERIODO: Record<PeriodoMeta, string> = { dia: "Hoje", semana: "Esta semana", mes: "Este mês" };
const COR: Record<SituacaoRitmo, { barra: string; texto: string; selo: string }> = {
  batida: { barra: "bg-ok", texto: "text-ok", selo: "✓ batida" },
  no_ritmo: { barra: "bg-ok", texto: "text-ok", selo: "no ritmo" },
  atras: { barra: "bg-atencao", texto: "text-atencao", selo: "um pouco atrás" },
  muito_atras: { barra: "bg-falha", texto: "text-falha", selo: "atrasada" },
};

/** Uma meta: número feito / alvo, barra colorida pelo ritmo e o que falta. */
function Meta({ m, agora, grande = false }: { m: LinhaMeta; agora: Date; grande?: boolean }) {
  const r = ritmoMeta(m, agora);
  const c = COR[r.situacao];
  const pct = Math.min(100, Math.round((m.feito / m.alvo) * 100));
  return (
    <li>
      <div className="flex items-baseline justify-between gap-2">
        <span className={`font-bold ${grande ? "" : "text-sm"}`}>{NOMES_META[m.tipo]}</span>
        <span className={`tabular-nums ${c.texto}`}>
          <b className={grande ? "font-titulo text-2xl" : "text-base"}>{m.feito}</b>
          <span className="text-sm text-tinta-suave"> / {m.alvo}</span>
        </span>
      </div>
      <div className={`mt-1 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2 ${grande ? "h-4" : "h-2.5"}`} role="progressbar" aria-valuenow={m.feito} aria-valuemax={m.alvo} aria-label={NOMES_META[m.tipo]}>
        <div className={`h-full ${c.barra}`} style={{ width: `${pct}%` }} />
      </div>
      <p className={`mt-0.5 text-xs ${c.texto}`}>
        {c.selo}
        {r.situacao !== "batida" && <span className="text-tinta-suave"> · faltam {r.faltam}</span>}
      </p>
    </li>
  );
}

/**
 * Operação → Metas (refeita em 09/12/2026, pedido do Matheus). Duas partes:
 * - METAS: o placar de hoje, da semana e do mês (equipe e cada um) e uma grade simples para definir;
 * - TRIAGEM: o monte de leads sem dono (o que todo mundo trouxe com a IA); cada um puxa os seus.
 */
export default async function Metas({ searchParams }: PageProps<"/operacao/metas">) {
  const eu = await exigirAdmin();
  const sp = await searchParams;
  const aba = sp.aba === "triagem" ? "triagem" : "metas";
  const banco = await db();
  const agora = new Date();
  const abas = (
    <nav aria-label="Metas ou triagem" className="mb-4 flex gap-2">
      {(
        [
          ["metas", "Metas", Target],
          ["triagem", "Triagem", Inbox],
        ] as const
      ).map(([k, nome, Icone]) => (
        <Link
          key={k}
          href={k === "metas" ? "/operacao/metas" : "/operacao/metas?aba=triagem"}
          aria-current={aba === k ? "page" : undefined}
          className={`flex items-center gap-2 rounded-2xl border-2 px-5 py-2.5 font-titulo text-lg font-extrabold ${aba === k ? "border-contorno bg-acao text-acao-texto shadow-[3px_3px_0_var(--sombra)]" : "border-linha bg-superficie"}`}
        >
          <Icone aria-hidden className="size-5" /> {nome}
        </Link>
      ))}
    </nav>
  );

  if (aba === "triagem") {
    const grupo = texto(sp.grupo);
    const nicho = texto(sp.nicho);
    const t = await triagem(banco, { grupo: grupo || undefined, nicho: nicho || undefined });
    const filtroLink = (troca: Record<string, string>) => {
      const p = new URLSearchParams(Object.entries({ aba: "triagem", grupo, nicho, ...troca }).filter(([, v]) => v));
      return `/operacao/metas?${p}`;
    };
    return (
      <>
        <Cabecalho titulo="Operação" descricao="Triagem: todo lead que vocês trazem com a IA cai no monte. Puxe os seus (ou passe para alguém) e trabalhe em Prospectar." />
        <AbasOperacao atual="/operacao/metas" />
        {abas}
        {t.total > 0 && (
          <div className="mb-3 space-y-2 text-sm">
            {(
              [
                ["grupo", "Grupo", t.grupos, grupo],
                ["nicho", "Nicho", t.nichos, nicho],
              ] as const
            ).map(([k, rotulo, itens, atual]) => (
              <div key={k} className="flex flex-wrap items-center gap-1.5">
                <span className="w-14 font-bold text-tinta-suave">{rotulo}</span>
                <Link href={filtroLink({ [k]: "" })} className={`rounded-full border-2 px-3 py-0.5 font-bold ${!atual ? "border-contorno bg-acao text-acao-texto" : "border-linha"}`}>
                  Todos
                </Link>
                {itens.map((g) => (
                  <Link key={g.nome} href={filtroLink({ [k]: g.nome })} className={`rounded-full border-2 px-3 py-0.5 font-bold ${atual === g.nome ? "border-contorno bg-acao text-acao-texto" : "border-linha"}`}>
                    {g.nome} ({g.n})
                  </Link>
                ))}
              </div>
            ))}
          </div>
        )}
        <Triagem
          leads={t.lista.slice(0, 600).map((l) => ({
            id: l.id,
            empresa: l.empresa,
            nicho: l.nicho,
            cidade: l.cidade,
            bairro: l.bairro,
            porque: l.porque,
            origem: l.origem,
            fone: foneBonito((l.whatsapp || l.telefone || "").replace(/\D/g, "").replace(/^55(\d{10,11})$/, "$1")),
          }))}
          pessoas={t.pessoas}
          euId={eu.id}
          grupo={grupo}
          nicho={nicho}
          puxar={acaoPuxar}
          distribuir={acaoDistribuir}
        />
      </>
    );
  }

  // ── METAS ──
  const [p, metas, atividades] = await Promise.all([painelMetas(banco, agora), listarMetas(banco), atividadesDaEquipe(banco, agora)]);
  const quem = texto(sp.quem);
  const quemId = p.pessoas.some((a) => a.id === quem) ? quem : null;
  const daGrade = metas.filter((m) => m.pessoaId === quemId);
  const valor = (tipo: TipoMeta, periodo: PeriodoMeta) => daGrade.find((m) => m.tipo === tipo && m.periodo === periodo)?.alvo ?? "";
  const nenhuma = p.equipe.metas.length === 0 && p.pessoas.every((a) => a.metas.length === 0);

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Metas: o placar de hoje, da semana e do mês. Conta sozinho pelo que vocês registram nos leads." />
      <AbasOperacao atual="/operacao/metas" />
      {abas}

      {nenhuma && (
        <p className="mb-4 rounded-2xl border-2 border-dashed border-linha p-4 text-center">
          Nenhuma meta ainda. Preencha a grade <b>Definir metas</b> lá embaixo (ex.: 30 contatos por dia) e salve.
        </p>
      )}

      {/* o placar da equipe: hoje, semana, mês lado a lado */}
      {!nenhuma && (
        <section aria-label="Placar da equipe" className="grid gap-3 lg:grid-cols-3">
          {PERIODOS_META.map((periodo) => {
            const minhas = p.equipe.metas.filter((m) => m.periodo === periodo);
            return (
              <div key={periodo} className="rounded-2xl border-2 border-contorno bg-superficie p-4 shadow-[4px_4px_0_var(--sombra)]">
                <h2 className="mb-3 font-titulo text-xl font-extrabold">{TITULO_PERIODO[periodo]} · equipe</h2>
                {minhas.length ? (
                  <ul className="space-y-3">
                    {minhas.map((m) => (
                      <Meta key={m.id} m={m} agora={agora} grande />
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-tinta-suave">Sem meta da equipe para {TITULO_PERIODO[periodo].toLowerCase()}.</p>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* cada pessoa */}
      <section aria-label="Cada pessoa" className="mt-4 grid gap-3 md:grid-cols-2">
        {p.pessoas.map((a) => (
          <div key={a.id} className="rounded-2xl border-2 border-linha bg-superficie p-4">
            <div className="mb-3 flex items-center gap-3">
              <Avatar nome={a.nome} foto={a.fotoUrl} tamanho="size-10" />
              <div className="min-w-0 flex-1">
                <p className="font-titulo text-lg font-extrabold">{primeiro(a.nome)}</p>
                <p className="text-xs text-tinta-suave">
                  Hoje: <b>{a.hoje.contatos}</b> contatos · <b>{a.hoje.respostas}</b> respostas · <b>{a.hoje.reunioes}</b> reuniões · {a.leadsAtivos} leads ativos
                </p>
              </div>
              <Link href={`/operacao/relatorios?periodo=semana&pessoa=${a.id}`} className="text-xs font-bold underline">
                relatório
              </Link>
            </div>
            {a.metas.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {a.metas.map((m) => (
                  <Meta key={m.id} m={m} agora={agora} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-tinta-suave">Sem metas próprias.</p>
            )}
          </div>
        ))}
      </section>

      {/* definir: uma grade simples */}
      <section id="definir" aria-label="Definir metas" className="mt-6 scroll-mt-4 rounded-2xl border-2 border-contorno bg-superficie p-4">
        <h2 className="font-titulo text-xl font-extrabold">Definir metas</h2>
        <p className="mb-3 text-sm text-tinta-suave">Escolha de quem, escreva os números e salve. Deixe vazio para não ter meta.</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {[{ id: "", nome: "Equipe toda" }, ...p.pessoas].map((a) => (
            <Link
              key={a.id || "equipe"}
              href={`/operacao/metas${a.id ? `?quem=${a.id}` : ""}#definir`}
              scroll={false}
              className={`rounded-full border-2 px-4 py-1.5 text-sm font-bold ${(a.id || null) === quemId ? "border-contorno bg-acao text-acao-texto" : "border-linha"}`}
            >
              {a.id ? primeiro(a.nome) : a.nome}
            </Link>
          ))}
        </div>
        <Formulario key={quemId ?? "equipe"} acao={acaoSalvarMetasGrade} textoBotao="Salvar metas" manterCampos className="space-y-3">
          <input type="hidden" name="quem" value={quemId ?? ""} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="text-left text-xs text-tinta-suave uppercase">
                  <th className="py-1">O quê</th>
                  <th className="py-1">Por dia</th>
                  <th className="py-1">Por semana</th>
                  <th className="py-1">Por mês</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {TIPOS_GRADE.map((tipo) => (
                  <tr key={tipo}>
                    <td className="py-1.5 pr-2 font-bold">{NOMES_META[tipo]}</td>
                    {PERIODOS_META.map((periodo) => (
                      <td key={periodo} className="py-1.5 pr-2">
                        <input
                          name={`m:${tipo}:${periodo}`}
                          type="number"
                          min={0}
                          max={100000}
                          defaultValue={valor(tipo, periodo)}
                          placeholder="—"
                          aria-label={`${NOMES_META[tipo]} ${periodo}`}
                          className={`${campo} w-24 tabular-nums`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Formulario>
      </section>

      {/* tarefas da equipe (fora dos leads) ficam guardadas aqui embaixo, fechadas */}
      <details className="mt-4 rounded-2xl border-2 border-linha bg-superficie p-4">
        <summary className="cursor-pointer font-extrabold">Tarefas da equipe ({atividades.filter((t) => !t.concluida).length} abertas)</summary>
        <Formulario acao={acaoNovaAtividade} textoBotao="Criar tarefa" className="my-3 flex flex-wrap items-end gap-3">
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
        <ul className="space-y-1">
          {atividades.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-sm">
              {t.concluida ? <span className="text-ok">✓</span> : <Formulario acao={acaoConcluirTarefa.bind(null, t.id)} textoBotao="Feito" textoEnviando="…" variante="discreto" />}
              <span className={`min-w-0 flex-1 ${t.concluida ? "text-tinta-suave line-through" : ""}`}>{t.titulo}</span>
              <span className="text-xs text-tinta-suave">{primeiro(p.pessoas.find((a) => a.id === t.usuarioId)?.nome ?? "")}</span>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
