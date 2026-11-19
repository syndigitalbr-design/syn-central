"use client";

import { useState } from "react";
import { MODOS, type Modo } from "@/lib/auditoria-modos";

const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";

/** Filtros do Arquivo: escolhe "ver por" (semana, mês, dia ou período) e quem fez. Envia pela URL. */
export function FiltroArquivo({
  modo: modoInicial,
  valores,
  quem,
  pessoas,
}: {
  modo: Modo;
  valores: Record<string, string>;
  quem: string | null;
  pessoas: { id: string; nome: string }[];
}) {
  const [modo, setModo] = useState<Modo>(modoInicial);
  return (
    <form method="get" className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="ver" value="arquivo" />
      <label className="grid gap-1 text-sm font-bold">
        Ver por
        <select name="modo" value={modo} onChange={(e) => setModo(e.target.value as Modo)} className={campo}>
          {MODOS.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {modo === "semana" && (
        <label className="grid gap-1 text-sm font-bold">
          Semana
          <input type="week" name="semana" defaultValue={valores.semana} className={campo} />
        </label>
      )}
      {modo === "mes" && (
        <label className="grid gap-1 text-sm font-bold">
          Mês
          <input type="month" name="mes" defaultValue={valores.mes} className={campo} />
        </label>
      )}
      {modo === "dia" && (
        <label className="grid gap-1 text-sm font-bold">
          Dia
          <input type="date" name="dia" defaultValue={valores.dia} className={campo} />
        </label>
      )}
      {modo === "periodo" && (
        <>
          <label className="grid gap-1 text-sm font-bold">
            De
            <input type="date" name="de" defaultValue={valores.de} className={campo} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            Até
            <input type="date" name="ate" defaultValue={valores.ate} className={campo} />
          </label>
        </>
      )}
      <label className="grid gap-1 text-sm font-bold">
        Quem fez
        <select name="quem" defaultValue={quem ?? ""} className={campo}>
          <option value="">Todos</option>
          {pessoas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="botao botao-primario px-4 py-1.5 text-sm">
        Filtrar
      </button>
    </form>
  );
}
