"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import type { Mudanca } from "@/lib/ao-vivo";

/** No máximo tantos avisos ao mesmo tempo (os mais antigos saem). */
const MAX_AVISOS = 4;
/** Quanto tempo o aviso fica na tela (o mesmo da barrinha em globals.css). */
const AVISO_MS = 6_000;
/** Espera entre tentativas de reconectar (dobra a cada falha, até 30 s). */
const RECONECTAR_MIN_MS = 1_000;
const RECONECTAR_MAX_MS = 30_000;

type Aviso = (Mudanca & { meu: boolean }) | { id: string; tipo: "versao" };

const ESTILO = {
  criou: { cor: "bg-ok", Icone: Plus, nome: "Adicionado" },
  apagou: { cor: "bg-falha", Icone: Trash2, nome: "Excluído" },
  alterou: { cor: "bg-atencao", Icone: Pencil, nome: "Alterado" },
  versao: { cor: "bg-acao", Icone: RefreshCw, nome: "Atualização" },
} as const;

/**
 * Deixa o painel ao vivo: fica com uma linha aberta com o servidor e, quando qualquer
 * pessoa muda algo, mostra o aviso no canto e atualiza a tela de todo mundo, sem F5.
 * Também se atualiza sozinho quando sai uma versão nova do painel.
 */
export function ProvedorAoVivo({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [, comecar] = useTransition();
  const atualizarDepois = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let fonte: EventSource | null = null;
    let tentativas = 0;
    let versao: string | null = null;
    let eu: string | null = null;
    let religar: ReturnType<typeof setTimeout> | undefined;
    let vivo = true;

    // várias mudanças juntas = uma atualização só da tela
    const atualizarTela = () => {
      clearTimeout(atualizarDepois.current);
      atualizarDepois.current = setTimeout(() => comecar(() => router.refresh()), 150);
    };
    const mostrar = (a: Aviso) =>
      setAvisos((lista) => (lista.some((x) => x.id === a.id) ? lista : [...lista, a].slice(-MAX_AVISOS)));

    const abrir = () => {
      fonte = new EventSource("/api/ao-vivo");
      fonte.addEventListener("ola", (e) => {
        const dados = JSON.parse((e as MessageEvent).data) as { versao: string; eu: string };
        eu = dados.eu;
        if (versao && dados.versao !== versao) {
          // saiu versão nova: avisa e recarrega a página inteira com o código novo
          mostrar({ id: `versao-${dados.versao}`, tipo: "versao" });
          setTimeout(() => window.location.reload(), 2_500);
          return;
        }
        // voltou depois de cair: pode ter perdido algo, então atualiza a tela
        if (versao && tentativas > 0) atualizarTela();
        versao = dados.versao;
        tentativas = 0;
      });
      fonte.addEventListener("mudanca", (e) => {
        const m = JSON.parse((e as MessageEvent).data) as Mudanca;
        mostrar({ ...m, meu: m.quemId !== null && m.quemId === eu });
        atualizarTela();
      });
      fonte.addEventListener("tela", atualizarTela);
      // chamado para reunião (src/components/chamado-reuniao.tsx): só para quem foi chamado
      fonte.addEventListener("chamado", (e) => {
        const dados = JSON.parse((e as MessageEvent).data) as { para: string[] };
        if (eu && dados.para.includes(eu)) window.dispatchEvent(new CustomEvent("syn:chamado", { detail: dados }));
      });
      fonte.addEventListener("presenca", () => window.dispatchEvent(new Event("syn:presenca")));
      // onde cada sócio está e o ponteiro do mouse (src/components/equipe-ao-vivo.tsx)
      fonte.addEventListener("campo", (e) => {
        const dados = JSON.parse((e as MessageEvent).data) as { id: string };
        if (dados.id !== eu) window.dispatchEvent(new CustomEvent("syn:campo", { detail: dados }));
      });
      fonte.addEventListener("cursores", (e) => {
        const lista = JSON.parse((e as MessageEvent).data) as unknown[];
        window.dispatchEvent(new CustomEvent("syn:cursores", { detail: { lista, eu } }));
      });
      fonte.addEventListener("sair", () => {
        vivo = false;
        fonte?.close();
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarrega tudo de propósito ao sair
        window.location.href = "/entrar"; // login venceu ou o acesso foi removido
      });
      fonte.onerror = () => {
        // o navegador tenta de novo sozinho; se ele desistir (ex.: servidor reiniciando), a gente insiste
        if (fonte?.readyState !== EventSource.CLOSED || !vivo) return;
        const espera = Math.min(RECONECTAR_MAX_MS, RECONECTAR_MIN_MS * 2 ** tentativas);
        tentativas++;
        religar = setTimeout(abrir, espera);
      };
    };

    abrir();
    return () => {
      vivo = false;
      clearTimeout(religar);
      clearTimeout(atualizarDepois.current);
      fonte?.close();
    };
  }, [router]);

  const fechar = (id: string) => setAvisos((lista) => lista.filter((a) => a.id !== id));

  return (
    <>
      {children}
      <section
        aria-label="Avisos do painel"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-stretch gap-2.5 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[360px]"
      >
        {avisos.map((a) => (
          <CartaoAviso key={a.id} aviso={a} aoSumir={() => fechar(a.id)} />
        ))}
      </section>
    </>
  );
}

