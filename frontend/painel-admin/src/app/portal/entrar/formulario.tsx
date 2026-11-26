"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { entrarNoPainelCliente } from "./acoes";

/** Login do painel do cliente: e-mail (ou login), senha com "olho" e "Esqueci minha senha". */
export function FormularioEntrarCliente({ linkEsqueci }: { linkEsqueci: string | null }) {
  const [estado, enviar, indo] = useActionState(entrarNoPainelCliente, null);
  const [ver, setVer] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const campo = "mt-1.5 w-full rounded-2xl border border-linha bg-superficie px-4 py-3 text-base text-tinta outline-none transition placeholder:text-tinta-suave focus:border-[#3b82f6] focus:ring-4 focus:ring-[#3b82f6]/20";
  return (
    <form action={enviar} className="space-y-4">
      <label className="block text-sm font-semibold text-tinta">
        E-mail ou login
        <input name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="seu@email.com" className={campo} />
      </label>
      <div>
        <label className="block text-sm font-semibold text-tinta">
          Senha
          <span className="relative block">
            <input name="senha" type={ver ? "text" : "password"} required autoComplete="current-password" placeholder="••••••••" className={`${campo} pr-12`} />
            <button
              type="button"
              onClick={() => setVer((v) => !v)}
              aria-label={ver ? "Esconder a senha" : "Mostrar a senha"}
              aria-pressed={ver}
              className="absolute top-1/2 right-2 mt-[3px] grid size-9 -translate-y-1/2 place-items-center rounded-xl text-tinta-suave transition hover:bg-realce hover:text-tinta"
            >
              {ver ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          </span>
        </label>
        <div className="mt-2 text-right">
          {linkEsqueci ? (
            <a href={linkEsqueci} target="_blank" rel="noreferrer" className="text-xs font-medium text-azul hover:underline">
              Esqueci minha senha
            </a>
          ) : (
            <button type="button" onClick={() => setAjuda((v) => !v)} className="text-xs font-medium text-azul hover:underline">
              Esqueci minha senha
            </button>
          )}
          {ajuda && <p className="syn-surgir mt-2 rounded-xl border border-linha bg-superficie px-3 py-2 text-left text-xs text-tinta-media">Fale com a SYN pelo WhatsApp de sempre: ela cria uma senha nova para você na hora.</p>}
        </div>
      </div>
      {estado?.erro && <p className="syn-surgir rounded-2xl bg-[#ef4444]/15 px-4 py-3 text-sm font-semibold text-vermelho-suave">{estado.erro}</p>}
      <button
        type="submit"
        disabled={indo}
        className="syn-brilho w-full rounded-2xl bg-gradient-to-b from-[#2f6bff] to-[#1d4ed8] px-4 py-3.5 text-base font-bold text-white shadow-[0_10px_24px_-10px_rgb(37_99_235/0.9)] transition hover:brightness-110 disabled:opacity-60"
      >
        {indo ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
