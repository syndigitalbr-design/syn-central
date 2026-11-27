import { asc, isNull } from "drizzle-orm";
import { MessageCircle, Send, Smartphone, Workflow } from "lucide-react";
import { Painel, Sinal } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { recursosControle } from "@/db/schema";

const TIPO = {
  instancia: { nome: "Instância", Icone: Smartphone },
  grupo_whatsapp: { nome: "Grupo WhatsApp", Icone: MessageCircle },
  grupo_telegram: { nome: "Grupo Telegram", Icone: Send },
  automacao: { nome: "Automação", Icone: Workflow },
} as const;

/** Recursos do Controle (só leitura por enquanto: criar/editar chega na fase 4). */
export default async function RecursosControle() {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const lista = await (await db())
    .select()
    .from(recursosControle)
    .where(isNull(recursosControle.excluidoEm))
    .orderBy(asc(recursosControle.tipo), asc(recursosControle.nome));
  const nomePorId = new Map(lista.map((r) => [r.id, r.nome]));

  return (
    <Painel faixa="verde" titulo="Recursos" descricao="O que é interno da SYN. Criar e editar por aqui chega na próxima etapa do Controle.">
      <ul className="divide-y-2 divide-dashed divide-linha">
        {lista.map((r) => {
          const { nome, Icone } = TIPO[r.tipo];
          const detalhe =
            r.tipo === "instancia"
              ? `Evolution: ${r.instancia}${(r.config as { provisoria?: boolean }).provisoria ? " (provisória, até chegar o chip da SYN)" : ""}`
              : r.tipo === "grupo_whatsapp"
                ? `${r.whatsappGrupoId ?? "grupo não ligado"}${r.recursoInstanciaId ? ` · fala pela ${nomePorId.get(r.recursoInstanciaId) ?? "instância"}` : ""}`
                : r.tipo === "grupo_telegram"
                  ? (r.telegramChatId ?? "grupo não ligado")
                  : "";
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno bg-secundaria text-[#211d3a]">
                <Icone className="size-4.5" strokeWidth={2.5} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {r.nome} <span className="text-sm font-semibold text-tinta-suave">· {nome}</span>
                </p>
                <p className="truncate text-sm text-tinta-suave">{detalhe}</p>
              </div>
              <Sinal estado={r.iaLigada ? "ok" : "apagado"} rotulo={r.iaLigada ? "IA ligada" : "IA desligada"} />
            </li>
          );
        })}
      </ul>
    </Painel>
  );
}
