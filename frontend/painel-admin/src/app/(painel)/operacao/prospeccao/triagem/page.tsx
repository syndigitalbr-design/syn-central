import Link from "next/link";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { triagem } from "@/lib/crm-triagem";
import { foneBonito } from "@/lib/prospeccao-ia";
import { AbasOperacao } from "../../abas";
import { acaoDistribuir, acaoPuxar } from "../../acoes";
import { Triagem } from "../../metas/triagem";
import { PassosProspeccao } from "../../passos";

const texto = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * Operação → Prospecção → 2. TRIAGEM (09/12/2026: saiu de Metas para ficar junto da prospecção).
 * O monte de leads sem dono (o que todo mundo trouxe com a IA); cada um puxa os seus.
 */
export default async function TriagemProspeccao({ searchParams }: PageProps<"/operacao/prospeccao/triagem">) {
  const eu = await exigirAdmin();
  const sp = await searchParams;
  const banco = await db();
    const grupo = texto(sp.grupo);
    const nicho = texto(sp.nicho);
    const t = await triagem(banco, { grupo: grupo || undefined, nicho: nicho || undefined });
    const filtroLink = (troca: Record<string, string>) => {
      const p = new URLSearchParams(Object.entries({ grupo, nicho, ...troca }).filter(([, v]) => v));
      return `/operacao/prospeccao/triagem${p.size ? `?${p}` : ""}`;
    };
    return (
      <>
        <Cabecalho titulo="Operação" descricao="Triagem: todo lead que vocês trazem com a IA cai no monte. Puxe os seus (ou passe para alguém) e trabalhe em Prospectar." />
        <AbasOperacao atual="/operacao/prospeccao" />
        <PassosProspeccao atual="triagem" naTriagem={t.total} />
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
