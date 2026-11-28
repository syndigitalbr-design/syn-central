import Link from "next/link";
import { ArrowRight, Lock, Smartphone } from "lucide-react";
import { AjudaQr } from "./suporte";

/**
 * "Conecte o WhatsApp primeiro" (28/11/2026): aparece no lugar de Conversas, CRM, Relatórios e dos
 * números do Início para quem pulou o QR e nunca conectou um WhatsApp. Nada de número inventado.
 */
export function WhatsappPrimeiro({ oQue, clinicaNome }: { oQue: string; clinicaNome: string }) {
  return (
    <section className="cartao relative mx-auto max-w-2xl overflow-hidden p-6 text-center sm:p-10">
      <span aria-hidden className="pointer-events-none absolute -top-20 left-1/2 size-64 -translate-x-1/2 rounded-full bg-[#25d366]/15 blur-3xl" />
      <div className="relative">
        <span className="relative mx-auto grid size-16 place-items-center rounded-2xl bg-[#25d366]/15 text-[#16a34a]">
          <Smartphone className="size-8" />
          <span className="absolute -right-1.5 -bottom-1.5 grid size-7 place-items-center rounded-full border-2 border-superficie bg-tinta text-superficie">
            <Lock className="size-3.5" />
          </span>
        </span>
        <h1 className="mt-5 font-titulo text-[22px] font-semibold tracking-tight text-tinta sm:text-[26px]">Conecte o WhatsApp para ver {oQue}</h1>
        <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-tinta-media">
          Tudo aqui vem das conversas do WhatsApp da empresa. Assim que ele estiver conectado, as informações aparecem sozinhas e a IA começa a atender.
        </p>
        <Link
          href="/whatsapp"
          className="syn-brilho mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#2f6bff] to-[#1d4ed8] px-6 py-3 text-[14px] font-semibold text-white shadow-[0_8px_22px_-10px_rgb(37_99_235/0.9)]"
        >
          Conectar o WhatsApp agora <ArrowRight className="size-4" />
        </Link>
        <p className="mt-3 text-xs text-tinta-suave">Leva menos de um minuto: é só escanear um QR Code com o celular da empresa.</p>
        <div className="mt-6 text-left">
          <AjudaQr clinicaNome={clinicaNome} />
        </div>
      </div>
    </section>
  );
}
