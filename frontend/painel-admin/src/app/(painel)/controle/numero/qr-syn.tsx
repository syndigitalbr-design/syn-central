"use client";

import { useContext, useEffect, useState } from "react";
import { QrCode, RefreshCw } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { PerguntaNaLinha } from "@/components/pergunta-na-linha";
import { Aviso, Sinal } from "@/components/ui";
import { telefone } from "@/lib/formato";
import type { EstadoNumeroSyn } from "@/lib/controle-whatsapp";

/**
 * Conectar / trocar o número da SYN pelo QR Code. Enquanto o QR está na tela, confere a cada 3 s
 * se o celular já escaneou.
 */
export function QrSyn({
  inicial,
  estado,
  gerar,
}: {
  inicial: EstadoNumeroSyn;
  estado: () => Promise<EstadoNumeroSyn>;
  gerar: (trocar: boolean) => Promise<{ qr?: string; conectado?: boolean; erro?: string }>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [e, setE] = useState(inicial);
  const [qr, setQr] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [confirmarTroca, setConfirmarTroca] = useState(false);

  useEffect(() => {
    if (!qr) return;
    const t = setInterval(async () => {
      const novo = await estado();
      setE(novo);
      if (novo.status === "conectado") setQr(null);
    }, 3000);
    return () => clearInterval(t);
  }, [qr, estado]);

  async function pedir(trocar: boolean) {
    setPedindo(true);
    setErro(null);
    const r = await gerar(trocar);
    setPedindo(false);
    if (r.erro) setErro(r.erro);
    else if (r.qr) setQr(r.qr);
    else setE(await estado());
  }

  const conectado = e.status === "conectado";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Sinal
          estado={conectado ? "ok" : e.status === "sem_resposta" ? "falha" : "apagado"}
          rotulo={conectado ? "Conectado" : e.status === "sem_resposta" ? "Evolution sem resposta" : e.existe ? "Desconectado" : "Ainda não cadastrado"}
        />
        {conectado && (
          <p className="font-titulo text-xl font-extrabold">
            {e.numero ? telefone(e.numero) : "número conectado"}
            {e.nomePerfil && <span className="ml-2 text-base font-semibold text-tinta-suave">{e.nomePerfil}</span>}
          </p>
        )}
        {e.instancia && <span className="text-sm text-tinta-suave">conexão {e.instancia} na Evolution</span>}
      </div>

      {qr ? (
        <div className="flex flex-wrap items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- QR Code que a Evolution devolve */}
          <img src={qr} alt="QR Code para conectar o número da SYN" className="size-64 rounded-xl border-2 border-contorno bg-white p-2" />
          <ol className="max-w-sm list-decimal space-y-1 pl-5 text-sm">
            <li>No celular do número da SYN, abra o WhatsApp.</li>
            <li>Toque em ⋮ (ou Configurações) → Dispositivos conectados → Conectar dispositivo.</li>
            <li>Aponte a câmera para este QR Code. A tela muda sozinha quando conectar.</li>
            <li className="text-tinta-suave">O QR vale uns 40 segundos. Se expirar, gere outro.</li>
          </ol>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!conectado && (
            <button type="button" className="botao botao-primario" disabled={pedindo || somenteLeitura} onClick={() => pedir(false)}>
              <QrCode aria-hidden className="size-4" /> {pedindo ? "Gerando…" : "Gerar QR Code"}
            </button>
          )}
          {conectado && !confirmarTroca && (
            <button type="button" className="botao botao-secundario" disabled={pedindo || somenteLeitura} onClick={() => setConfirmarTroca(true)}>
              <RefreshCw aria-hidden className="size-4" /> Trocar número
            </button>
          )}
        </div>
      )}
      {confirmarTroca && (
        <PerguntaNaLinha
          pergunta="Trocar o número da SYN? O número atual é desconectado e aparece um QR Code para escanear com o celular novo. Os grupos criados por ele continuam existindo no WhatsApp."
          aoCancelar={() => setConfirmarTroca(false)}
          sim={
            <button
              type="button"
              className="botao botao-primario px-3 py-1 text-sm"
              disabled={pedindo}
              onClick={() => {
                setConfirmarTroca(false);
                void pedir(true);
              }}
            >
              Sim, trocar
            </button>
          }
        />
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
    </div>
  );
}
