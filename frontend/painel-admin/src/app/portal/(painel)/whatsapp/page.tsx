import { CircleCheck } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { telefone } from "@/lib/formato";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { AjudaQr } from "../suporte";
import { IconeWhatsapp } from "../ui";
import { acaoDesconectarCliente } from "./acoes";
import { QrCliente } from "./qr";
import { WhatsappOficial } from "./oficial";
import { eq } from "drizzle-orm";
import { clinicaWhatsapp } from "@/db/schema";

/** WhatsApp: conectado (número, foto e Desconectar) ou o QR com os 3 passos e o suporte. */
export default async function WhatsappCliente() {
  const c = await exigirCliente();
  const cfg = await configuracaoCliente(await db(), c.clinicaId);
  const conectado = cfg?.whatsapp === "conectado";
  // API oficial da Meta (03/12/2026): sem QR; o código do SMS é digitado aqui
  if (cfg?.conexao === "meta") {
    const [w] = await (
      await db()
    )
      .select()
      .from(clinicaWhatsapp)
      .where(eq(clinicaWhatsapp.clinicaId, c.clinicaId));
    return (
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">
          WhatsApp
        </h1>
        {w && <WhatsappOficial w={w} />}
      </div>
    );
  }
  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">
        WhatsApp
      </h1>
      <section className="cartao mt-4 p-6 sm:p-8">
        {conectado ? (
          <>
            <div className="flex flex-wrap items-center gap-4">
              {cfg?.foto ? (
                // eslint-disable-next-line @next/next/no-img-element -- foto do WhatsApp da empresa
                <img
                  src={cfg.foto}
                  alt=""
                  className="size-16 rounded-full object-cover"
                />
              ) : (
                <IconeWhatsapp className="size-16" />
              )}
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-lg font-semibold text-tinta">
                  {cfg?.numero ? telefone(cfg.numero) : "Número conectado"}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-verde-suave">
                  <CircleCheck className="size-4" /> Conectado
                </p>
              </div>
            </div>
            <div className="mt-6 border-t border-linha pt-5">
              <p className="max-w-xl text-sm text-tinta-media">
                Ao desconectar, a IA para de responder e o aparelho sai de
                “Aparelhos conectados” no seu celular. As conversas continuam
                guardadas aqui.
              </p>
              <Formulario
                acao={acaoDesconectarCliente}
                textoBotao="Desconectar WhatsApp"
                textoEnviando="Desconectando…"
                variante="secundario"
                className="mt-3 flex flex-col items-start gap-2"
                confirmar="Desconectar o WhatsApp? A IA para de responder na hora. Para voltar, é só escanear o QR Code de novo."
              />
            </div>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-tinta">
              Conecte o WhatsApp da empresa
            </h2>
            <p className="mt-1 mb-6 max-w-xl text-sm text-tinta-media">
              Escaneie o QR Code com o celular da empresa. Leva menos de um
              minuto.
            </p>
            <QrCliente />
            <div className="mt-6">
              <AjudaQr clinicaNome={c.clinicaNome} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
