"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QrCode, RefreshCw, X } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { Aviso } from "@/components/ui";
import type { EstadoQr } from "@/lib/whatsapp-qr";

/** Tempo para escanear antes de voltar à tela normal. */
const VALIDADE_MS = 60_000;
/** O WhatsApp troca o código sozinho a cada ~20 s; renovamos a imagem nesse ritmo. */
const RENOVAR_IMAGEM_MS = 20_000;
/** De quanto em quanto tempo confere se o celular já escaneou. */
const CONFERIR_MS = 3_000;

type Fase = "parado" | "gerando" | "mostrando" | "expirou";

/**
 * QR Code de pareamento vindo da Evolution (o mesmo do gerenciador dela).
 * Clique para gerar; vale 1 minuto; se ninguém escanear, volta à tela normal.
 *
 * REAPROVEITÁVEL (item K da lista A–L): não sabe nada de login nem de admin. Recebe duas
 * funções: `pedirQr` (gera/renova o código) e `conferir` (já conectou?). O admin passa as ações
 * dele; o futuro painel do cliente (app.syngroup.online) passará as do login da clínica.
 * Lógica do servidor: `lib/whatsapp-qr.ts`.
 */
export function QrCodeWhatsapp({
  pedirQr,
  conferir,
  iniciar = false,
  textoParado = "O WhatsApp desta clínica está desconectado. Gere o QR Code e escaneie com o celular da clínica em até 1 minuto.",
}: {
  pedirQr: () => Promise<EstadoQr>;
  conferir: () => Promise<EstadoQr>;
  /** Já começa gerando (ex.: depois de "Reconectar"). */
  iniciar?: boolean;
  textoParado?: string;
}) {
  const router = useRouter();
  const somenteLeitura = useContext(SomenteLeitura);
  // guarda as funções mais recentes sem reiniciar os relógios a cada nova renderização
  const fns = useRef({ pedirQr, conferir });
  useEffect(() => {
    fns.current = { pedirQr, conferir };
  });
  const [fase, setFase] = useState<Fase>("parado");
  const [qr, setQr] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<{ codigo: string; numero?: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [restante, setRestante] = useState(VALIDADE_MS);
  const prazo = useRef(0);
  const ultimaImagem = useRef(0);

  const parar = useCallback((proxima: Fase) => {
    setFase(proxima);
    setQr(null);
  }, []);

  const gerar = useCallback(async () => {
    setErro(null);
    setFase("gerando");
    const r = await fns.current.pedirQr();
    if (r.status === "conectado") return router.refresh();
    if (r.erro || !r.qr) {
      setErro(r.erro ?? "A Evolution não devolveu o QR Code. Tente gerar de novo.");
      return parar("parado");
    }
    setQr(r.qr);
    setCodigo(r.codigo ? { codigo: r.codigo, numero: r.numero } : null);
    prazo.current = Date.now() + VALIDADE_MS;
    ultimaImagem.current = Date.now();
    setRestante(VALIDADE_MS);
    setFase("mostrando");
  }, [parar, router]);

  // "Reconectar": já abre gerando o QR Code (uma vez só)
  const jaIniciou = useRef(false);
  useEffect(() => {
    if (!iniciar || jaIniciou.current) return;
    jaIniciou.current = true;
    void gerar();
  }, [iniciar, gerar]);

  // enquanto mostra: relógio, confere se escaneou e renova a imagem
  useEffect(() => {
    if (fase !== "mostrando") return;
    let vivo = true;
    const relogio = setInterval(() => {
      const falta = prazo.current - Date.now();
      setRestante(Math.max(0, falta));
      if (falta <= 0) parar("expirou");
    }, 250);
    const conferir = setInterval(async () => {
      const r = await fns.current.conferir();
      if (!vivo) return;
      if (r.status === "conectado") {
        parar("parado");
        router.refresh();
        return;
      }
      if (Date.now() - ultimaImagem.current >= RENOVAR_IMAGEM_MS && prazo.current - Date.now() > 5_000) {
        ultimaImagem.current = Date.now();
        const novo = await fns.current.pedirQr();
        if (vivo && novo.qr) {
          setQr(novo.qr);
          if (novo.codigo) setCodigo({ codigo: novo.codigo, numero: novo.numero });
        }
      }
    }, CONFERIR_MS);
    return () => {
      vivo = false;
      clearInterval(relogio);
      clearInterval(conferir);
    };
  }, [fase, parar, router]);

  if (fase === "mostrando" && qr) {
    const segundos = Math.ceil(restante / 1000);
    return (
      <div className="flex flex-wrap items-start gap-6">
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada pela Evolution */}
          <img
            src={qr}
            alt="QR Code para conectar o WhatsApp da clínica"
            className="size-60 rounded-2xl border-2 border-contorno bg-white p-2 shadow-[4px_4px_0_var(--sombra)] sm:size-64"
          />
          <div className="h-2.5 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="presentation">
            <div
              className={`h-full transition-[width] duration-200 ${segundos <= 15 ? "bg-falha" : "bg-secundaria"}`}
              style={{ width: `${(restante / VALIDADE_MS) * 100}%` }}
            />
          </div>
          <p className="text-center text-sm font-bold tabular-nums" aria-live="polite">
            Expira em 0:{String(segundos).padStart(2, "0")}
          </p>
        </div>
        <div className="max-w-xs space-y-3">
          <ol className="list-decimal space-y-2 pl-5 text-[15px]">
            <li>No celular da clínica, abra o WhatsApp.</li>
            <li>
              Toque em <strong>Dispositivos conectados</strong> e depois em <strong>Conectar dispositivo</strong>.
            </li>
            <li>Aponte a câmera para o código.</li>
          </ol>
          {codigo && (
            <div className="rounded-xl border-2 border-contorno bg-superficie-2 p-3 text-sm">
              <p className="font-bold">Sem câmera? Conecte pelo código</p>
              <p className="mt-1">
                No WhatsApp{codigo.numero ? ` do número +${codigo.numero}` : ""}: <strong>Dispositivos conectados</strong> →{" "}
                <strong>Conectar dispositivo</strong> → <strong>Conectar com número de telefone</strong>, e digite:
              </p>
              <p className="mt-2 text-center font-mono text-2xl font-extrabold tracking-[0.3em] select-all">
                {codigo.codigo.length === 8 ? `${codigo.codigo.slice(0, 4)}-${codigo.codigo.slice(4)}` : codigo.codigo}
              </p>
            </div>
          )}
          <p className="text-sm text-tinta-suave">Quando conectar, esta tela muda sozinha.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="botao botao-secundario px-3 py-1.5 text-sm" onClick={gerar}>
              <RefreshCw aria-hidden className="size-4" /> Gerar outro
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold text-tinta-suave hover:bg-superficie-2 hover:text-tinta"
              onClick={() => parar("parado")}
            >
              <X aria-hidden className="size-4" /> Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {fase === "expirou" && (
        <Aviso tipo="info">O QR Code expirou (1 minuto sem escanear). Gere outro quando estiver com o celular na mão.</Aviso>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <p className="max-w-prose text-[15px]">{textoParado}</p>
      <button type="button" className="botao botao-primario" onClick={gerar} disabled={fase === "gerando" || somenteLeitura}>
        <QrCode aria-hidden className="size-4" />
        {fase === "gerando" ? "Pedindo à Evolution…" : fase === "expirou" ? "Gerar outro QR Code" : "Gerar QR Code"}
      </button>
    </div>
  );
}
