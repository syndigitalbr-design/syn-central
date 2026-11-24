"use client";

import { useContext, useState, useTransition } from "react";
import { PowerOff } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";

/** Letras sem confusão (sem I, L, O, Q). */
const LETRAS = "ABCDEFGHJKMNPRSTUVWXYZ";
const novoCodigo = () => Array.from({ length: 4 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join("");

/**
 * Botão de emergência: desliga a IA de TODOS os clientes e do Controle. Para não ser por engano,
 * pede para digitar 4 letras sorteadas na hora (23/11/2026).
 */
export function DesligarTodasIas({ ligadas, desligar }: { ligadas: number; desligar: (codigo: string, digitado: string) => Promise<Resultado> }) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [digitado, setDigitado] = useState("");
  const [resultado, setResultado] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  const confere = !!codigo && digitado.trim().toUpperCase() === codigo;

  return (
    <div className="flex flex-col items-end gap-2">
      {!codigo && (
        <button
          type="button"
          className="botao botao-perigo"
          disabled={somenteLeitura || ligadas === 0}
          title={ligadas === 0 ? "Nenhuma IA ligada agora" : undefined}
          onClick={() => {
            setResultado(null);
            setDigitado("");
            setCodigo(novoCodigo());
          }}
        >
          <PowerOff aria-hidden className="size-4" strokeWidth={3} /> Desligar todas as IAs{ligadas > 0 ? ` (${ligadas})` : ""}
        </button>
      )}
      {codigo && (
        <form
          role="alertdialog"
          aria-label="Confirmar desligar todas as IAs"
          className="w-full max-w-md space-y-2 rounded-xl border-2 border-falha bg-falha/10 p-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (!confere) return;
            const c = codigo;
            comecar(async () => {
              const r = await desligar(c, digitado);
              setResultado(r);
              if (r?.ok) setCodigo(null);
            });
          }}
        >
          <p className="font-semibold">
            Tem certeza? A IA para de responder em <strong>todos</strong> os clientes e no Controle ({ligadas}{" "}
            {ligadas === 1 ? "ligada" : "ligadas"} agora). As mensagens continuam sendo gravadas, e depois é preciso ligar de novo uma por uma.
          </p>
          <p>
            Para confirmar, digite as letras{" "}
            <span className="select-none rounded-lg border-2 border-contorno bg-superficie px-2 py-0.5 font-mono text-base font-extrabold tracking-[0.3em]">
              {codigo}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={digitado}
              onChange={(e) => setDigitado(e.target.value.toUpperCase().slice(0, 4))}
              aria-label="Letras de confirmação"
              autoFocus
              autoComplete="off"
              className="w-28 rounded-lg border-2 border-contorno bg-superficie px-2 py-1 font-mono text-base font-bold uppercase tracking-[0.3em]"
            />
            <button type="submit" className="botao botao-perigo px-3 py-1 text-sm" disabled={!confere || indo}>
              {indo ? "Desligando…" : "Sim, desligar todas"}
            </button>
            <button type="button" onClick={() => setCodigo(null)} className="rounded-full px-3 py-1 font-bold text-tinta-suave hover:bg-superficie-2 hover:text-tinta">
              Cancelar
            </button>
          </div>
        </form>
      )}
      {resultado?.erro && <Aviso tipo="erro">{resultado.erro}</Aviso>}
      {resultado?.ok && <Aviso tipo="ok">{resultado.ok}</Aviso>}
    </div>
  );
}
