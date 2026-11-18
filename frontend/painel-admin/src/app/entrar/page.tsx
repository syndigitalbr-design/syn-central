import { Lock } from "lucide-react";
import { FormularioEntrar } from "./formulario";

export default function Entrar() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      {/* formas de fundo, só decoração */}
      <span aria-hidden className="absolute -top-20 -left-20 size-72 rounded-full border-2 border-contorno bg-[#211d3a]" />
      <span aria-hidden className="absolute -right-12 bottom-8 size-44 rotate-12 rounded-[44px] border-2 border-contorno bg-acao/80" />
      <span aria-hidden className="absolute right-[16%] top-[10%] size-12 rounded-full border-2 border-contorno bg-secundaria" />

      <div className="relative w-full max-w-sm">
        <div className="cartao space-y-6 p-7">
          <h1 className="text-3xl font-extrabold">Entrar</h1>
          <FormularioEntrar />
        </div>
        <div className="mt-6 flex items-center justify-center gap-3 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-contorno bg-superficie px-3 py-1 font-bold shadow-[2px_2px_0_var(--sombra)]">
            <Lock aria-hidden className="size-3.5" strokeWidth={3} />
            Acesso restrito
          </span>
          <span className="font-titulo text-lg font-extrabold tracking-wide">SynGroup</span>
        </div>
      </div>
    </main>
  );
}
