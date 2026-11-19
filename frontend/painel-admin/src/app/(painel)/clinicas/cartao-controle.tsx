import Link from "next/link";
import { and, count, gte, isNotNull, isNull, max, sql } from "drizzle-orm";
import { ChevronRight, Lock, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { mensagens, recursosControle } from "@/db/schema";
import { haQuanto } from "@/lib/formato";
import { hojeBrasilia } from "@/lib/periodo";

/**
 * Cartão fixo no topo da lista de Clínicas: a área Controle (interna da SYN).
 * Não é uma clínica, não tem filtro nem botão de excluir. Visual de "sala de máquinas".
 */
export async function CartaoControle() {
  const banco = await db();
  const inicioDoDia = new Date(`${hojeBrasilia(new Date())}T00:00:00-03:00`);
  const [[r], [m]] = await Promise.all([
    banco
      .select({
        total: count(),
        grupos: sql<number>`count(*) filter (where ${recursosControle.tipo} = 'grupo_whatsapp')`,
        instancias: sql<number>`count(*) filter (where ${recursosControle.tipo} = 'instancia')`,
      })
      .from(recursosControle)
      .where(isNull(recursosControle.excluidoEm)),
    banco
      .select({ hoje: count(), ultima: max(mensagens.criadaEm) })
      .from(mensagens)
      .where(and(isNotNull(mensagens.recursoId), gte(mensagens.criadaEm, inicioDoDia))),
  ]);
  const partes = [
    `${r.total} ${r.total === 1 ? "recurso" : "recursos"}`,
    Number(r.grupos) ? `${r.grupos} ${Number(r.grupos) === 1 ? "grupo" : "grupos"} WhatsApp` : null,
    Number(r.instancias) ? `${r.instancias} ${Number(r.instancias) === 1 ? "instância" : "instâncias"}` : null,
    `${m.hoje} ${m.hoje === 1 ? "mensagem" : "mensagens"} hoje${m.ultima ? ` (última ${haQuanto(new Date(m.ultima))})` : ""}`,
  ].filter(Boolean);

  return (
    <Link
      href="/controle"
      className="group mb-3 flex items-center gap-3 rounded-painel border-[3px] border-[#35d6b0] bg-[#211d3a] px-4 py-3 text-white shadow-[4px_4px_0_var(--sombra)] transition-transform hover:-translate-y-0.5"
    >
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-[#35d6b0] bg-[#2d2752] text-[#35d6b0]">
        <ShieldCheck className="size-6" strokeWidth={2.5} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2">
          <span className="font-titulo text-lg font-extrabold">Controle</span>
          <span className="text-sm text-white/70">interno da SYN</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#35d6b0] px-2 text-[11px] font-extrabold text-[#35d6b0]">
            <Lock aria-hidden className="size-3" strokeWidth={3} /> só sócios
          </span>
        </span>
        <span className="block truncate text-sm text-white/80">{partes.join(" · ")}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-[#35d6b0] transition-transform group-hover:translate-x-0.5" strokeWidth={3} />
    </Link>
  );
}
