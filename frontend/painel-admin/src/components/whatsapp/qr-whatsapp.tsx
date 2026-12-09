"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, QrCode, RefreshCw, X } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { Aviso } from "@/components/ui";
import type { EstadoPareamento, Modo } from "@/lib/whatsapp-qr";

/** De quanto em quanto tempo a tela pergunta ao servidor como está o pareamento. */
const PERGUNTAR_MS = 2_000;

const formatarCodigo = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);

/**
 * Conectar o WhatsApp: QR Code ou código de 8 letras.
 *
 * Um pareamento por cliente, no SERVIDOR: quem clica gera e todos que estão nesta tela veem o
 * mesmo QR/código em até 2 s, com quem gerou e quanto falta; ninguém gera por cima do outro. A
 * tela não renova nada sozinha: só pergunta o estado (o servidor renova o QR e confere a conexão).
 *
 * REAPROVEITÁVEL: não sabe nada de login. Recebe as 3 funções; o admin passa as dele e o futuro
 * painel do cliente passará as do login da clínica. Lógica: `lib/whatsapp-qr.ts`.
 */
export function QrCodeWhatsapp({
  iniciar,
  estado,
  cancelar,
  textoParado = "O WhatsApp deste cliente está desconectado. Gere o QR Code e escaneie com o celular da empresa em até 1 minuto.",
  textoSemNumero = "Digite o número do WhatsApp da empresa (com DDD) para receber o código.",
}: {
  /** `numero`: só no modo código, quando a pessoa digitou o número da empresa na hora. */
  iniciar: (modo: Modo, numero?: string) => Promise<EstadoPareamento>;
  estado: () => Promise<EstadoPareamento>;
  cancelar: () => Promise<void>;
  textoParado?: string;
  /** O que dizer quando falta o número para conectar por código (no admin, o campo fica logo abaixo). */
  textoSemNumero?: string;
}) {
  const router = useRouter();
  const somenteLeitura = useContext(SomenteLeitura);
  const [e, setE] = useState<EstadoPareamento | null>(null);
  const [pedindo, setPedindo] = useState<Modo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [restante, setRestante] = useState(0);
  // 09/12/2026: conectar por código sem precisar cadastrar o número antes (digita aqui mesmo)
  const [pedeNumero, setPedeNumero] = useState(false);
  const [numero, setNumero] = useState("");
  const prazo = useRef(0);
  const jaAtualizou = useRef(false);
  const fns = useRef({ iniciar, estado, cancelar });
  useEffect(() => {
    fns.current = { iniciar, estado, cancelar };
  });

  const aplicar = useCallback(
    (novo: EstadoPareamento) => {
      setE(novo);
      if (novo.status === "conectado") {
        // conectou: atualiza a página uma vez (ela troca o QR pela foto e o número)
        if (!jaAtualizou.current) {
          jaAtualizou.current = true;
          router.refresh();
        }
        return;
      }
      if (novo.ativo && novo.restanteMs !== undefined) {
        prazo.current = Date.now() + novo.restanteMs;
        setRestante(novo.restanteMs);
      }
    },
    [router],
  );

  // pergunta o estado ao abrir e a cada 2 s (assim vê na hora o que o sócio gerou)
  useEffect(() => {
    let vivo = true;
    const perguntar = async () => {
      try {
        const novo = await fns.current.estado();
        if (vivo) aplicar(novo);
      } catch {
        // sem rede por um instante: tenta de novo no próximo ciclo
      }
    };
    void perguntar();
    const t = setInterval(perguntar, PERGUNTAR_MS);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [aplicar]);

  // relógio da contagem regressiva
  const ativo = !!e?.ativo;
  useEffect(() => {
    if (!ativo) return;
    const t = setInterval(() => setRestante(Math.max(0, prazo.current - Date.now())), 250);
    return () => clearInterval(t);
  }, [ativo]);

  async function gerar(modo: Modo, comNumero?: string) {
    setErro(null);
    setPedindo(modo);
    const r = await fns.current.iniciar(modo, comNumero);
    setPedindo(null);
    if (r.erro) setErro(r.erro);
    else if (modo === "codigo") setPedeNumero(false);
    aplicar(r);
  }

  /** "Conectar por código": com o número já salvo vai direto; sem ele, abre o campo do número. */
  function porCodigo() {
    if (e?.temNumero) return gerar("codigo");
    setPedeNumero(true);
  }

  const campoNumero = pedeNumero && (
    <form
      className="flex w-full flex-wrap items-end gap-2 rounded-2xl border-2 border-contorno bg-superficie-2 p-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (numero.trim()) void gerar("codigo", numero);
      }}
    >
      <label className="min-w-0 flex-1 basis-56 text-sm font-bold">
        Número do WhatsApp da empresa (com DDD)
        <input
          value={numero}
          onChange={(ev) => setNumero(ev.target.value)}
          inputMode="tel"
          autoFocus
          required
          placeholder="11 99999-0000"
          className="mt-1 w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 font-normal"
        />
      </label>
      <button type="submit" className="botao botao-primario" disabled={!!pedindo || somenteLeitura}>
        <KeyRound aria-hidden className="size-4" /> {pedindo === "codigo" ? "Pedindo…" : "Gerar código"}
      </button>
      <button type="button" className="text-sm font-bold text-tinta-suave underline" onClick={() => setPedeNumero(false)}>
        Cancelar
      </button>
      <p className="w-full text-xs text-tinta-suave">É o número do celular que vai atender. O código chega aqui e você digita no WhatsApp desse celular, sem precisar de câmera.</p>
    </form>
  );

  async function fechar() {
    await fns.current.cancelar();
    aplicar(await fns.current.estado());
  }

  const segundos = Math.ceil(restante / 1000);
  const relogio = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
  const total = e?.modo === "codigo" ? 120_000 : 60_000;

  if (e?.ativo) {
    return (
      <div className="flex flex-wrap items-start gap-6">
        <div className="w-full max-w-64 space-y-2">
          {e.modo === "qr" && e.qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- imagem gerada pela Evolution
            <img
              src={e.qr}
              alt="QR Code para conectar o WhatsApp da empresa"
              className="aspect-square w-full rounded-2xl border-2 border-contorno bg-white p-2 shadow-[4px_4px_0_var(--sombra)]"
            />
          ) : (
            <div className="rounded-2xl border-2 border-contorno bg-superficie-2 p-4 text-center shadow-[4px_4px_0_var(--sombra)]">
              <p className="text-sm font-bold text-tinta-suave">Código para digitar no celular</p>
              <p className="mt-2 font-mono text-3xl font-extrabold tracking-[0.25em] select-all">{formatarCodigo(e.codigo ?? "")}</p>
              {e.numero && <p className="mt-2 text-xs text-tinta-suave">no WhatsApp do número +{e.numero}</p>}
            </div>
          )}
          <div className="h-2.5 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="presentation">
            <div
              className={`h-full transition-[width] duration-200 ${segundos <= 15 ? "bg-falha" : "bg-secundaria"}`}
              style={{ width: `${Math.min(100, (restante / total) * 100)}%` }}
            />
          </div>
          <p className="text-center text-sm font-bold tabular-nums" aria-live="polite">
            Expira em {relogio}
            {e.quem && <span className="block text-xs font-semibold text-tinta-suave">gerado por {e.quem} · todos nesta tela veem o mesmo</span>}
          </p>
        </div>
        <div className="max-w-sm space-y-3">
          {e.modo === "qr" ? (
            <ol className="list-decimal space-y-2 pl-5 text-[15px]">
              <li>No celular da empresa, abra o WhatsApp.</li>
              <li>
                Toque em <strong>Dispositivos conectados</strong> e depois em <strong>Conectar dispositivo</strong>.
              </li>
              <li>Aponte a câmera para o código.</li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-2 pl-5 text-[15px]">
              <li>No celular da empresa, abra o WhatsApp.</li>
              <li>
                <strong>Dispositivos conectados</strong> → <strong>Conectar dispositivo</strong> →{" "}
                <strong>Conectar com número de telefone</strong>.
              </li>
              <li>Digite o código ao lado.</li>
            </ol>
          )}
          <p className="text-sm text-tinta-suave">Quando conectar, esta tela muda sozinha (para todos).</p>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <div className="flex flex-wrap gap-2">
            {e.modo === "qr" && (
              <button type="button" className="botao botao-secundario px-3 py-1.5 text-sm" onClick={porCodigo} disabled={!!pedindo || somenteLeitura}>
                <KeyRound aria-hidden className="size-4" /> {pedindo === "codigo" ? "Pedindo…" : "Sem câmera? Usar código"}
              </button>
            )}
            {e.modo === "codigo" && (
              <button type="button" className="botao botao-secundario px-3 py-1.5 text-sm" onClick={() => gerar("qr")} disabled={!!pedindo || somenteLeitura}>
                <QrCode aria-hidden className="size-4" /> {pedindo === "qr" ? "Pedindo…" : "Usar QR Code"}
              </button>
            )}
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold text-tinta-suave hover:bg-superficie-2 hover:text-tinta disabled:opacity-50"
              onClick={fechar}
              disabled={somenteLeitura}
            >
              <X aria-hidden className="size-4" /> Cancelar (para todos)
            </button>
          </div>
          {campoNumero}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {e?.expirou && <Aviso tipo="info">O código expirou (ninguém conectou a tempo). Gere outro quando estiver com o celular na mão.</Aviso>}
      {(erro ?? e?.erro) && <Aviso tipo="erro">{erro ?? e?.erro}</Aviso>}
      <p className="max-w-prose text-[15px]">{textoParado}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="botao botao-primario" onClick={() => gerar("qr")} disabled={!!pedindo || somenteLeitura || !e}>
          {pedindo === "qr" ? <RefreshCw aria-hidden className="size-4 animate-spin" /> : <QrCode aria-hidden className="size-4" />}
          {pedindo === "qr" ? "Pedindo à Evolution…" : "Gerar QR Code"}
        </button>
        <button
          type="button"
          className="botao botao-secundario"
          onClick={porCodigo}
          disabled={!!pedindo || somenteLeitura || !e}
          title="Sem câmera ou sem outro aparelho para ler o QR: receba um código de 8 letras e digite no celular"
        >
          <KeyRound aria-hidden className="size-4" />
          {pedindo === "codigo" ? "Pedindo…" : "Conectar por código"}
        </button>
      </div>
      {campoNumero}
      {!pedeNumero && e && !e.temNumero && <p className="text-xs text-tinta-suave">Sem câmera ou sem outro aparelho? Use &quot;Conectar por código&quot;: {textoSemNumero.charAt(0).toLowerCase() + textoSemNumero.slice(1)}</p>}
    </div>
  );
}
