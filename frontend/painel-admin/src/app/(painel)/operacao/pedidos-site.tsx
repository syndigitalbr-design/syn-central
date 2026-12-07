import Link from "next/link";
import { Flame, MessageCircle } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { haQuanto } from "@/lib/formato";
import type { PedidoSite } from "@/lib/site/pedidos";
import { whatsappLegivel } from "@/lib/site/lead";
import { acaoJaChamei } from "./acoes";

/**
 * Faixa de URGENTES no topo da Operação (05/12/2026): quem pediu contato pelo site e ainda não foi
 * chamado. Some sozinha quando alguém clica em "Já chamei", registra o contato ou marca a tarefa feita.
 */
export function PedidosDoSite({ pedidos, agora, linkFicha }: { pedidos: PedidoSite[]; agora: Date; linkFicha: (id: string) => string }) {
  if (pedidos.length === 0) return null;
  const n = pedidos.length;
  return (
    <section
      aria-label="Pedidos do site esperando contato"
      className="mb-4 rounded-painel border-2 border-contorno bg-falha/15 p-3 shadow-[4px_4px_0_var(--sombra)]"
    >
      <h2 className="mb-2 flex items-center gap-2 font-titulo text-lg font-extrabold">
        <span className="relative flex size-3" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-falha opacity-75" />
          <span className="relative inline-flex size-3 rounded-full bg-falha" />
        </span>
        <Flame aria-hidden className="size-5 text-falha" />
        {n === 1 ? "1 pessoa pediu contato pelo site" : `${n} pessoas pediram contato pelo site`}: chame agora!
      </h2>
      <ul className="space-y-2">
        {pedidos.map((p) => {
          const num = p.whatsapp?.replace(/\D/g, "") ?? "";
          const minutos = Math.floor((agora.getTime() - p.desde.getTime()) / 60_000);
          return (
            <li key={p.contatoId} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-2 border-contorno bg-superficie px-3 py-2">
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-bold">
                  <Link href={linkFicha(p.contatoId)} scroll={false} className="hover:underline">
                    {p.nome ?? "Sem nome"}
                  </Link>
                  <span className="font-normal text-tinta-suave"> · {p.negocio}</span>
                </p>
                <p className="text-xs">
                  <span className={`font-bold ${minutos >= 30 ? "text-falha" : ""}`}>Pediu {haQuanto(p.desde, agora)}</span>
                  {p.interesse && <span className="text-tinta-suave"> · {p.interesse}</span>}
                  {num && <span className="text-tinta-suave"> · {whatsappLegivel(num)}</span>}
                  {p.repetido && <span className="text-tinta-suave"> · já era lead</span>}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {num && (
                  <a href={`https://wa.me/${num}`} target="_blank" rel="noreferrer" className="botao botao-primario px-3 py-1 text-sm">
                    <MessageCircle aria-hidden className="size-4" /> Chamar no WhatsApp
                  </a>
                )}
                <Formulario
                  acao={acaoJaChamei.bind(null, p.contatoId)}
                  textoBotao="✓ Já chamei"
                  textoEnviando="…"
                  variante="secundario"
                  className="[&_button]:px-3 [&_button]:py-1 [&_button]:text-sm"
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
