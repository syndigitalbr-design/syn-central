"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Plus, RefreshCw, ScanLine, Settings } from "lucide-react";
import type { EstadoPareamento } from "@/lib/whatsapp-qr";
import { acaoCancelarPareamentoCliente, acaoEstadoPareamentoCliente, acaoIniciarPareamentoCliente } from "./acoes";

const PASSOS: [typeof Plus, string, string][] = [
  [Plus, "Abra o WhatsApp", "no seu celular"],
  [Settings, "Acesse Configurações >", "Dispositivos Conectados"],
  [ScanLine, "Escaneie o QR Code", ""],
];

/**
 * QR do WhatsApp no layout SYN: gera o QR sozinho ao abrir, pergunta o estado a cada 2 s e,
 * quando conecta, atualiza a tela. Mesma lógica do admin (lib/whatsapp-qr.ts), com o login da clínica.
 */
export function QrCliente() {
  const router = useRouter();
  const [e, setE] = useState<EstadoPareamento | null>(null);
  const [gerando, setGerando] = useState(false);
  const pediu = useRef(false);

  const gerar = useCallback(async () => {
    setGerando(true);
    setE(await acaoIniciarPareamentoCliente("qr"));
    setGerando(false);
  }, []);

  // ao abrir: usa o QR que já estiver aberto ou gera um
  useEffect(() => {
    void (async () => {
      const atual = await acaoEstadoPareamentoCliente();
      setE(atual);
      if (!pediu.current && atual.status !== "conectado" && !(atual.ativo && atual.qr)) {
        pediu.current = true;
        await gerar();
      }
    })();
    return () => {
      void acaoCancelarPareamentoCliente();
    };
  }, [gerar]);

  useEffect(() => {
    const t = setInterval(async () => {
      const novo = await acaoEstadoPareamentoCliente();
      setE(novo);
      if (novo.status === "conectado") {
        clearInterval(t);
        router.refresh();
      }
    }, 2000);
    return () => clearInterval(t);
  }, [router]);

  const conectado = e?.status === "conectado";
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
      <div className="grid size-[min(240px,72vw)] shrink-0 place-items-center rounded-2xl bg-white p-3 shadow-[0_0_0_6px_rgb(255_255_255/0.06),0_18px_40px_-20px_rgb(37_99_235/0.8)] sm:size-[200px]">
        {conectado ? (
          <CircleCheck className="size-16 text-[#22c55e]" />
        ) : e?.qr && e.ativo ? (
          // eslint-disable-next-line @next/next/no-img-element -- QR gerado na hora pela Evolution
          <img src={e.qr} alt="QR Code para conectar o WhatsApp" className="size-full" />
        ) : (
          <button type="button" onClick={gerar} disabled={gerando} className="flex flex-col items-center gap-2 text-xs font-semibold text-[#1d2b55]">
            <RefreshCw className={`size-7 ${gerando ? "animate-spin" : ""}`} />
            {gerando ? "Preparando o QR Code…" : e?.expirou ? "O QR venceu. Gerar outro" : "Gerar QR Code"}
          </button>
        )}
      </div>
      <ol className="relative w-full max-w-xs space-y-6 sm:w-auto before:absolute before:top-4 before:bottom-4 before:left-[15px] before:w-px before:bg-[#3b82f6]/40">
        {PASSOS.map(([Icone, a, b]) => (
          <li key={a} className="relative flex items-center gap-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-[#3b82f6]/70 bg-superficie text-azul">
              <Icone className="size-4" />
            </span>
            <span className="text-[13px] leading-snug text-tinta">
              {a}
              {b && (
                <>
                  <br />
                  {b}
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
      {e?.erro && <p className="w-full rounded-xl bg-[#ef4444]/10 px-4 py-3 text-sm text-vermelho-suave sm:max-w-xs">{e.erro}</p>}
    </div>
  );
}
