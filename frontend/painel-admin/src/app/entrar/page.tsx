import { connection } from "next/server";
import { Lock } from "lucide-react";
import { FormularioEntrar } from "./formulario";

/**
 * Tela de entrar do admin. 03/12/2026 (pedido do Matheus): monta a cada visita (antes era montada uma
 * vez só, no build, sem banco, e ficava sempre com as cores padrão) e usa as cores escolhidas em
 * Configurações → Aparência e o mesmo estilo de visual do painel.
 */
export default async function Entrar() {
  await connection();
  const { estiloAdmin } = await import("@/lib/estilo");
  const estilo = await estiloAdmin();
  return (
    <div data-estilo={estilo} data-login-raiz className="contents">
      <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
        {/* formas de fundo, só decoração */}
        <span
          aria-hidden
          className="absolute -top-20 -left-20 size-72 rounded-full border-2 border-contorno bg-lateral"
        />
        <span
          aria-hidden
          className="absolute -right-12 bottom-8 size-44 rotate-12 rounded-[44px] border-2 border-contorno bg-acao/80"
        />
        <span
          aria-hidden
          className="absolute right-[16%] top-[10%] size-12 rounded-full border-2 border-contorno bg-secundaria"
        />

        <div className="relative w-full max-w-sm">
          <div className="cartao space-y-6 p-7">
            <h1 data-some className="text-3xl font-extrabold">Entrar</h1>
            <FormularioEntrar />
          </div>
          <div data-some className="mt-6 flex items-center justify-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-contorno bg-superficie px-3 py-1 font-bold shadow-[2px_2px_0_var(--sombra)]">
              <Lock aria-hidden className="size-3.5" strokeWidth={3} />
              Acesso restrito
            </span>
            <span className="font-titulo text-lg font-extrabold tracking-wide">
              SynGroup
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
