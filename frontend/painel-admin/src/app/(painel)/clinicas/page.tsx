import Link from "next/link";
import { Plus } from "lucide-react";
import { Cabecalho, Sinal } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { listarClinicas } from "@/lib/clinicas";
import { nomeNicho, nomeStatus, sinalWhatsapp } from "@/lib/rotulos";

export default async function Clinicas() {
  await exigirAdmin();
  const lista = await listarClinicas(await db());

  return (
    <>
      <Cabecalho
        titulo="Clínicas"
        descricao="Cada clínica com o WhatsApp, o grupo do Telegram e a IA. Verde é funcionando."
        acoes={
          <Link
            href="/clinicas/nova"
            className="inline-flex items-center gap-2 rounded-campo bg-acao px-4 py-2 text-sm font-semibold text-white hover:bg-acao-escura"
          >
            <Plus aria-hidden className="size-4" /> Nova clínica
          </Link>
        }
      />

      {lista.length === 0 ? (
        <div className="rounded-painel border border-dashed border-linha-forte px-6 py-12 text-center">
          <p className="font-titulo text-lg font-semibold">Nenhuma clínica ainda</p>
          <p className="mx-auto mt-1 max-w-sm text-tinta-suave">
            Cadastre a primeira clínica para conectar o WhatsApp dela e ligar a IA.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-linha rounded-painel border border-linha bg-superficie">
          {lista.map((c) => {
            const [estadoWa, textoWa] = sinalWhatsapp[c.whatsapp];
            return (
              <li key={c.id}>
                <Link
                  href={`/clinicas/${c.id}`}
                  className="grid gap-3 px-5 py-4 hover:bg-papel/60 md:grid-cols-[1fr_auto] md:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-titulo text-[17px] font-semibold">{c.nome}</p>
                    <p className="text-sm text-tinta-suave">
                      {nomeNicho(c.nicho)}, {nomeStatus(c.status).toLowerCase()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-1">
                    <Sinal estado={estadoWa} rotulo={`WhatsApp: ${textoWa.toLowerCase()}`} />
                    <Sinal
                      estado={c.telegram ? "ok" : "apagado"}
                      rotulo={c.telegram ? "Telegram ligado" : "Sem Telegram"}
                    />
                    <Sinal estado={c.ia ? "ok" : "apagado"} rotulo={c.ia ? "IA ligada" : "IA desligada"} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
