"use client";

import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CampoAoVivo, Posicao } from "@/lib/cursores";

/**
 * EQUIPE AO VIVO (24–25/11/2026): mostra, em tempo real, onde o sócio está e o que ele faz.
 *  - borda na cor dele em TUDO que leva para onde ele está (menu, cartão do cliente, aba…);
 *  - faixa "Breno está em Clientes › Clínica Sorriso › IA" (computador e celular), com link;
 *  - a seta do mouse dele, quando os dois estão na mesma tela;
 *  - o que ele digita aparece no mesmo campo de quem está na mesma tela (menos senhas).
 */
const Contexto = createContext<Posicao[]>([]);
export const useEquipe = () => use(Contexto);

const ENVIO_MS = 50;
/** Sozinho no painel ninguém vê a seta: manda bem menos (26/12/2026; eram ~20 envios por segundo). */
const ENVIO_SOZINHO_MS = 3_000;
const CAMPO_MS = 150;
const SOME_APOS_MS = 60_000;
const conteudo = (): HTMLElement | null => document.getElementById("conteudo-painel");

/** "Clientes › Clínica Sorriso › IA": item do menu ativo, título da tela e a aba aberta. */
function tituloDaTela(): string {
  const partes = [
    document.querySelector('nav[aria-label="Seções do painel"] a[aria-current="page"]')?.textContent,
    conteudo()?.querySelector("h1, h2")?.textContent,
    conteudo()?.querySelector('nav a[aria-current="page"]')?.textContent,
  ]
    .map((t) => (t ?? "").replace(/\d+$/, "").trim())
    .filter(Boolean);
  return [...new Set(partes)].join(" › ").slice(0, 160);
}

/** Identifica um campo da tela: nome (ou id) + a posição entre os campos com o mesmo nome. */
function chaveDoCampo(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string | null {
  const nome = el.name || el.id || el.getAttribute("aria-label");
  if (!nome) return null;
  const iguais = [...document.querySelectorAll<HTMLElement>("input, textarea, select")].filter(
    (x) => ((x as HTMLInputElement).name || x.id || x.getAttribute("aria-label")) === nome,
  );
  return `${nome}#${iguais.indexOf(el)}`;
}
function campoPelaChave(chave: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null {
  const i = chave.lastIndexOf("#");
  const nome = chave.slice(0, i);
  const n = Number(chave.slice(i + 1));
  const iguais = [...document.querySelectorAll<HTMLInputElement>("input, textarea, select")].filter(
    (x) => (x.name || x.id || x.getAttribute("aria-label")) === nome,
  );
  return iguais[n] ?? null;
}
const privado = (el: Element) =>
  el instanceof HTMLInputElement && ["password", "hidden", "file"].includes(el.type) ? true : !!el.closest("[data-privado]");

/** Coloca o valor como se fosse digitado (o React do campo também fica sabendo). */
let aplicandoRemoto = false;
function aplicarValor(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, valor: string) {
  if (el.value === valor) return;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  aplicandoRemoto = true;
  try {
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      el.checked = valor === "true";
    } else setter?.call(el, valor);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement || el.type === "checkbox" || el.type === "radio" ? "change" : "input", { bubbles: true }));
  } finally {
    aplicandoRemoto = false;
  }
}

