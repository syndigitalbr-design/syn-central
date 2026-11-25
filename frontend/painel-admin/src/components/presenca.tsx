"use client";

import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "./avatar";

export type Online = { id: string; nome: string; fotoUrl: string | null; aparelhos: number };
type Estado = { eu: string; online: Online[] } | null;

const Contexto = createContext<Estado>(null);
const INTERVALO_MS = 15_000;

/**
 * Avisa o painel que esta aba está aberta (a cada 15 s, só com a aba visível) e
 * guarda quem está online. Ao voltar para a aba, atualiza a tela com o que mudou.
 */
export function ProvedorPresenca({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>(null);
  const router = useRouter();

  useEffect(() => {
    let ativo = true;
    let timer: ReturnType<typeof setTimeout>;
    const ping = async () => {
      if (!document.hidden) {
        try {
          const r = await fetch("/api/presenca", { method: "POST", cache: "no-store" });
          if (r.status === 401) {
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarrega tudo de propósito ao expirar
            window.location.href = "/entrar"; // sessão expirou: volta para o login
            return;
          }
          if (r.ok && ativo) setEstado(await r.json());
        } catch {
          // sem conexão: tenta de novo no próximo ciclo
        }
      }
      if (ativo) timer = setTimeout(ping, INTERVALO_MS);
    };
    const aoVoltar = () => {
      if (!document.hidden) {
        router.refresh();
        clearTimeout(timer);
        ping();
      }
    };
    // alguém entrou ou saiu (aviso da linha ao vivo): confere na hora, sem esperar os 15 s
    const aoMudarPresenca = () => {
      clearTimeout(timer);
      ping();
    };
    ping();
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("syn:presenca", aoMudarPresenca);
    return () => {
      ativo = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("syn:presenca", aoMudarPresenca);
    };
  }, [router]);

  return <Contexto value={estado}>{children}</Contexto>;
}

export const usePresenca = () => use(Contexto);

/** Fotos de quem está online, para o menu. */
export function QuemOnline() {
  const estado = usePresenca();
  if (!estado || estado.online.length === 0) return null;
  const n = estado.online.length;
  return (
    <div className="flex items-center gap-2 px-1 text-sm text-lateral-suave" title={estado.online.map((p) => p.nome).join(", ")}>
      <span className="flex -space-x-2">
        {estado.online.slice(0, 4).map((p) => (
          <Avatar key={p.id} nome={p.nome} foto={p.fotoUrl} tamanho="size-7 text-sm" />
        ))}
      </span>
      <span className="inline-flex items-center gap-1.5 font-bold">
        <span className="lampada-viva size-2 rounded-full bg-ok" aria-hidden />
        {n} online agora
      </span>
    </div>
  );
}

/** Lista completa (Configurações). */
export function ListaOnline() {
  const estado = usePresenca();
  if (!estado) return <p className="text-sm text-tinta-suave">Verificando…</p>;
  return (
    <ul className="space-y-2">
      {estado.online.map((p) => (
        <li key={p.id} className="flex items-center gap-3">
          <Avatar nome={p.nome} foto={p.fotoUrl} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">
              {p.nome} {p.id === estado.eu && <span className="text-sm font-normal text-tinta-suave">(você)</span>}
            </p>
            <p className="text-sm text-tinta-suave">
              {p.aparelhos === 1 ? "1 aba ou aparelho aberto" : `${p.aparelhos} abas ou aparelhos abertos`}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-ok">
            <span className="lampada-viva size-2.5 rounded-full border-2 border-contorno bg-ok" aria-hidden />
            Online
          </span>
        </li>
      ))}
    </ul>
  );
}
