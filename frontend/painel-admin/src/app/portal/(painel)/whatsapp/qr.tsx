"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, KeyRound, Plus, QrCode, RefreshCw, ScanLine, Settings, Smartphone } from "lucide-react";
import type { EstadoPareamento, Modo } from "@/lib/whatsapp-qr";
import { acaoCancelarPareamentoCliente, acaoEstadoPareamentoCliente, acaoIniciarPareamentoCliente } from "./acoes";

const PASSOS_QR: [typeof Plus, string, string][] = [
  [Plus, "Abra o WhatsApp", "no seu celular"],
  [Settings, "Toque em Configurações e em", "Aparelhos conectados"],
  [ScanLine, "Escaneie o QR Code", ""],
];
const PASSOS_CODIGO: [typeof Plus, string, string][] = [
  [Plus, "Abra o WhatsApp", "no celular da empresa"],
  [Settings, "Aparelhos conectados → Conectar aparelho", "→ Conectar com número de telefone"],
  [KeyRound, "Digite o código", "que aparece aqui ao lado"],
];
const formatarCodigo = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);

/**
 * QR do WhatsApp no layout SYN: gera o QR sozinho ao abrir, pergunta o estado a cada 2 s e,
 * quando conecta, atualiza a tela. Mesma lógica do admin (lib/whatsapp-qr.ts), com o login da clínica.
 * 09/12/2026: também conecta POR CÓDIGO (para quem não tem outro aparelho para ler o QR); se o número
 * da empresa não estiver cadastrado, a pessoa digita aqui mesmo.
 */
export function QrCliente() {
  const router = useRouter();
  const [e, setE] = useState<EstadoPareamento | null>(null);
  const [gerando, setGerando] = useState<Modo | null>(null);
  const [pedeNumero, setPedeNumero] = useState(false);
  const [numero, setNumero] = useState("");
  const pediu = useRef(false);

  const gerar = useCallback(async (modo: Modo = "qr", comNumero?: string) => {
    setGerando(modo);
    const r = await acaoIniciarPareamentoCliente(modo, comNumero);
    setE(r);
    if (modo === "codigo" && !r.erro) setPedeNumero(false);
    setGerando(null);
  }, []);

  // ao abrir: usa o QR/código que já estiver aberto ou gera um QR
  useEffect(() => {
    void (async () => {
      const atual = await acaoEstadoPareamentoCliente();
      setE(atual);
      if (!pediu.current && atual.status !== "conectado" && !atual.ativo) {
        pediu.current = true;
        await gerar("qr");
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
  const porCodigo = !!(e?.ativo && e.modo === "codigo" && e.codigo);
  const passos = porCodigo ? PASSOS_CODIGO : PASSOS_QR;

  function pedirCodigo() {
    if (e?.temNumero) return void gerar("codigo");
    setPedeNumero(true);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
        <div className="grid size-[min(240px,72vw)] shrink-0 place-items-center rounded-2xl bg-white p-3 sm:size-[200px]">
          {conectado ? (
            <CircleCheck className="size-16 text-[#2f7d57]" />
          ) : porCodigo ? (
            <div className="text-center text-[#1d2b55]">
              <p className="text-xs font-semibold">Seu código</p>
              <p className="mt-2 font-mono text-2xl font-extrabold tracking-[0.2em] select-all">{formatarCodigo(e?.codigo ?? "")}</p>
              {e?.numero && <p className="mt-2 text-[11px]">para o WhatsApp +{e.numero}</p>}
            </div>
          ) : e?.qr && e.ativo ? (
            // eslint-disable-next-line @next/next/no-img-element -- QR gerado na hora pela Evolution
            <img src={e.qr} alt="QR Code para conectar o WhatsApp" className="size-full" />
          ) : (
            <button type="button" onClick={() => gerar("qr")} disabled={!!gerando} className="flex flex-col items-center gap-2 text-xs font-semibold text-[#1d2b55]">
              <RefreshCw className={`size-7 ${gerando ? "animate-spin" : ""}`} />
              {gerando ? "Preparando…" : e?.expirou ? "Venceu. Gerar outro QR Code" : "Gerar QR Code"}
            </button>
          )}
        </div>
        <ol className="relative w-full max-w-xs space-y-6 sm:w-auto before:absolute before:top-4 before:bottom-4 before:left-[15px] before:w-px before:bg-azul/40">
          {passos.map(([Icone, a, b]) => (
            <li key={a} className="relative flex items-center gap-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full border border-azul/70 bg-superficie text-azul">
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
      </div>

      {!conectado && (
        <div className="rounded-2xl border border-linha bg-superficie p-4">
          {pedeNumero ? (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(ev) => {
                ev.preventDefault();
                if (numero.trim()) void gerar("codigo", numero);
              }}
            >
              <label className="min-w-0 flex-1 basis-56 text-[13px] font-semibold text-tinta">
                Número do WhatsApp da empresa (com DDD)
                <input
                  value={numero}
                  onChange={(ev) => setNumero(ev.target.value)}
                  inputMode="tel"
                  autoFocus
                  required
                  placeholder="11 99999-0000"
                  className="mt-1 w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-sm font-normal"
                />
              </label>
              <button type="submit" disabled={!!gerando} className="inline-flex items-center gap-2 rounded-full bg-marca px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
                <KeyRound className="size-4" /> {gerando === "codigo" ? "Gerando…" : "Gerar código"}
              </button>
              <button type="button" onClick={() => setPedeNumero(false)} className="text-sm text-tinta-media underline">
                Cancelar
              </button>
            </form>
          ) : porCodigo ? (
            <button type="button" onClick={() => gerar("qr")} disabled={!!gerando} className="inline-flex items-center gap-2 text-sm font-semibold text-azul hover:underline">
              <QrCode className="size-4" /> {gerando === "qr" ? "Gerando…" : "Prefiro ler o QR Code"}
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-[13px] text-tinta-media">
                <Smartphone className="size-4 shrink-0 text-azul" /> Não tem outro aparelho para ler o QR Code? Conecte digitando um código no celular.
              </p>
              <button type="button" onClick={pedirCodigo} disabled={!!gerando} className="inline-flex items-center gap-2 rounded-full border border-azul px-4 py-1.5 text-sm font-semibold text-azul hover:bg-azul/10 disabled:opacity-60">
                <KeyRound className="size-4" /> {gerando === "codigo" ? "Gerando…" : "Conectar por código"}
              </button>
            </div>
          )}
        </div>
      )}
      {e?.erro && <p className="w-full rounded-xl bg-[#b4403a]/10 px-4 py-3 text-sm text-vermelho-suave">{e.erro}</p>}
    </div>
  );
}