export function EquipeAoVivo({ children }: { children: ReactNode }) {
  const rota = usePathname();
  const [outros, setOutros] = useState<Posicao[]>([]);
  // o mesmo que `outros`, mas só muda quando alguém entra, sai ou troca de tela (não a cada mexida do mouse)
  const [equipe, setEquipe] = useState<Posicao[]>([]);
  const acompanhado = useRef(false);
  const ultimoEnvio = useRef(0);
  const pendente = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ultimaPosicao = useRef<{ area: "conteudo" | "menu" | null; x: number; y: number }>({ area: null, x: 0, y: 0 });

  // recebe as posições dos outros
  useEffect(() => {
    let atuais: Posicao[] = [];
    const resumo = (l: Posicao[]) => l.map((p) => [p.id, p.nome, p.foto, p.cor, p.rota, p.titulo].join("|")).join("\n");
    const receber = (lista: Posicao[]) => {
      if (!lista.length && !atuais.length) return;
      if (resumo(lista) !== resumo(atuais)) setEquipe(lista);
      atuais = lista;
      setOutros(lista);
      // chegou alguém: a seta volta a ir na hora
      if (lista.length && !acompanhado.current) {
        clearTimeout(pendente.current);
        pendente.current = undefined;
      }
      acompanhado.current = lista.length > 0;
    };
    const ao = (e: Event) => {
      const { lista, eu } = (e as CustomEvent<{ lista: Posicao[]; eu: string | null }>).detail;
      receber(lista.filter((p) => p.id !== eu));
    };
    window.addEventListener("syn:cursores", ao);
    const limpar = setInterval(() => receber(atuais.filter((p) => Date.now() - p.em < SOME_APOS_MS)), 10_000);
    return () => {
      window.removeEventListener("syn:cursores", ao);
      clearInterval(limpar);
    };
  }, []);

  // manda a própria posição (e o título da tela ao mudar de página)
  useEffect(() => {
    let titulo = "";
    const mandar = (saiu = false) => {
      ultimoEnvio.current = Date.now();
      const corpo = JSON.stringify(saiu ? { rota, saiu: true } : { rota, titulo, ...ultimaPosicao.current });
      // keepalive só ao sair da página (03/12/2026): em vários navegadores ele enfileira os envios e a seta travava
      fetch("/api/presenca/cursor", { method: "POST", body: corpo, headers: { "content-type": "application/json" }, keepalive: saiu }).catch(() => {});
    };
    const agendar = () => {
      const falta = (acompanhado.current ? ENVIO_MS : ENVIO_SOZINHO_MS) - (Date.now() - ultimoEnvio.current);
      if (falta <= 0) return mandar();
      if (!pendente.current) {
        pendente.current = setTimeout(() => {
          pendente.current = undefined;
          mandar();
        }, falta);
      }
    };
    const aoMexer = (e: PointerEvent) => {
      const el = conteudo();
      const caixa = el?.getBoundingClientRect();
      if (el && caixa && e.clientX >= caixa.left) {
        ultimaPosicao.current = { area: "conteudo", x: (e.clientX - caixa.left) / caixa.width, y: e.clientY - caixa.top + el.scrollTop };
      } else {
        ultimaPosicao.current = { area: "menu", x: e.clientX, y: e.clientY };
      }
      agendar();
    };
    const aoSair = () => {
      ultimaPosicao.current = { area: null, x: 0, y: 0 };
      agendar();
    };
    const aoOcultar = () => (document.hidden ? mandar(true) : mandar());
    // espera a tela nova desenhar para ler o título
    const t = setTimeout(() => {
      titulo = tituloDaTela();
      mandar();
    }, 400);
    window.addEventListener("pointermove", aoMexer, { passive: true });
    document.documentElement.addEventListener("pointerleave", aoSair);
    document.addEventListener("visibilitychange", aoOcultar);
    const vivo = setInterval(() => {
      if (document.hidden) return;
      titulo = tituloDaTela();
      mandar();
    }, 20_000);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", aoMexer);
      document.documentElement.removeEventListener("pointerleave", aoSair);
      document.removeEventListener("visibilitychange", aoOcultar);
      clearInterval(vivo);
      clearTimeout(pendente.current);
      pendente.current = undefined;
    };
  }, [rota]);

  // campos: manda o que eu digito e aplica o que o outro digita (mesma tela)
  useEffect(() => {
    const esperando = new Map<string, ReturnType<typeof setTimeout>>();
    const aoDigitar = (e: Event) => {
      if (aplicandoRemoto) return;
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || privado(el)) return;
      const chave = chaveDoCampo(el);
      if (!chave) return;
      clearTimeout(esperando.get(chave));
      esperando.set(
        chave,
        setTimeout(() => {
          const valor = el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio") ? String(el.checked) : el.value;
          fetch("/api/presenca/cursor", {
            method: "POST",
            body: JSON.stringify({ rota, campo: chave, valor }),
            headers: { "content-type": "application/json" },
            keepalive: true,
          }).catch(() => {});
        }, CAMPO_MS),
      );
    };
    const marcas = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
    const aoReceber = (e: Event) => {
      const c = (e as CustomEvent<CampoAoVivo>).detail;
      if (c.rota !== rota) return;
      const el = campoPelaChave(c.campo);
      if (!el || privado(el)) return;
      // não atropela quem está digitando no mesmo campo agora
      if (document.activeElement !== el) aplicarValor(el, c.valor);
      el.style.setProperty("box-shadow", `0 0 0 3px ${c.cor}`);
      el.title = `${c.nome} está mexendo aqui`;
      clearTimeout(marcas.get(el));
      marcas.set(
        el,
        setTimeout(() => {
          el.style.removeProperty("box-shadow");
          el.removeAttribute("title");
        }, 2500),
      );
    };
    document.addEventListener("input", aoDigitar, true);
    document.addEventListener("change", aoDigitar, true);
    window.addEventListener("syn:campo", aoReceber);
    return () => {
      document.removeEventListener("input", aoDigitar, true);
      document.removeEventListener("change", aoDigitar, true);
      window.removeEventListener("syn:campo", aoReceber);
      esperando.forEach((t) => clearTimeout(t));
      marcas.forEach((t) => clearTimeout(t));
    };
  }, [rota]);

  // borda na cor do sócio em tudo que leva para onde ele está (fora do menu, que tem a própria)
  useEffect(() => {
    const marcar = () => {
      document.querySelectorAll<HTMLElement>("[data-equipe]").forEach((el) => {
        el.removeAttribute("data-equipe");
        el.style.removeProperty("--cor-equipe");
      });
      for (const p of equipe) {
        document.querySelectorAll<HTMLAnchorElement>("a[href^='/']").forEach((a) => {
          if (a.closest('nav[aria-label="Seções do painel"]') || a.closest("[data-sem-equipe]")) return;
          const href = a.getAttribute("href")!.split(/[?#]/)[0];
          if (href === "/" || href.length < 2) return;
          const exato = p.rota === href;
          // abas (dentro de um nav): só a aba exata; "voltar"/caminho acima de onde EU estou: não marca
          const dentroDeAbas = !!a.closest("nav");
          const caminhoAcima = rota.startsWith(`${href}/`);
          if (exato || (!dentroDeAbas && !caminhoAcima && p.rota.startsWith(`${href}/`))) {
            a.setAttribute("data-equipe", p.nome);
            a.style.setProperty("--cor-equipe", p.cor);
          }
        });
      }
    };
    marcar();
    if (!equipe.length) return;
    const obs = new MutationObserver(() => marcar());
    const alvo = conteudo();
    if (alvo) obs.observe(alvo, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [equipe, rota]);

  return (
    <Contexto value={equipe}>
      {children}
      <Ponteiros outros={outros.filter((p) => p.rota === rota && p.area)} />
      <OndeEstao outros={equipe} rota={rota} />
    </Contexto>
  );
}

/** Faixa no canto: onde cada sócio está agora (clicar leva até lá). */
function OndeEstao({ outros, rota }: { outros: Posicao[]; rota: string }) {
  if (!outros.length) return null;
  return (
    <div data-sem-equipe className="fixed right-3 bottom-3 z-40 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-1.5">
      {outros.map((p) => (
        <Link
          key={p.id}
          href={p.rota}
          className="flex max-w-full items-center gap-2 rounded-full border-2 bg-superficie px-2 py-1 text-sm font-bold shadow-[2px_2px_0_var(--sombra)]"
          style={{ borderColor: p.cor }}
          title="Ir para onde ele está"
        >
          {p.foto ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto pequena do perfil
            <img src={p.foto} alt="" className="size-6 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="grid size-6 shrink-0 place-items-center rounded-full text-xs text-white" style={{ background: p.cor }}>
              {p.nome.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="truncate">
            {p.nome} {p.rota === rota ? "está aqui com você" : `está em ${p.titulo || p.rota}`}
          </span>
        </Link>
      ))}
    </div>
  );
}

/** Ponteiros dos outros na mesma tela (setinha colorida + nome). */
function Ponteiros({ outros }: { outros: Posicao[] }) {
  const [, forcar] = useState(0);
  useEffect(() => {
    const el = conteudo();
    if (!el || !outros.length) return;
    const ao = () => forcar((n) => n + 1);
    el.addEventListener("scroll", ao, { passive: true });
    window.addEventListener("resize", ao);
    return () => {
      el.removeEventListener("scroll", ao);
      window.removeEventListener("resize", ao);
    };
  }, [outros.length]);
  if (typeof document === "undefined" || !outros.length) return null;
  const el = conteudo();
  const caixa = el?.getBoundingClientRect();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {outros.map((p) => {
        const left = p.area === "conteudo" && caixa ? caixa.left + p.x * caixa.width : p.x;
        const top = p.area === "conteudo" && caixa && el ? caixa.top + p.y - el.scrollTop : p.y;
        return (
          <div
            key={p.id}
            className="absolute top-0 left-0 transition-transform duration-100 ease-linear will-change-transform"
            style={{ transform: `translate3d(${left}px, ${top}px, 0)` }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" className="drop-shadow" style={{ color: p.cor }}>
              <path d="M3 2l7.5 19 2.2-7.8L20.5 11z" fill="currentColor" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <span
              className="ml-4 inline-flex -translate-y-1 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap text-white shadow"
              style={{ background: p.cor }}
            >
              {p.foto && (
                // eslint-disable-next-line @next/next/no-img-element -- foto pequena do perfil
                <img src={p.foto} alt="" className="size-4 rounded-full object-cover" />
              )}
              {p.nome}
            </span>
          </div>
        );
      })}
    </div>
  );
}
