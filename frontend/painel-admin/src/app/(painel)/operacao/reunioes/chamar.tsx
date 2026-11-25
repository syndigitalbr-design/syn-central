"use client";

import { useContext, useState, useTransition } from "react";
import { BellRing } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";

/** "Chamar": escolhe quem da equipe recebe o aviso na tela para entrar na reunião. */
export function ChamarSocio({
  tarefaId,
  equipe,
  chamar,
}: {
  tarefaId: string;
  equipe: { id: string; nome: string; online: boolean }[];
  chamar: (tarefaId: string, ids: string[]) => Promise<Resultado>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [aberto, setAberto] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set(equipe.filter((a) => a.online).map((a) => a.id)));
  const [r, setR] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  if (somenteLeitura || !equipe.length) return null;
  return (
    <div className="relative">
      <button type="button" onClick={() => setAberto((a) => !a)} className="botao botao-secundario px-3 py-1 text-xs" aria-expanded={aberto}>
        <BellRing aria-hidden className="size-3.5" /> Chamar sócio
      </button>
      {aberto && (
        <div className="absolute right-0 bottom-full z-50 mb-1 w-64 space-y-2 rounded-xl border-2 border-contorno bg-superficie p-3 shadow-[3px_3px_0_var(--sombra)]">
          <p className="text-xs font-bold">Quem vai receber o aviso na tela?</p>
          {equipe.map((a) => (
            <label key={a.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={marcados.has(a.id)}
                onChange={() =>
                  setMarcados((m) => {
                    const n = new Set(m);
                    if (n.has(a.id)) n.delete(a.id);
                    else n.add(a.id);
                    return n;
                  })
                }
                className="size-4 accent-[var(--acao)]"
              />
              <span className={`size-2 rounded-full ${a.online ? "bg-ok" : "bg-apagado"}`} aria-hidden />
              {a.nome}
              <span className="text-xs text-tinta-suave">{a.online ? "online" : "fora (vê ao abrir, até 15 min)"}</span>
            </label>
          ))}
          <button
            type="button"
            disabled={indo || !marcados.size}
            onClick={() =>
              comecar(async () => {
                const x = await chamar(tarefaId, [...marcados]);
                setR(x);
                if (x?.ok) setAberto(false);
              })
            }
            className="botao botao-primario w-full justify-center px-3 py-1.5 text-sm"
          >
            {indo ? "Chamando…" : "Chamar agora"}
          </button>
          {r?.erro && <p className="text-xs font-bold text-falha">{r.erro}</p>}
        </div>
      )}
      {!aberto && r?.ok && <p className="mt-1 text-xs font-bold text-ok">{r.ok}</p>}
    </div>
  );
}