function CartaoAviso({ aviso, aoSumir }: { aviso: Aviso; aoSumir: () => void }) {
  const estilo = ESTILO[aviso.tipo];
  const { Icone } = estilo;

  // quem fecha o aviso é este relógio, não a barrinha: com as animações do Windows desligadas ela não
  // anda, e o aviso nunca saía (30/11/2026). O mouse em cima pausa, e ao sair continua de onde parou.
  const sumir = useRef(aoSumir);
  useEffect(() => {
    sumir.current = aoSumir;
  });
  const [pausado, setPausado] = useState(false);
  const resta = useRef(AVISO_MS);
  useEffect(() => {
    if (pausado) return;
    const inicio = Date.now();
    const t = setTimeout(() => sumir.current(), resta.current);
    return () => {
      clearTimeout(t);
      resta.current = Math.max(500, resta.current - (Date.now() - inicio));
    };
  }, [pausado]);

  return (
    <div
      role="status"
      onPointerEnter={(e) => e.pointerType === "mouse" && setPausado(true)}
      onPointerLeave={() => setPausado(false)}
      className="aviso-entrada aviso-pausa pointer-events-auto relative overflow-hidden rounded-2xl border-2 border-contorno bg-superficie text-tinta shadow-[4px_4px_0_var(--sombra)]"
    >
      <div className="flex items-start gap-3 p-3 pr-10">
        <span
          aria-hidden
          className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno text-white ${estilo.cor}`}
        >
          <Icone className="size-[18px]" strokeWidth={3} />
        </span>
        <p className="min-w-0 text-[15px] leading-snug">
          <span className="sr-only">{estilo.nome}: </span>
          {aviso.tipo === "versao" ? (
            <>
              <strong className="font-extrabold">Nova versão do painel.</strong> Atualizando…
            </>
          ) : (
            <>
              <strong className="font-extrabold">{aviso.meu ? "Você" : aviso.quem}</strong> {aviso.frase}
            </>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={aoSumir}
        aria-label="Fechar aviso"
        className="absolute right-2 top-2 grid size-7 place-items-center rounded-full text-tinta-suave transition-colors hover:bg-linha hover:text-tinta"
      >
        <X className="size-4" strokeWidth={2.5} />
      </button>
      {/* barrinha: só mostra o tempo (encolhe em 6 s, globals.css; mouse em cima pausa) */}
      <div className="h-1.5 border-t-2 border-contorno bg-linha">
        <div className={`aviso-barrinha h-full origin-left ${estilo.cor}`} />
      </div>
    </div>
  );
}
