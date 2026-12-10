import Link from "next/link";
import { db } from "@/db";
import { dataHora } from "@/lib/formato";
import { conversaDosGrupos, MODELOS_GRUPO } from "@/lib/grupos-cliente";

const STATUS = { enviando: "enviando…", enviado: "", silenciado: "não enviado (o n8n barrou)", erro: "não foi enviado" } as const;

/** Formata *negrito* e _itálico_ do WhatsApp. */
function TextoWhats({ texto }: { texto: string }) {
  const partes = texto.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
  return (
    <>
      {partes.map((p, i) =>
        p.startsWith("*") && p.endsWith("*") && p.length > 2 ? (
          <strong key={i}>{p.slice(1, -1)}</strong>
        ) : p.startsWith("_") && p.endsWith("_") && p.length > 2 ? (
          <em key={i}>{p.slice(1, -1)}</em>
        ) : (
          p
        ),
      )}
    </>
  );
}

/**
 * Conversas → GRUPOS DE AVISO (09/12/2026, pedido do Matheus): só os grupos de aviso do cliente,
 * com tudo o que o painel mandou em cada um, como numa conversa. Atualiza sozinho com a página.
 */
export async function ConversaDosGrupos({ clinicaId, grupoId }: { clinicaId: string; grupoId?: string }) {
  const { grupos, avisos } = await conversaDosGrupos(await db(), clinicaId, grupoId);
  const atual = grupos.find((g) => g.id === grupoId) ?? null;
  const base = `/clinicas/${clinicaId}/conversas?visao=grupos`;
  if (!grupos.length) {
    return (
      <div className="cartao p-6 text-center">
        <p className="text-lg font-extrabold">Este cliente ainda não tem grupo de aviso.</p>
        <p className="mt-1 text-sm text-tinta-suave">Crie o grupo de agenda ou o de alertas e os avisos aparecem aqui.</p>
        <Link href={`/clinicas/${clinicaId}/conversas?visao=config-grupos`} className="botao botao-primario mt-3 inline-flex">
          Criar grupo →
        </Link>
      </div>
    );
  }
  const nomeDe = (id: string) => grupos.find((g) => g.id === id)?.nome ?? "Grupo";
  return (
    <div className="grid gap-3 lg:h-full lg:grid-cols-[16rem_1fr]">
      <nav className="cartao overflow-y-auto p-2">
        <Link href={base} className={`block rounded-lg px-3 py-2 text-sm font-bold ${!atual ? "bg-acao" : "hover:bg-superficie-2"}`}>
          Todos os grupos ({grupos.length})
        </Link>
        {grupos.map((g) => (
          <Link key={g.id} href={`${base}&g=${g.id}`} className={`mt-1 block rounded-lg px-3 py-2 text-sm ${atual?.id === g.id ? "bg-acao font-bold" : "hover:bg-superficie-2"}`}>
            <span className="block font-bold">{g.nome}</span>
            <span className="text-xs text-tinta-suave">
              {g.modelo ? MODELOS_GRUPO[g.modelo].titulo : "Grupo de avisos"} · {g.enviados} avisos
            </span>
          </Link>
        ))}
        <Link href={`/clinicas/${clinicaId}/conversas?visao=config-grupos`} className="mt-2 block px-3 py-2 text-xs font-bold underline">
          Gerenciar grupos →
        </Link>
      </nav>
      <section className="cartao flex min-h-[20rem] flex-col overflow-hidden">
        <header className="border-b-2 border-dashed border-linha px-4 py-2.5">
          <h2 className="font-extrabold">{atual ? atual.nome : "Todos os grupos de aviso"}</h2>
          <p className="text-xs text-tinta-suave">{atual ? `Recebe: ${atual.avisos.join(", ") || "nada ligado"}` : "Tudo o que foi mandado nos grupos deste cliente, do mais antigo ao mais novo."}</p>
        </header>
        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto bg-superficie-2/40 px-3 py-3">
          {avisos.length === 0 ? (
            <p className="py-8 text-center text-sm text-tinta-suave">Nenhum aviso ainda. Quando acontecer algo no atendimento, ele aparece aqui.</p>
          ) : (
            <ol className="space-y-2">
              {avisos.map((a) => (
                <li key={a.id} className="ml-auto max-w-[85%] rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm">
                  {!atual && <p className="mb-1 text-xs font-bold text-tinta-suave">{nomeDe(a.recursoId)}</p>}
                  <p className="whitespace-pre-wrap">
                    <TextoWhats texto={a.texto || "(sem texto)"} />
                  </p>
                  <p className={`mt-1 text-right text-xs ${a.status === "erro" ? "font-bold text-falha" : "text-tinta-suave"}`}>
                    {dataHora(a.criadoEm)}
                    {STATUS[a.status] ? ` · ${STATUS[a.status]}` : ""}
                    {a.status === "erro" && a.detalhe ? ` (${a.detalhe})` : ""}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
