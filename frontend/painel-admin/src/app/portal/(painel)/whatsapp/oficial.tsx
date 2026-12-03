import { CircleCheck, Clock, ShieldCheck } from "lucide-react";
import { Formulario } from "@/components/formulario";
import type { clinicaWhatsapp } from "@/db/schema";
import { IconeWhatsapp } from "../ui";
import { acaoAtivarNumeroOficial, acaoPedirCodigoOficial } from "./acoes";

type W = typeof clinicaWhatsapp.$inferSelect;
const QUALIDADE: Record<string, string> = {
  GREEN: "alta",
  YELLOW: "média",
  RED: "baixa",
};

/**
 * WhatsApp do cliente na API oficial (03/12/2026, etapa 7). Sem QR: a SYN cadastra o número e a Meta
 * manda um código por SMS (ou ligação) para o celular da clínica, que a própria clínica digita aqui.
 * Nada de abrir a Meta.
 */
export function WhatsappOficial({ w }: { w: W }) {
  const ativo = w.metaStatus === "CONNECTED";
  const esperandoCodigo = !!w.metaPhoneNumberId && !ativo;
  return (
    <section className="cartao mt-4 p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-4">
        {w.foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto do WhatsApp da empresa
          <img
            src={w.foto}
            alt=""
            className="size-16 rounded-full object-cover"
          />
        ) : (
          <IconeWhatsapp className="size-16" />
        )}
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-lg font-semibold text-tinta">
            {w.metaNumero ?? "Seu número no WhatsApp oficial"}
          </p>
          {w.metaNome && (
            <p className="text-sm text-tinta-media">
              Aparece como: {w.metaNome}
            </p>
          )}
          <p
            className={`mt-0.5 inline-flex items-center gap-1.5 text-sm ${ativo ? "text-verde-suave" : "text-tinta-media"}`}
          >
            {ativo ? (
              <CircleCheck className="size-4" />
            ) : (
              <Clock className="size-4" />
            )}
            {ativo
              ? "Conectado pela API oficial do WhatsApp"
              : esperandoCodigo
                ? "Falta digitar o código"
                : "A SYN está preparando o seu número"}
          </p>
        </div>
      </div>

      {ativo && (
        <div className="mt-6 space-y-2 border-t border-linha pt-5 text-sm text-tinta-media">
          <p className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-4" /> Conexão oficial da Meta: não cai
            e não precisa do celular ligado.
          </p>
          {w.metaQualidade && (
            <p>
              Qualidade do número na Meta:{" "}
              {QUALIDADE[w.metaQualidade] ?? w.metaQualidade}.
            </p>
          )}
          <p>Para trocar de número ou desligar, fale com a SYN.</p>
        </div>
      )}

      {esperandoCodigo && (
        <div className="mt-6 border-t border-linha pt-5">
          <h2 className="text-lg font-semibold text-tinta">
            Digite o código que chegou no celular
          </h2>
          <p className="mt-1 max-w-xl text-sm text-tinta-media">
            A Meta mandou um código de 6 números por SMS (ou ligação) para{" "}
            {w.metaNumero ?? "o número da empresa"}. Digite aqui e pronto: o
            WhatsApp oficial liga na hora.
          </p>
          <Formulario
            acao={acaoAtivarNumeroOficial}
            textoBotao="Ativar meu WhatsApp"
            textoEnviando="Ativando…"
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-tinta">
                Código
              </span>
              <input
                name="codigo"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                className="w-40 rounded-xl border border-linha bg-superficie px-3 py-2.5 text-lg tracking-[0.3em]"
              />
            </label>
          </Formulario>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-tinta-media">
            Não chegou?
            <Formulario
              acao={acaoPedirCodigoOficial.bind(null, "SMS")}
              textoBotao="Mandar por SMS de novo"
              textoEnviando="Pedindo…"
              variante="discreto"
            />
            <Formulario
              acao={acaoPedirCodigoOficial.bind(null, "VOICE")}
              textoBotao="Receber por ligação"
              textoEnviando="Pedindo…"
              variante="discreto"
            />
          </div>
        </div>
      )}

      {!w.metaPhoneNumberId && (
        <p className="mt-6 border-t border-linha pt-5 text-sm text-tinta-media">
          Assim que a SYN cadastrar o seu número, a Meta manda um código por SMS
          para o celular da empresa. Quando chegar, é só voltar nesta tela e
          digitar.
        </p>
      )}
    </section>
  );
}
