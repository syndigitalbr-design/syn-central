import Link from "next/link";
import { ArrowRight, Check, Crown, ExternalLink, Lock, Smartphone } from "lucide-react";
import { CONVITE, NOME_PLANO, PLANO_MINIMO, type RecursoPainel } from "@/lib/cliente/planos";
import { EMPRESA } from "@/lib/site/conteudo";
import { AjudaQr, FalarComSyn } from "./suporte";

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

/**
 * "Não está disponível no seu plano" (28/11/2026, pedido do Breno): o que o plano do cliente não
 * libera continua visível (com cadeado no menu). Ao abrir, aparece o que ele ganharia e o convite
 * para mudar de plano, pelo WhatsApp da SYN. `compacto` = cartão dentro de outra tela.
 */
export function RecursoBloqueado({
  recurso,
  planoAtual,
  clinicaNome,
  compacto = false,
}: {
  recurso: RecursoPainel;
  planoAtual: string | null | undefined;
  clinicaNome: string;
  compacto?: boolean;
}) {
  const convite = CONVITE[recurso];
  const plano = NOME_PLANO[PLANO_MINIMO[recurso]];
  const atual = planoAtual?.trim();
  return (
    <section className={`cartao relative overflow-hidden ${compacto ? "p-5 sm:p-6" : "mx-auto max-w-2xl p-6 text-center sm:p-10"}`}>
      <span aria-hidden className="pointer-events-none absolute -top-24 -right-10 size-72 rounded-full bg-[#f5b301]/15 blur-3xl" />
      <div className={`relative ${compacto ? "flex flex-wrap items-start gap-x-6 gap-y-4" : ""}`}>
        <span className={`relative grid size-14 shrink-0 place-items-center rounded-2xl bg-[#f5b301]/15 text-[#d99a00] ${compacto ? "" : "mx-auto size-16"}`}>
          <Crown className={compacto ? "size-7" : "size-8"} />
          <span className="absolute -right-1.5 -bottom-1.5 grid size-7 place-items-center rounded-full border-2 border-superficie bg-tinta text-superficie">
            <Lock className="size-3.5" />
          </span>
        </span>
        <div className={compacto ? "min-w-0 flex-1 basis-72" : ""}>
          <p className={`inline-flex items-center gap-1.5 rounded-full bg-[#f5b301]/15 px-3 py-1 text-[12px] font-semibold text-laranja-suave ${compacto ? "" : "mt-5"}`}>
            <Lock className="size-3" /> Disponível no plano {plano}
          </p>
          <h1 className={`mt-3 font-titulo font-semibold tracking-tight text-tinta ${compacto ? "text-[19px]" : "text-[22px] sm:text-[26px]"}`}>{convite.titulo}</h1>
          <p className={`mt-2 text-[14px] leading-relaxed text-tinta-media ${compacto ? "max-w-xl" : "mx-auto max-w-md"}`}>
            {atual ? <>O seu plano atual ({atual}) não inclui este recurso. </> : null}
            {convite.texto}
          </p>
          <ul className={`mt-4 grid gap-2 text-left text-[13.5px] text-tinta sm:grid-cols-2 ${compacto ? "" : "mx-auto max-w-lg"}`}>
            {convite.ganhos.map((g) => (
              <li key={g} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-[#16a34a]" strokeWidth={2.6} /> {g}
              </li>
            ))}
          </ul>
          <div className={`mt-6 flex flex-wrap items-center gap-3 ${compacto ? "" : "justify-center"}`}>
            <FalarComSyn
              mensagem={`Olá! Sou da ${clinicaNome} e quero mudar para o plano ${plano} para liberar: ${convite.titulo}.`}
              className="syn-brilho inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#f5b301] to-[#d99a00] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_22px_-10px_rgb(217_154_0/0.9)]"
            >
              Quero o {plano}
            </FalarComSyn>
            <a href={`${EMPRESA.site}/#planos`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-azul hover:underline">
              Comparar os planos <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
