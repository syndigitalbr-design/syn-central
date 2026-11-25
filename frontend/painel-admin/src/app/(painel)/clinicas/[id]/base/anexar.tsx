"use client";

import { useContext, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Paperclip } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { Aviso } from "@/components/ui";

/** Anexa PDF/imagem/texto: a IA lê e o texto entra na base de dados do cliente. */
export function Anexar({ id }: { id: string }) {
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
          const resp = await fetch(`/api/clinicas/${id}/base`, { method: "POST", body: new FormData(e.currentTarget) });
          const j = (await resp.json().catch(() => ({ erro: "Resposta inválida do painel." }))) as { ok?: string; erro?: string };
          setR(j);
          if (j.ok) {
            form.current?.reset();
            router.refresh();
          }
        } catch {
          setR({ erro: "Não deu para enviar. Confira a internet e tente de novo." });
        } finally {
          setEnviando(false);
        }
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">Arquivo (PDF, foto ou .txt, até 8 MB)</span>
        <input
          name="arquivo"
          type="file"
          required
          accept="application/pdf,image/jpeg,image/png,image/webp,text/plain,.txt,.md,.csv"
          disabled={somenteLeitura}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-2 file:border-contorno file:bg-superficie-2 file:px-3 file:py-1 file:font-bold"
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">Nome (opcional)</span>
        <input name="nome" maxLength={120} placeholder="ex.: Cardápio" className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2" />
      </label>
      <button type="submit" className="botao botao-primario" disabled={enviando || somenteLeitura}>
        <Paperclip aria-hidden className="size-4" /> {enviando ? "A IA está lendo o arquivo…" : "Anexar"}
      </button>
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
    </form>
  );
}
