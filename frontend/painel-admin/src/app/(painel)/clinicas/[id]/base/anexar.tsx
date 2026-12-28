"use client";

import { useContext, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Paperclip } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { Aviso } from "@/components/ui";

/**
 * Anexa PDF/imagem/texto: a IA lê e o texto entra na base de dados do cliente. Com `trocar`, o arquivo
 * novo entra no lugar do que está naquele item (28/12/2026).
 */
export function Anexar({ id, trocar }: { id: string; trocar?: string }) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [enviando, setEnviando] = useState(false);
  const [r, setR] = useState<{ ok?: string; erro?: string } | null>(null);
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setEnviando(true);
        setR(null);
        try {
          const resp = await fetch(`/api/clinicas/${id}/base`, {
            method: "POST",
            body: new FormData(e.currentTarget),
          });
          const j = (await resp
            .json()
            .catch(() => ({ erro: "Resposta inválida do painel." }))) as {
            ok?: string;
            erro?: string;
          };
          setR(j);
          if (j.ok) {
            form.current?.reset();
            router.refresh();
          }
        } catch {
          setR({
            erro: "Não deu para enviar. Confira a internet e tente de novo.",
          });
        } finally {
          setEnviando(false);
        }
      }}
    >
      {trocar && <input type="hidden" name="trocarId" value={trocar} />}
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">
          {trocar ? "Arquivo novo" : "Arquivo"} (PDF, foto ou .txt, até 8 MB)
        </span>
        <input
          name="arquivo"
          type="file"
          required
          accept="application/pdf,image/jpeg,image/png,image/webp,text/plain,.txt,.md,.csv"
          disabled={somenteLeitura}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-2 file:border-contorno file:bg-superficie-2 file:px-3 file:py-1 file:font-bold"
        />
      </label>
      {!trocar && (
        <>
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">
              Nome (opcional)
            </span>
            <input
              name="nome"
              maxLength={120}
              placeholder="ex.: Cardápio"
              className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="hidden" name="perguntouEnvio" value="1" />
            <input
              type="checkbox"
              name="iaEnvia"
              defaultChecked
              className="size-4 accent-[var(--acao)]"
            />{" "}
            A IA pode mandar este arquivo no WhatsApp quando pedirem
          </label>
          <p className="text-xs text-tinta-suave">
            Já existe aqui e mudou (ex.: cardápio novo)? Use “Trocar arquivo” no
            item dele, logo abaixo.
          </p>
        </>
      )}
      <button
        type="submit"
        className="botao botao-primario"
        disabled={enviando || somenteLeitura}
      >
        <Paperclip aria-hidden className="size-4" />{" "}
        {enviando
          ? "A IA está lendo o arquivo… (até 1 minuto)"
          : trocar
            ? "Trocar"
            : "Anexar"}
      </button>
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
    </form>
  );
}
