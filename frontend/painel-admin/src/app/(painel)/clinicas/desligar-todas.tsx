"use client";

import { useContext, useState, useTransition } from "react";
import { Power, PowerOff } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";

/** Letras sem confusão (sem I, L, O, Q). */
const LETRAS = "ABCDEFGHJKMNPRSTUVWXYZ";
const novoCodigo = () => Array.from({ length: 4 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join("");

type Acao = (codigo: string, digitado: string) => Promise<Resultado>;

/**
 * Botão de emergência: desliga a IA de TODOS os clientes e do Controle. "Ligar de novo" (24/11/2026)
 * religa SÓ as que o botão desligou. Os dois pedem para digitar 4 letras sorteadas na hora.
 */
export function DesligarTodasIas({ ligadas, desligadas, desligar, religar }: { ligadas: number; desligadas: number; desligar: Acao; religar: Acao }) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [modo, setModo] = useState<"desligar" | "religar" | null>(null);
  const [codigo, setCodigo] = useState("");
  const [digitado, setDigitado] = useState("");
  const [resultado, setResultado] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  const confere = !!modo && digitado.trim().toUpperCase() === codigo;
  const abrir = (m: "desligar" | "religar") => {
    setResultado(null);
    setDigitado("");
    setCodigo(novoCodigo());
    setModo(m);
  };
  const desligando = modo === "desligar";

  return (
    <div className="flex flex-col items-end gap-2">
      {!modo && (
        <div className="flex flex-wrap justify-end gap-2">
          {desligadas > 0 && (
            <button type="button" className="botao botao-secundario" disabled={somenteLeitura} onClick={() => abrir("religar")}>
              <Power aria-hidden className="size-4" strokeWidth={3} /> Ligar de novo as {desligadas} desligadas
            </button>
          )}
          <button
            type="button"
            className="botao botao-perigo"
            disabled={somenteLeitura || ligadas === 0}
            title={ligadas === 0 ? "Nenhuma IA ligada agora" : undefined}
            onClick={() => abrir("desligar")}
          >
            <PowerOff aria-hidden className="size-4" strokeWidth={3} /> Desligar todas as IAs{ligadas > 0 ? ` (${ligadas})` : ""}
          </button>
        </div>
      )}
      {modo && (
        <form
          role="alertdialog"
          aria-label={desligando ? "Confirmar desligar todas as IAs" : "Confirmar ligar de novo"}
          className={`w-full max-w-md space-y-2 rounded-xl border-2 p-3 text-sm ${desligando ? "border-falha bg-falha/10" : "border-ok bg-ok/10"}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (!confere) return;
            const c = codigo;
            comecar(async () => {
              const r = await (desligando ? desligar : religar)(c, digitado);
              setResultado(r);
              if (r?.ok) setModo(null);
            });
          }}
        >
          <p className="font-semibold">
            {desligando ? (
              <>
                Tem certeza? A IA para de responder em <strong>todos</strong> os clientes e no Controle ({ligadas}{" "}
                {ligadas === 1 ? "ligada" : "ligadas"} agora). As mensagens continuam sendo gravadas. Depois dá para ligar de novo só essas.
              </>
            ) : (
              <>
                Ligar de novo as <strong>{desligadas}</strong> IAs que o botão de emergência desligou? Só essas voltam; as que já estavam
                desligadas antes continuam desligadas.
              </>
            )}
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
            <button type="submit" className={`botao ${desligando ? "botao-perigo" : "botao-primario"} px-3 py-1 text-sm`} disabled={!confere || indo}>
              {indo ? (desligando ? "Desligando…" : "Ligando…") : desligando ? "Sim, desligar todas" : "Sim, ligar de novo"}
            </button>
            <button type="button" onClick={() => setModo(null)} className="rounded-full px-3 py-1 font-bold text-tinta-suave hover:bg-superficie-2 hover:text-tinta">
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
