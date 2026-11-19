import { Fragment } from "react";
import { analisarWhatsapp, type Pedaco } from "@/lib/texto-whatsapp";

/** Texto de mensagem com a formatação do WhatsApp (*negrito*, _itálico_, ~riscado~, `mono`). */
export function TextoWhatsapp({ texto }: { texto: string }) {
  return <p className="whitespace-pre-wrap break-words">{desenhar(analisarWhatsapp(texto))}</p>;
}

function desenhar(pedacos: Pedaco[]) {
  return pedacos.map((p, i) => {
    if (typeof p === "string") return <Fragment key={i}>{p}</Fragment>;
    const dentro = desenhar(p.filhos);
    switch (p.tipo) {
      case "negrito":
        return <strong key={i}>{dentro}</strong>;
      case "italico":
        return <em key={i}>{dentro}</em>;
      case "riscado":
        return <s key={i}>{dentro}</s>;
      case "mono":
        return (
          <code key={i} className="rounded bg-superficie px-1 font-mono text-[0.9em]">
            {dentro}
          </code>
        );
    }
  });
}
