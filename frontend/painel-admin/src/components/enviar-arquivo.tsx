"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";

/**
 * Envia um arquivo para uma rota do painel (contratos: anexos e o PDF assinado). Mostra o resultado
 * e atualiza a tela. Os arquivos não passam por ações de formulário (limite de 1 MB delas).
 */
export function EnviarArquivo({ url, rotulo, accept, campos = {}, botao = "Enviar arquivo" }: { url: string; rotulo: string; accept?: string; campos?: Record<string, string>; botao?: string }) {
  const [enviando, setEnviando] = useState(false);
  const [r, setR] = useState<{ ok?: string; erro?: string } | null>(null);
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setEnviando(true);
        setR(null);
        try {
          const dados = new FormData(e.currentTarget);
          for (const [k, v] of Object.entries(campos)) dados.set(k, v);
          const resp = await fetch(url, { method: "POST", body: dados });
          const j = (await resp.json().catch(() => ({ erro: "Resposta inválida." }))) as { ok?: string; erro?: string };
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
      <label className="block text-sm">
        <span className="mb-1 block font-bold">{rotulo}</span>
        <input
          name="arquivo"
          type="file"
          required
          accept={accept}
          className="block w-full text-sm file:mr-3 file:cursor-pointer file:rounded-full file:border-2 file:border-current file:bg-transparent file:px-4 file:py-1.5 file:font-bold"
        />
      </label>
      <button type="submit" disabled={enviando} className="botao botao-secundario inline-flex items-center gap-2 px-4 py-2 text-sm">
        <Upload aria-hidden className="size-4" /> {enviando ? "Enviando…" : botao}
      </button>
      {r?.erro && <p className="text-sm font-bold text-falha">{r.erro}</p>}
      {r?.ok && <p className="text-sm font-bold text-ok">{r.ok}</p>}
    </form>
  );
}
