import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { lerFormulario } from "@/lib/formulario-cliente";
import { ResponderFormulario } from "@/components/formulario-cliente/responder";
import { CabecalhoTela } from "../ui";
import { acaoResponderFichaAgenda, acaoResponderFormulario } from "./acoes";

/**
 * FORMULÁRIOS no painel do cliente (09/12/2026): as perguntas que a SYN montou para este cliente.
 * Desde 10/12/2026 são dois: o Formulário e a Ficha da agenda (`?qual=agenda`).
 * Responde aos poucos (salva sozinho) e envia. Só os da empresa da sessão.
 */
export default async function FormularioCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const banco = await db();
  const [geral, agenda] = await Promise.all([lerFormulario(banco, c.clinicaId), lerFormulario(banco, c.clinicaId, "agenda")]);
  const lista = [
    { qual: "geral" as const, nome: "Formulário", f: geral && geral.status !== "rascunho" ? geral : null },
    { qual: "agenda" as const, nome: "Ficha da agenda", f: agenda && agenda.status !== "rascunho" ? agenda : null },
  ].filter((x) => x.f);
  const pedido = (await searchParams).qual;
  // o escolhido; senão o primeiro que falta responder; senão o primeiro
  const atual = lista.find((x) => x.qual === pedido) ?? lista.find((x) => x.f!.status === "enviado") ?? lista[0];
  const f = atual?.f ?? null;
  return (
    <div className="mx-auto max-w-3xl">
      <CabecalhoTela
        titulo={f ? f.titulo : "Formulários"}
        subtitulo="Suas respostas ensinam a IA a atender do seu jeito. Responda com calma: tudo fica salvo e dá para continuar depois."
      />
      {lista.length > 1 && (
        <nav aria-label="Formulários" className="mb-4 flex flex-wrap gap-2">
          {lista.map((x) => (
            <Link
              key={x.qual}
              href={`/formulario?qual=${x.qual}`}
              aria-current={x.qual === atual?.qual ? "page" : undefined}
              className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold ${x.qual === atual?.qual ? "border-tinta bg-tinta text-white" : "border-linha bg-superficie hover:bg-superficie-2"}`}
            >
              {x.nome}
              {x.f!.status === "enviado" ? (
                <span className="rounded-full bg-[#b4403a] px-2 text-[11px] text-white">responder</span>
              ) : (
                <span className="rounded-full bg-[#2f7d57] px-2 text-[11px] text-white">✓ enviado</span>
              )}
            </Link>
          ))}
        </nav>
      )}
      {!f ? (
        <div className="flex items-center gap-3 rounded-2xl border border-linha bg-superficie p-6 text-sm text-tinta-media">
          <ClipboardList aria-hidden className="size-6 shrink-0" /> Nenhum formulário para responder agora. Quando a SYN enviar um, ele aparece aqui e avisamos no menu.
        </div>
      ) : (
        <>
          {f.status === "respondido" && (
            <p className="mb-4 rounded-2xl bg-[#2f7d57]/10 px-4 py-3 text-sm text-tinta">
              ✓ Você já enviou as respostas. Se quiser mudar alguma coisa, mude aqui e clique em &quot;Atualizar respostas&quot;.
            </p>
          )}
          <ResponderFormulario
            key={atual!.qual}
            estrutura={f}
            inicial={f.respostas}
            salvar={atual!.qual === "agenda" ? acaoResponderFichaAgenda : acaoResponderFormulario}
            enviado={f.status === "respondido"}
          />
        </>
      )}
    </div>
  );
}
