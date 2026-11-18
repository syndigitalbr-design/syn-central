import { MarcaSyn } from "@/components/marca";
import { BotaoTema } from "@/components/tema";
import { FormularioEntrar } from "./formulario";

export default function Entrar() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      {/* formas de fundo, só decoração */}
      <span aria-hidden className="absolute -top-16 -left-16 size-64 rounded-full border-2 border-contorno bg-acao/25" />
      <span aria-hidden className="absolute -right-10 bottom-10 size-40 rotate-12 rounded-[40px] border-2 border-contorno bg-atencao/40" />
      <span aria-hidden className="absolute right-[18%] top-[12%] size-10 rounded-full border-2 border-contorno bg-ok/60" />

      <div className="absolute top-4 right-4">
        <BotaoTema />
      </div>

      <div className="relative w-full max-w-sm">
        <div className="mb-7 flex justify-center">
          <MarcaSyn />
        </div>
        <div className="cartao p-7">
          <h1 className="text-3xl font-extrabold">Entrar</h1>
          <p className="mb-6 text-tinta-suave">Clínicas, WhatsApp, IA e números num lugar só.</p>
          <FormularioEntrar />
        </div>
        <p className="mt-6 text-center text-sm text-tinta-suave">Acesso restrito aos sócios da Syngroup.</p>
      </div>
    </main>
  );
}
