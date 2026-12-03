"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import type { Resultado } from "@/components/formulario";
import {
  BOTOES_POR_CANAL,
  CANAIS_PROSPECCAO,
  type CanalProspeccao,
  NOMES_CANAL_PROSPECCAO,
} from "@/lib/crm-funil-base";

/**
 * Peças do funil de prospecção que rodam no navegador (03/12/2026):
 * - "Prospectando por": o canal da vez (fica guardado neste navegador) e os botões mudam conforme ele;
 * - botões rápidos em cada lead (Mandei, Respondeu, Sem interesse, Não atendeu…).
 */
const CHAVE = "syn.funil.canal";
const ouvir = (f: () => void) => {
  window.addEventListener("storage", f);
  return () => window.removeEventListener("storage", f);
};
const lerCanal = () =>
  (localStorage.getItem(CHAVE) as CanalProspeccao | null) ?? "whatsapp";
const useCanal = () =>
  useSyncExternalStore(ouvir, lerCanal, () => "whatsapp" as CanalProspeccao);

export function CanalDaVez() {
  const canal = useCanal();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-bold">Prospectando por:</span>
      {CANAIS_PROSPECCAO.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => {
            localStorage.setItem(CHAVE, c);
            window.dispatchEvent(new StorageEvent("storage"));
          }}
          aria-pressed={canal === c}
          className={`rounded-full border-2 px-3 py-1 font-bold ${canal === c ? "border-contorno bg-acao text-acao-texto shadow-[2px_2px_0_var(--sombra)]" : "border-linha-forte"}`}
        >
          {NOMES_CANAL_PROSPECCAO[c]}
        </button>
      ))}
    </div>
  );
}

const amanha10h = () => {
  const d = new Date(Date.now() + 86_400_000);
  return `${d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}T10:00`;
};

export function BotoesRapidos({
  id,
  registrar,
}: {
  id: string;
  registrar: (
    id: string,
    canal: string,
    resultado: string,
    quando?: string,
  ) => Promise<Resultado>;
}) {
  const canal = useCanal();
  const [indo, comecar] = useTransition();
  const [aviso, setAviso] = useState<Resultado>(null);
  const [reuniao, setReuniao] = useState<string | null>(null);
  const fazer = (resultado: string, quando?: string) =>
    comecar(async () => {
      setAviso(await registrar(id, canal, resultado, quando));
      setReuniao(null);
    });
  if (reuniao !== null)
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-bold">Reunião em:</span>
        <input
          type="datetime-local"
          value={reuniao}
          onChange={(e) => setReuniao(e.target.value)}
          className="rounded-lg border-2 border-contorno bg-superficie px-2 py-1"
        />
        <button
          type="button"
          disabled={indo || !reuniao}
          onClick={() => fazer("agendou", reuniao)}
          className="rounded-full border-2 border-contorno bg-acao px-2.5 py-1 font-bold text-acao-texto"
        >
          Marcar
        </button>
        <button
          type="button"
          onClick={() => setReuniao(null)}
          className="rounded-full px-2 py-1 font-bold text-tinta-suave hover:underline"
        >
          Cancelar
        </button>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-1">
      {BOTOES_POR_CANAL[canal].map((b) => (
        <button
          key={b.resultado}
          type="button"
          disabled={indo}
          onClick={() =>
            b.resultado === "agendou"
              ? setReuniao(amanha10h())
              : fazer(b.resultado)
          }
          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold hover:bg-superficie-2 disabled:opacity-50 ${
            b.resultado === "nao_interessado" ||
            b.resultado === "numero_invalido"
              ? "border-falha/40 text-falha"
              : b.resultado === "interessado" ||
                  b.resultado === "agendou" ||
                  b.resultado === "respondeu" ||
                  b.resultado === "atendeu"
                ? "border-ok/50 text-ok"
                : "border-linha-forte"
          }`}
        >
          {b.nome}
        </button>
      ))}
      {indo && <span className="text-[11px] text-tinta-suave">gravando…</span>}
      {!indo && aviso?.erro && (
        <span className="text-[11px] font-bold text-falha">{aviso.erro}</span>
      )}
    </div>
  );
}
