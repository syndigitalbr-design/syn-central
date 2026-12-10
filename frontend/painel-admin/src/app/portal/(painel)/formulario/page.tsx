import { ClipboardList } from "lucide-react";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { lerFormulario } from "@/lib/formulario-cliente";
import { ResponderFormulario } from "@/components/formulario-cliente/responder";
import { CabecalhoTela } from "../ui";
import { acaoResponderFormulario } from "./acoes";

/**
 * FORMULÁRIO no painel do cliente (09/12/2026): as perguntas que a SYN montou para este cliente.
 * Responde aos poucos (salva sozinho) e envia. Só o da empresa da sessão.
 */
export default async function FormularioCliente() {
  const c = await exigirCliente();
  const f = await lerFormulario(await db(), c.clinicaId);
  const disponivel = f && f.status !== "rascunho";
  return (
    <div className="mx-auto max-w-3xl">
      <CabecalhoTela
        titulo={disponivel ? f.titulo : "Formulários"}
        subtitulo="Suas respostas ensinam a IA a atender do seu jeito. Responda com calma: tudo fica salvo e dá para continuar depois."
      />
      {!disponivel ? (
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
          <ResponderFormulario estrutura={f} inicial={f.respostas} salvar={acaoResponderFormulario} enviado={f.status === "respondido"} />
        </>
      )}
    </div>
  );
}
