import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { dataHora } from "@/lib/formato";
import { lerSincronia, sincroniaAtual } from "@/lib/sincronia-ia";
import { acaoConferirSincronia, acaoResolverAjuste } from "./acoes";

/**
 * Aba IA → "🔗 Prompt × Agenda" (10/12/2026): o que a IA achou de diferente entre o prompt publicado e a
 * aba Agenda / base de dados. Cada item: "Usar o do prompt" (o sistema corrige a Agenda) ou "Manter".
 */
export async function SincroniaPrompt({ clinicaId, publicado }: { clinicaId: string; publicado: string }) {
  const s = await lerSincronia(await db(), clinicaId);
  const atual = sincroniaAtual(s, publicado);
  const abertos = s?.ajustes.filter((a) => a.estado === "aberto") ?? [];
  const resolvidos = s?.ajustes.filter((a) => a.estado !== "aberto") ?? [];
  const tudoCerto = !!s && atual && !s.erro && abertos.length === 0;
  return (
    <section className={`mt-4 rounded-2xl border-2 p-4 ${abertos.length && atual ? "border-[#b4403a]" : tudoCerto ? "border-ok" : "border-contorno"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-titulo text-lg font-extrabold">🔗 Prompt × Agenda (tudo conectado)</h3>
          <p className="text-sm text-tinta-suave">
            Ao publicar, uma IA lê o prompt e confere com a aba <Link href={`/clinicas/${clinicaId}/agenda`} className="font-bold underline">Agenda</Link> e a base de dados. Os horários livres continuam calculados pelo sistema com a Agenda; por isso o que não bate aparece aqui para você decidir.
          </p>
        </div>
        {publicado.trim() && <Formulario acao={acaoConferirSincronia.bind(null, clinicaId)} textoBotao={s ? "Conferir de novo" : "Conferir agora"} textoEnviando="A IA está lendo…" variante="secundario" semRascunho />}
      </div>

      {!publicado.trim() ? (
        <p className="mt-3 text-sm text-tinta-suave">Publique um prompt para conferir.</p>
      ) : !s ? (
        <p className="mt-3 text-sm text-tinta-suave">Ainda não conferido. Clique em &quot;Conferir agora&quot; (ou publique o prompt).</p>
      ) : (
        <div className="mt-3 space-y-2 text-sm">
          {!atual && <p className="rounded-xl bg-superficie-2 px-3 py-2 font-bold">O prompt mudou desde a última conferência ({dataHora(new Date(s.em))}). Clique em &quot;Conferir de novo&quot;.</p>}
          {s.erro && <p className="rounded-xl bg-[#b4403a] px-3 py-2 font-bold text-white">A conferência não rodou: {s.erro}</p>}
          {tudoCerto && <p className="rounded-xl bg-ok px-3 py-2 font-bold text-white">✅ Tudo bate: o prompt, a Agenda e a base dizem a mesma coisa. (conferido em {dataHora(new Date(s.em))})</p>}
          {abertos.length > 0 && (
            <ul className="space-y-2">
              {abertos.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-contorno bg-superficie-2 px-3 py-2">
                  <p className="min-w-0 flex-1 basis-64">
                    <span className="mr-1">{a.tipo === "aviso" ? "⚠️" : "🔀"}</span>
                    {a.explicacao}
                  </p>
                  {a.tipo === "aviso" ? (
                    <Formulario acao={acaoResolverAjuste.bind(null, clinicaId, a.id, false)} textoBotao="Entendi" variante="secundario" semRascunho />
                  ) : (
                    <>
                      <Formulario acao={acaoResolverAjuste.bind(null, clinicaId, a.id, true)} textoBotao="Usar o do prompt" semRascunho />
                      <Formulario acao={acaoResolverAjuste.bind(null, clinicaId, a.id, false)} textoBotao="Manter a Agenda" variante="discreto" semRascunho />
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {resolvidos.length > 0 && (
            <details className="text-xs text-tinta-suave">
              <summary className="cursor-pointer font-bold">Já resolvidos ({resolvidos.length})</summary>
              <ul className="mt-1 space-y-1">
                {resolvidos.map((a) => (
                  <li key={a.id}>
                    {a.estado === "aplicado" ? "✓ Aplicado na Agenda" : "— Mantido"}: {a.explicacao}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
