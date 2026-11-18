import Link from "next/link";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { listarConversas, mensagensDaConversa } from "@/lib/conversas";
import { dataHora, hora, telefone } from "@/lib/formato";

const ORIGEM = { paciente: "Paciente", ia: "IA", humano: "Equipe da clínica" } as const;

export default async function AbaConversas({ params, searchParams }: PageProps<"/clinicas/[id]/conversas">) {
  const { id } = await params;
  const { c: selecionada } = await searchParams;
  await clinicaDaRota(id);
  const banco = await db();
  const lista = await listarConversas(banco, id);

  if (lista.length === 0) {
    return (
      <Painel>
        <p className="font-titulo text-lg font-semibold">Nenhuma conversa ainda</p>
        <p className="mt-1 max-w-prose text-tinta-suave">
          As conversas aparecem aqui quando o WhatsApp estiver conectado e o n8n começar a gravar os
          atendimentos no banco do painel.
        </p>
      </Painel>
    );
  }

  const atual = typeof selecionada === "string" ? lista.find((c) => c.id === selecionada) : undefined;
  const msgs = atual ? await mensagensDaConversa(banco, id, atual.id) : [];

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <ul className="cartao max-h-[70dvh] divide-y-2 divide-dashed divide-linha overflow-y-auto">
        {lista.map((c) => (
          <li key={c.id}>
            <Link
              href={`?c=${c.id}`}
              scroll={false}
              aria-current={c.id === atual?.id ? "true" : undefined}
              className={`item-lista block px-4 py-3 ${c.id === atual?.id ? "bg-superficie-2" : ""}`}
            >
              <p className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold">{c.nome ?? telefone(c.telefone)}</span>
                <span className="shrink-0 text-xs text-tinta-suave">{dataHora(c.ultimaMensagem ?? c.iniciadaEm)}</span>
              </p>
              <p className="text-sm text-tinta-suave">
                {c.nome && <>{telefone(c.telefone)}, </>}
                {c.mensagens} {c.mensagens === 1 ? "mensagem" : "mensagens"}
                {c.transferida && (
                  <span className="ml-1.5 inline-block rounded-full border-2 border-contorno bg-atencao px-2 text-xs font-bold text-[#1e1b3a]">
                    passou para humano
                  </span>
                )}
              </p>
            </Link>
          </li>
        ))}
      </ul>

      <Painel
        titulo={atual ? (atual.nome ?? telefone(atual.telefone)) : "Escolha uma conversa"}
        descricao={atual ? `Começou em ${dataHora(atual.iniciadaEm)}` : "Clique em um paciente para ler o histórico."}
      >
        {atual && (
          <ol className="space-y-3">
            {msgs.map((m) => {
              const doPaciente = m.direcao === "entrada";
              return (
                <li key={m.id} className={`flex ${doPaciente ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl border-2 border-contorno px-3.5 py-2 text-[15px] shadow-[2px_2px_0_var(--sombra)] ${
                      doPaciente ? "bg-superficie-2" : m.origem === "ia" ? "bg-acao/20" : "bg-atencao/25"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.texto}</p>
                    <p className="mt-1 text-xs text-tinta-suave">
                      {ORIGEM[m.origem]}, {hora(m.criadaEm)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Painel>
    </div>
  );
}
