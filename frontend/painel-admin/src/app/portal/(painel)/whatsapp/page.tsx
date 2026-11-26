import { CheckCircle2, Smartphone } from "lucide-react";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { situacaoCliente } from "@/lib/cliente/dados";
import { QrCliente } from "./qr";

const telefone = (n: string | null) => {
  const d = (n ?? "").replace(/\D/g, "").replace(/^55/, "");
  return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : n ?? "";
};

/** WhatsApp do cliente: se está conectado e, se não estiver, o QR para conectar de novo. */
export default async function WhatsappCliente() {
  const c = await exigirCliente();
  const s = await situacaoCliente(await db(), c.clinicaId);
  const conectado = s?.whatsapp === "conectado";
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-titulo text-2xl font-extrabold tracking-tight">WhatsApp</h1>
      <section className="cartao flex items-center gap-4 p-5">
        {s?.foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto do perfil do WhatsApp
          <img src={s.foto} alt="" className="size-14 rounded-full object-cover" />
        ) : (
          <span className="grid size-14 place-items-center rounded-full bg-superficie-2 text-tinta">
            <Smartphone className="size-6" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">{s?.nomePerfil || c.clinicaNome}</p>
          <p className="text-sm text-tinta-suave">{s?.numero ? telefone(s.numero) : "Número ainda não conectado"}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${conectado ? "bg-ok/15 text-ok" : "bg-falha/15 text-falha"}`}>
          {conectado && <CheckCircle2 className="size-4" />}
          {conectado ? "Conectado" : "Desconectado"}
        </span>
      </section>
      {conectado ? (
        <p className="cartao p-5 text-sm text-tinta-suave">
          Tudo certo: a IA está recebendo as mensagens do seu WhatsApp. Se um dia aparecer “desconectado”, volte aqui e conecte de novo pelo QR Code.
        </p>
      ) : (
        <section className="cartao p-5">
          <QrCliente />
        </section>
      )}
    </div>
  );
}
