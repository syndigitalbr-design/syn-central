"use client";

import { useTransition } from "react";
import { ETAPAS_CRM } from "@/db/schema";
import { NOMES_ETAPA, type Etapa } from "@/lib/crm";
import { acaoMoverEtapa } from "./acoes";

/** Muda a etapa do lead direto na ficha (07/12/2026): vale na hora no Pipeline. */
export function MudarEtapa({ id, etapa }: { id: string; etapa: Etapa }) {
  const [indo, comecar] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm font-bold">
      Etapa
      <select
        key={etapa}
        defaultValue={etapa}
        disabled={indo}
        onChange={(e) => {
          const nova = e.target.value as Etapa;
          comecar(() => acaoMoverEtapa(id, nova));
        }}
        className="rounded-full border-2 border-contorno bg-superficie px-3 py-1 text-sm"
      >
        {ETAPAS_CRM.map((e) => (
          <option key={e} value={e}>
            {NOMES_ETAPA[e]}
          </option>
        ))}
      </select>
      {indo && <span className="text-xs font-normal text-tinta-suave">salvando…</span>}
    </label>
  );
}
