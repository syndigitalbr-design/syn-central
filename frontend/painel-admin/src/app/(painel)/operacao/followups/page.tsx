import Link from "next/link";
import { asc } from "drizzle-orm";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { admins } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_ETAPA } from "@/lib/crm";
import {
  followupsAgrupados,
  NOMES_GRUPO,
  type GrupoFollowup,
} from "@/lib/crm-hoje";
import { AbasOperacao } from "../abas";
import {
  acaoAdiar,
  acaoApagarLeads,
  acaoResponsavel,
} from "../acoes";
import { ListaEmLote } from "../lote";

const ORDEM: GrupoFollowup[] = [
  "atrasados",
  "hoje",
  "amanha",
  "semana",
  "depois",
  "sem_proximo",
];
const FAIXA: Partial<Record<GrupoFollowup, "amarelo" | "roxo" | "verde">> = {
  atrasados: "roxo",
  hoje: "amarelo",
  amanha: "verde",
};
/** O que fazer em cada grupo (02/12/2026: a tela estava confusa). */
const EXPLICA: Record<GrupoFollowup, string> = {
  atrasados: "Era para ter falado com eles e ainda não falou. Comece por aqui.",
  hoje: "Combinado para hoje. Fale com eles e anote em Registrar contato (na ficha).",
  amanha: "Para amanhã. Dá para adiantar se sobrar tempo.",
  semana: "Ainda nesta semana.",
  depois: "Mais para frente: não precisa fazer nada agora.",
  sem_proximo:
    "Leads ativos sem data para o próximo contato. Abra a ficha e marque quando falar de novo, para ninguém ser esquecido.",
};
const quando = (d: Date) =>
  d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const COR: Record<GrupoFollowup, string> = {
  atrasados: "border-falha text-falha",
  hoje: "border-atencao text-atencao",
  amanha: "border-ok text-ok",
  semana: "border-linha-forte",
  depois: "border-linha-forte",
  sem_proximo: "border-falha/60",
};
const ha = (d: Date, agora: Date) => {
  const dias = Math.floor((agora.getTime() - d.getTime()) / 86_400_000);
  return dias <= 0 ? "hoje" : dias === 1 ? "há 1 dia" : `há ${dias} dias`;
};
const wa = (t: string) => {
  const d = t.replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 || d.length === 11 ? `55${d}` : d}`;
};
const reais = (c: number) =>
  (c / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });

/** Operação → Follow-ups (etapa 4): leads ativos agrupados pela data do próximo contato, com ações em lote. */
export default async function Followups({
  searchParams,
}: PageProps<"/operacao/followups">) {
  await exigirAdmin();
  const sp = await searchParams;
  const quem = typeof sp.quem === "string" ? sp.quem : "";
  const grupoLead = typeof sp.grupo === "string" ? sp.grupo : "";
  // ?so=atrasados (vem da faixa "O que fazer hoje" do Dashboard, 04/12/2026): só esse grupo
  const so = ORDEM.find((g) => g === sp.so) ?? null;
  const agora = new Date();
  const banco = await db();
  const [todosGrupos, equipe] = await Promise.all([
    followupsAgrupados(banco),
    banco
      .select({ id: admins.id, nome: admins.nome })
      .from(admins)
      .orderBy(asc(admins.nome)),
  ]);
  const nome = new Map(
    equipe.map((a) => [a.id, a.nome.trim().split(/\s+/)[0]]),
  );
  // filtros (03/12/2026): por responsável e pelo grupo do lead (a "origem", ex.: lista colada)
  const nomesGrupoLead = [
    ...new Set(
      ORDEM.flatMap((g) =>
        todosGrupos[g].map((l) => l.origem?.trim() ?? ""),
      ).filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const passa = (l: (typeof todosGrupos)["hoje"][number]) =>
    (!quem ||
      (quem === "ninguem" ? !l.responsavelId : l.responsavelId === quem)) &&
    (!grupoLead || l.origem?.trim() === grupoLead);
  const grupos = Object.fromEntries(
    ORDEM.map((g) => [g, todosGrupos[g].filter(passa)]),
  ) as typeof todosGrupos;
  const vazios = ORDEM.every((g) => grupos[g].length === 0);
  const link = (mudar: Record<string, string>) => {
    const q = new URLSearchParams({
      ...(quem ? { quem } : {}),
      ...(grupoLead ? { grupo: grupoLead } : {}),
      ...mudar,
    });
    for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
    return `/operacao/followups${q.size ? `?${q}` : ""}`;
  };
  const chip = (ativo: boolean) =>
    `rounded-full border-2 px-3 py-1 font-bold ${ativo ? "border-contorno bg-acao text-acao-texto" : "border-linha-forte hover:bg-superficie-2"}`;

  return (
    <>
      <Cabecalho
        titulo="Operação"
        descricao="Follow-ups: quem precisa de retorno e quando. Marque vários para adiar ou trocar o responsável de uma vez."
      />
      <AbasOperacao atual="/operacao/followups" />
      <div className="mb-4 rounded-painel border-2 border-linha bg-superficie-2 p-4 text-sm">
        <p className="font-bold">Como usar</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
          <li>
            Aqui estão os leads que precisam de um retorno, separados por
            quando: atrasados, hoje, amanhã…
          </li>
          <li>
            Clique no nome para abrir a ficha, fale com a pessoa e use{" "}
            <b>Registrar contato</b>: ele marca quando falar de novo e o lead
            muda de grupo sozinho.
          </li>
          <li>
            Para cuidar de vários de uma vez, marque as caixinhas: dá para
            adiar, passar para outra pessoa ou apagar.
          </li>
        </ol>
      </div>
      {/* resumo: quantos em cada grupo, clicável (03/12/2026) */}
      <ul className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {ORDEM.map((g) => (
          <li key={g}>
            <a
              href={`#grupo-${g}`}
              className={`cartao block border-2 p-2.5 text-center ${grupos[g].length ? COR[g] : "opacity-50"}`}
            >
              <span className="block font-titulo text-2xl font-extrabold tabular-nums">
                {grupos[g].length}
              </span>
              <span className="block text-xs font-bold text-tinta">
                {NOMES_GRUPO[g]}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {/* filtros */}
      <div className="mb-4 space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-tinta-suave">Responsável:</span>
          <a href={link({ quem: "" })} className={chip(!quem)}>
            Todos
          </a>
          {equipe.map((a) => (
            <a
              key={a.id}
              href={link({ quem: a.id })}
              className={chip(quem === a.id)}
            >
              {nome.get(a.id)}
            </a>
          ))}
          <a
            href={link({ quem: "ninguem" })}
            className={chip(quem === "ninguem")}
          >
            Sem responsável
          </a>
        </div>
        {nomesGrupoLead.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-tinta-suave">Grupo:</span>
            <a href={link({ grupo: "" })} className={chip(!grupoLead)}>
              Todos
            </a>
            {nomesGrupoLead.map((g) => (
              <a
                key={g}
                href={link({ grupo: g })}
                className={chip(grupoLead === g)}
              >
                {g}
              </a>
            ))}
          </div>
        )}
      </div>
      {vazios && (
        <p className="text-tinta-suave">
          Nenhum lead ativo{" "}
          {quem || grupoLead ? "com esse filtro" : "no momento"}.
        </p>
      )}
      <div className="space-y-4">
        {so && (
          <p className="text-sm">
            Mostrando só <b>{NOMES_GRUPO[so]}</b>.{" "}
            <Link href={link({})} className="font-bold underline">
              Ver todos os grupos
            </Link>
          </p>
        )}
        {ORDEM.filter((g) => grupos[g].length && (!so || g === so)).map((g) => (
          <div key={g} id={`grupo-${g}`} className="scroll-mt-4">
            <Painel
              faixa={FAIXA[g]}
              titulo={`${NOMES_GRUPO[g]} (${grupos[g].length})`}
              descricao={EXPLICA[g]}
            >
              <ListaEmLote
                equipe={equipe}
                adiar={acaoAdiar}
                responsavel={acaoResponsavel}
                apagar={acaoApagarLeads}
                itens={grupos[g].map((l) => ({
                  id: l.id,
                  conteudo: (
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="min-w-0">
                        <Link
                          href={`/operacao?lead=${l.id}`}
                          className="font-bold hover:underline"
                        >
                          {l.empresa}
                        </Link>
                        <span className="block text-xs text-tinta-suave">
                          {[l.responsavel, l.nicho, l.cidade, l.origem]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded-full border border-linha-forte px-2 py-0.5 font-bold">
                          {NOMES_ETAPA[l.etapa]}
                        </span>
                        {l.valorMensalCentavos > 0 && (
                          <span className="rounded-full bg-ok/15 px-2 py-0.5 font-bold text-ok">
                            {reais(l.valorMensalCentavos)}/mês
                          </span>
                        )}
                        {l.proximoFollowupEm && (
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold ${g === "atrasados" ? "bg-falha/15 text-falha" : "bg-superficie-2"}`}
                          >
                            {g === "atrasados"
                              ? `atrasado ${ha(l.proximoFollowupEm, agora).replace("há ", "")}`
                              : quando(l.proximoFollowupEm)}
                          </span>
                        )}
                        <span className="text-tinta-suave">
                          último contato:{" "}
                          {l.ultimoContatoEm
                            ? ha(l.ultimoContatoEm, agora)
                            : "nunca"}
                        </span>
                        {l.responsavelId && (
                          <span className="text-tinta-suave">
                            · {nome.get(l.responsavelId) ?? "—"}
                          </span>
                        )}
                        {(l.whatsapp || l.telefone) && (
                          <a
                            href={wa((l.whatsapp || l.telefone)!)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-full bg-ok px-2 py-0.5 font-bold text-white"
                          >
                            WhatsApp ↗
                          </a>
                        )}
                      </span>
                    </div>
                  ),
                }))}
              />
            </Painel>
          </div>
        ))}
      </div>
    </>
  );
}
