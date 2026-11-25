"use client";

import { useContext, useState, useTransition, type ReactNode } from "react";
import { GripVertical } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";

type Item = { id: string; nome: string; conteudo: ReactNode };

/**
 * Lista de Clientes que dá para reordenar (24/11/2026): arraste pela alça ⋮⋮ (mouse ou dedo) ou
 * use as setas ↑ ↓ com a alça selecionada. A ordem é salva na hora e aparece igual para todos.
 * Só ativa na ordem "a nossa" e sem filtros (com filtro, a ordem não faria sentido).
 */
export function ListaArrastavel({ itens, ativo, salvar }: { itens: Item[]; ativo: boolean; salvar: (ids: string[]) => Promise<Resultado> }) {
  const somenteLeitura = useContext(SomenteLeitura);
  const podeArrastar = ativo && !somenteLeitura;
  const idsServidor = itens.map((i) => i.id).join(",");
  const [ordem, setOrdem] = useState<string[]>(itens.map((i) => i.id));
  const [visto, setVisto] = useState(idsServidor);
  // outra pessoa reordenou (ou entrou cliente novo): acompanha o servidor
  if (visto !== idsServidor) {
    setVisto(idsServidor);
    setOrdem(itens.map((i) => i.id));
  }
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [, comecar] = useTransition();
  const porId = new Map(itens.map((i) => [i.id, i]));
  const lista = ordem.map((id) => porId.get(id)).filter((i): i is Item => !!i);

  const mover = (id: string, para: number) => {
    const atual = ordem.filter((x) => x !== id);
    atual.splice(Math.max(0, Math.min(para, atual.length)), 0, id);
    if (atual.join(",") === ordem.join(",")) return;
    setOrdem(atual);
    comecar(async () => {
      const r = await salvar(atual);
      setErro(r?.erro ?? null);
    });
  };

  return (
    <>
      {erro && <p className="mb-2 text-sm font-semibold text-falha">{erro}</p>}
      <ul className="cartao @container divide-y-2 divide-dashed divide-linha overflow-hidden">
        {lista.map((item, i) => (
          <li
            key={item.id}
            className={`flex items-stretch transition-colors ${arrastando === item.id ? "opacity-40" : ""} ${sobre === item.id && arrastando !== item.id ? "bg-acao/15" : ""}`}
            onDragOver={(e) => {
              if (!arrastando) return;
              e.preventDefault();
              setSobre(item.id);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (arrastando && arrastando !== item.id) mover(arrastando, ordem.filter((x) => x !== arrastando).indexOf(item.id) + (ordem.indexOf(arrastando) < ordem.indexOf(item.id) ? 1 : 0));
              setArrastando(null);
              setSobre(null);
            }}
          >
            {podeArrastar && (
              <button
                type="button"
                draggable
                aria-label={`Mover ${item.nome} (use as setas para cima e para baixo)`}
                title="Arraste para mudar a ordem"
                className="grid w-8 shrink-0 cursor-grab place-items-center text-tinta-suave hover:bg-superficie-2 hover:text-tinta active:cursor-grabbing"
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", item.id);
                  setArrastando(item.id);
                }}
                onDragEnd={() => {
                  setArrastando(null);
                  setSobre(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp" && i > 0) {
                    e.preventDefault();
                    mover(item.id, i - 1);
                  } else if (e.key === "ArrowDown" && i < lista.length - 1) {
                    e.preventDefault();
                    mover(item.id, i + 1);
                  }
                }}
              >
                <GripVertical aria-hidden className="size-5" />
              </button>
            )}
            <div className="min-w-0 flex-1">{item.conteudo}</div>
          </li>
        ))}
      </ul>
    </>
  );
}
