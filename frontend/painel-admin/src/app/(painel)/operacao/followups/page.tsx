import Link from "next/link";
import { asc } from "drizzle-orm";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { admins } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_ETAPA } from "@/lib/crm";
import { followupsAgrupados, NOMES_GRUPO, type GrupoFollowup } from "@/lib/crm-hoje";
import { AbasOperacao } from "../abas";
import { acaoAdiar, acaoApagarLeads, acaoColocarNaCadencia, acaoResponsavel } from "../acoes";
import { ListaEmLote } from "../lote";
import { listarCadencias } from "@/lib/crm-cadencias";

const ORDEM: GrupoFollowup[] = ["atrasados", "hoje", "amanha", "semana", "depois", "sem_proximo"];
const FAIXA: Partial<Record<GrupoFollowup, "amarelo" | "roxo" | "verde">> = { atrasados: "roxo", hoje: "amarelo", amanha: "verde" };
/** O que fazer em cada grupo (02/12/2026: a tela estava confusa). */
const EXPLICA: Record<GrupoFollowup, string> = {
  atrasados: "Era para ter falado com eles e ainda não falou. Comece por aqui.",
  hoje: "Combinado para hoje. Fale com eles e anote em Registrar contato (na ficha).",
  amanha: "Para amanhã. Dá para adiantar se sobrar tempo.",
  semana: "Ainda nesta semana.",
  depois: "Mais para frente: não precisa fazer nada agora.",
  sem_proximo: "Leads ativos sem data para o próximo contato. Abra a ficha e marque quando falar de novo, para ninguém ser esquecido.",
};
const quando = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Operação → Follow-ups (etapa 4): leads ativos agrupados pela data do próximo contato, com ações em lote. */
export default async function Followups() {
  await exigirAdmin();
  const banco = await db();
  const [grupos, equipe, cadencias] = await Promise.all([
    followupsAgrupados(banco),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
    listarCadencias(banco).then((cs) => cs.filter((c) => c.ativa).map((c) => ({ id: c.id, nome: c.nome }))),
  ]);
  const nome = new Map(equipe.map((a) => [a.id, a.nome.trim().split(/\s+/)[0]]));
  const vazios = ORDEM.every((g) => grupos[g].length === 0);

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Follow-ups: quem precisa de retorno e quando. Marque vários para adiar ou trocar o responsável de uma vez." />
      <AbasOperacao atual="/operacao/followups" />
      <div className="mb-4 rounded-painel border-2 border-linha bg-superficie-2 p-4 text-sm">
        <p className="font-bold">Como usar</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
          <li>Aqui estão os leads que precisam de um retorno, separados por quando: atrasados, hoje, amanhã…</li>
          <li>Clique no nome para abrir a ficha, fale com a pessoa e use <b>Registrar contato</b>: ele marca quando falar de novo e o lead muda de grupo sozinho.</li>
          <li>Para cuidar de vários de uma vez, marque as caixinhas: dá para adiar, passar para outra pessoa, colocar numa cadência ou apagar.</li>
        </ol>
      </div>
      {vazios && <p className="text-tinta-suave">Nenhum lead ativo no momento.</p>}
      <div className="space-y-4">
        {ORDEM.filter((g) => grupos[g].length).map((g) => (
          <Painel key={g} faixa={FAIXA[g]} titulo={`${NOMES_GRUPO[g]} (${grupos[g].length})`} descricao={EXPLICA[g]}>
            <ListaEmLote
              equipe={equipe}
              adiar={acaoAdiar}
              responsavel={acaoResponsavel}
              cadencias={cadencias}
              colocar={acaoColocarNaCadencia}
              apagar={acaoApagarLeads}
              itens={grupos[g].map((l) => ({
                id: l.id,
                conteudo: (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <Link href={`/operacao?lead=${l.id}`} className="font-bold hover:underline">
                      {l.empresa}
                    </Link>
                    <span className="text-xs text-tinta-suave">
                      {NOMES_ETAPA[l.etapa]}
                      {l.proximoFollowupEm ? ` · ${quando(l.proximoFollowupEm)}` : ""}
                      {l.responsavelId ? ` · ${nome.get(l.responsavelId) ?? "—"}` : ""}
                    </span>
                  </div>
                ),
              }))}
            />
          </Painel>
        ))}
      </div>
    </>
  );
}
