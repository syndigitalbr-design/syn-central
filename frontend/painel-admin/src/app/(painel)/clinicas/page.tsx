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
            className="botao botao-primario"
          >
            <Plus aria-hidden className="size-4" /> Nova clínica
          </Link>
        }
      />

      {lista.length === 0 ? (
        <div className="rounded-painel border-2 border-dashed border-linha-forte bg-superficie/60 px-6 py-14 text-center">
          <p className="font-titulo text-lg font-semibold">Nenhuma clínica ainda</p>
          <p className="mx-auto mt-1 max-w-sm text-tinta-suave">
            Cadastre a primeira clínica para conectar o WhatsApp dela e ligar a IA.
          </p>
        </div>
      ) : (
        <ul className="cartao divide-y-2 divide-dashed divide-linha overflow-hidden">
          {lista.map((c) => {
            const [estadoWa, textoWa] = sinalWhatsapp[c.whatsapp];
            return (
              <li key={c.id}>
                <Link
                  href={`/clinicas/${c.id}`}
                  className="item-lista grid gap-3 px-5 py-4 md:grid-cols-[1fr_auto] md:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-titulo text-xl font-bold">{c.nome}</p>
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
