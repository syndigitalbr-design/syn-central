import Link from "next/link";
import { ArrowLeft, CircleCheck, Info } from "lucide-react";
import { db } from "@/db";
import { telefone } from "@/lib/formato";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { AjudaQr } from "../suporte";
import { FaixasDiagonais } from "../ui";
import { QrCliente } from "./qr";

/** Conecte seu WhatsApp (layout SYN): QR + os 3 passos + o aviso embaixo. */
export default async function WhatsappCliente() {
  const c = await exigirCliente();
  const cfg = await configuracaoCliente(await db(), c.clinicaId);
  const conectado = cfg?.whatsapp === "conectado";
  return (
    <section className="cartao relative overflow-hidden p-6 sm:p-8">
      <FaixasDiagonais />
      <span aria-hidden className="pointer-events-none absolute -bottom-10 -left-10 h-40 w-32 bg-gradient-to-tr from-[#2563eb] to-transparent [clip-path:polygon(0_0,100%_100%,0_100%)]" />
      <div className="relative">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-tinta-media hover:text-tinta">
          <ArrowLeft className="size-3.5" /> Voltar para o painel
        </Link>
        <h1 className="mt-6 font-titulo text-[26px] font-semibold tracking-tight text-tinta">{conectado ? "Seu WhatsApp está conectado" : "Conecte seu WhatsApp"}</h1>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-tinta-media">
          {conectado
            ? `${cfg?.numero ? `O número ${telefone(cfg.numero)} está conectado.` : "Seu WhatsApp está conectado."} Se um dia aparecer "desconectado", volte aqui e escaneie o QR Code de novo.`
            : "Escaneie o QR Code abaixo para vincular seu número e começar a usar o atendimento com IA."}
        </p>
        <div className="mt-6">
          {conectado ? (
            <p className="inline-flex items-center gap-2 rounded-full border border-[#22c55e]/50 bg-[#22c55e]/10 px-4 py-2 text-sm font-semibold text-verde-suave">
              <CircleCheck className="size-4" /> Conectado
            </p>
          ) : (
            <QrCliente />
          )}
        </div>
        {!conectado && (
          <div className="mt-6 max-w-2xl">
            <AjudaQr clinicaNome={c.clinicaNome} />
          </div>
        )}
        <p className="mt-8 flex max-w-xl items-center gap-3 rounded-xl border border-linha bg-superficie/80 px-4 py-3 text-[12.5px] text-tinta-media">
          <Info className="size-6 shrink-0 text-[#3b82f6]" />
          Após conectar, o sistema já começará a responder seus clientes automaticamente.
        </p>
      </div>
    </section>
  );
}
