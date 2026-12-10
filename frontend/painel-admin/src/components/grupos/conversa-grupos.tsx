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
 * A CONVERSA DOS GRUPOS de um cliente (10/12/2026): o que as pessoas escrevem, o que a IA responde e os
 * avisos do painel, como no WhatsApp. Mesma tela no admin (aba Grupos) e no painel do cliente (Grupos).
 * `base` = endereço da página (sem ?), `ancora` = parte da página para onde os links rolam.
 */
export async function ConversaGrupos({ clinicaId, grupoId, base, ancora = "", vazio }: { clinicaId: string; grupoId?: string; base: string; ancora?: string; vazio: string }) {
  const { grupos, itens } = await conversaDosGrupos(await db(), clinicaId, grupoId);
  const atual = grupos.find((g) => g.id === grupoId) ?? null;
  const sep = base.includes("?") ? "&" : "?";
  if (!grupos.length) {
    return (
      <div className="cartao p-6 text-center">
        <p className="text-lg font-extrabold">Ainda não tem grupo.</p>
        <p className="mt-1 text-sm text-tinta-suave">{vazio}</p>
      </div>
    );
  }
  const nomeDe = (id: string) => grupos.find((g) => g.id === id)?.nome ?? "Grupo";
  return (
    <div className="grid gap-3 lg:h-full lg:grid-cols-[16rem_1fr]">
      <nav className="cartao overflow-y-auto p-2">
        <Link href={`${base}${ancora}`} className={`block rounded-lg px-3 py-2 text-sm font-bold ${!atual ? "bg-acao" : "hover:bg-superficie-2"}`}>
          Todos os grupos ({grupos.length})
        </Link>
        {grupos.map((g) => (
          <Link key={g.id} href={`${base}${sep}g=${g.id}${ancora}`} className={`mt-1 block rounded-lg px-3 py-2 text-sm ${atual?.id === g.id ? "bg-acao font-bold" : "hover:bg-superficie-2"}`}>
            <span className="block font-bold">{g.nome}</span>
            <span className="text-xs text-tinta-suave">{g.modelo ? MODELOS_GRUPO[g.modelo].titulo : "Grupo de avisos"}</span>
          </Link>
        ))}
      </nav>
      <section className="cartao flex min-h-[20rem] flex-col overflow-hidden">
        <header className="border-b-2 border-dashed border-linha px-4 py-2.5">
          <h2 className="font-extrabold">{atual ? atual.nome : "Todos os grupos"}</h2>
          <p className="text-xs text-tinta-suave">{atual ? `Recebe: ${atual.avisos.join(", ") || "nada ligado"}` : "Tudo o que foi falado nos grupos, do mais antigo ao mais novo."}</p>
        </header>
        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto bg-superficie-2/40 px-3 py-3">
          {itens.length === 0 ? (
            <p className="py-8 text-center text-sm text-tinta-suave">Nenhuma mensagem ainda. Quando alguém escrever no grupo ou chegar um aviso, aparece aqui.</p>
          ) : (
            <ol className="space-y-2">
              {itens.map((a) => {
                const pessoa = a.lado === "pessoa";
                return (
                  <li
                    key={a.id}
                    className={`max-w-[85%] rounded-xl border-2 px-3 py-2 text-sm ${pessoa ? "mr-auto border-contorno bg-superficie" : a.lado === "ia" ? "ml-auto border-[#6d5bd0] bg-[#efeafd]" : "ml-auto border-contorno bg-[#e6f6ec]"}`}
                  >
                    <p className="mb-1 text-xs font-bold text-tinta-suave">
                      {a.lado === "ia" ? "🤖 IA" : pessoa ? `👤 ${a.quem}` : `🏷️ ${a.quem}`}
                      {!atual && ` · ${nomeDe(a.recursoId)}`}
                    </p>
                    <p className="whitespace-pre-wrap">
                      <TextoWhats texto={a.texto || "(sem texto)"} />
                    </p>
                    <p className={`mt-1 text-right text-xs ${a.status === "erro" ? "font-bold text-falha" : "text-tinta-suave"}`}>
                      {dataHora(a.criadoEm)}
                      {a.status && STATUS[a.status] ? ` · ${STATUS[a.status]}` : ""}
                      {a.status === "erro" && a.detalhe ? ` (${a.detalhe})` : ""}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
