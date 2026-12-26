"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEquipe } from "./equipe-ao-vivo";
import { LinkRapido } from "./link-rapido";
import { Building2, ContactRound, FileSignature, House, LayoutDashboard, ScrollText, Server, Settings } from "lucide-react";

// cada seção com a sua cor (amarelo / turquesa / roxo claro), para o menu não ficar só roxo
const itens = [
  { href: "/inicio", texto: "Início", Icone: House, cor: "bg-acao" },
  { href: "/clinicas", texto: "Clientes", Icone: Building2, cor: "bg-secundaria" },
  { href: "/servidor", texto: "Servidor", Icone: Server, cor: "bg-acao" },
  { href: "/dashboard", texto: "Dashboard", Icone: LayoutDashboard, cor: "bg-secundaria" },
  { href: "/operacao", texto: "Operação", Icone: ContactRound, cor: "bg-acao" },
  { href: "/auditoria", texto: "Auditoria", Icone: ScrollText, cor: "bg-[#9d8cf0]" },
  { href: "/contratos", texto: "Contratos", Icone: FileSignature, cor: "bg-secundaria" },
  { href: "/configuracoes", texto: "Configurações", Icone: Settings, cor: "bg-[#9d8cf0]" },
] as const;

/**
 * Tem trabalho pela metade nesta tela? (10/12/2026) Tela de criar algo (…/nova, …/novo) ou um
 * formulário com coisa digitada e ainda não salva (o rascunho automático, components/rascunho.ts).
 */
function trabalhoPelaMetade(rota: string) {
  if (/\/nov[oa](?:[/?]|$)/.test(rota)) return true;
  const inicio = `syn-rascunho:${rota}|`;
  try {
    for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(inicio)) return true;
  } catch {
    /* sem acesso ao navegador */
  }
  return false;
}

/** selos: número vermelho (ex.: leads atrasados). urgentes: 🔥 piscando (ex.: pedidos do site sem ninguém chamar). */
export function Navegacao({ vertical = false, selos = {}, urgentes = {}, bloqueadas = [] }: { vertical?: boolean; selos?: Record<string, number>; urgentes?: Record<string, number>; bloqueadas?: string[] }) {
  const caminho = usePathname();
  const busca = useSearchParams();
  // 09/12/2026: cada seção lembrava a última tela aberta e sempre voltava para ela.
  // 10/12/2026 (pedido do Matheus: "muito ao pé da letra"): ao voltar para uma seção, vai para a tela
  // PRINCIPAL dela (ex.: a lista de clientes); só volta para a última tela se ficou trabalho pela metade
  // lá (criando algo ou formulário digitado e não salvo). Clicar na seção em que você já está: o começo dela.
  const [ultima, setUltima] = useState<Record<string, string>>({});
  useEffect(() => {
    const item = itens.find(({ href }) => caminho === href || caminho.startsWith(`${href}/`));
    const lidas: Record<string, string> = {};
    for (const { href } of itens) {
      const v = localStorage.getItem(`syn-ultima:${href}`);
      if (v && trabalhoPelaMetade(v)) lidas[href] = v;
    }
    if (item) {
      const q = busca.toString();
      const aqui = q ? `${caminho}?${q}` : caminho;
      localStorage.setItem(`syn-ultima:${item.href}`, aqui);
      lidas[item.href] = aqui;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o navegador (localStorage) só depois de montar
    setUltima(lidas);
  }, [caminho, busca]);
  // onde os sócios estão agora (24/11/2026): borda na cor deles + a foto no item do menu
  const equipe = useEquipe();
  return (
    <nav
      aria-label="Seções do painel"
      className={vertical ? "flex flex-col gap-1" : "-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:mx-0 md:flex-col md:overflow-visible md:px-0"}
    >
      {itens.filter(({ href }) => !bloqueadas.includes(href.slice(1))).map(({ href, texto, Icone, cor }) => {
        const ativo = caminho === href || caminho.startsWith(`${href}/`);
        const aqui = equipe.filter((p) => p.rota === href || p.rota.startsWith(`${href}/`));
        return (
          <LinkRapido
            key={href}
            href={ativo ? href : (ultima[href] ?? href)}
            aria-current={ativo ? "page" : undefined}
            title={aqui.length ? `${aqui.map((p) => p.nome).join(" e ")} ${aqui.length > 1 ? "estão" : "está"} aqui` : undefined}
            style={aqui.length ? { boxShadow: aqui.map((p, i) => `0 0 0 ${2 + i * 3}px ${p.cor}`).join(", ") } : undefined}
            className={`group flex shrink-0 items-center gap-2.5 rounded-full border-2 py-1 pr-3.5 pl-1 text-[15px] font-bold transition-all ${
              ativo
                ? "border-contorno bg-lateral-ativo text-lateral-tinta shadow-[3px_3px_0_var(--sombra)]"
                : "border-transparent text-lateral-suave hover:translate-x-0.5 hover:bg-lateral-realce hover:text-lateral-tinta"
            }`}
          >
            <span
              className={`grid size-7 place-items-center rounded-full border-2 border-contorno text-[#211d3a] ${cor} ${
                ativo ? "" : "opacity-80 group-hover:opacity-100"
              }`}
            >
              <Icone aria-hidden className="size-4" strokeWidth={2.5} />
            </span>
            {texto}
            {(urgentes[href] ?? 0) > 0 && (
              <span
                className="grid min-w-5 animate-pulse place-items-center rounded-full border-2 border-contorno bg-falha px-1 text-[11px] font-extrabold text-white tabular-nums"
                title={`${urgentes[href]} ${urgentes[href] === 1 ? "pedido" : "pedidos"} do site esperando contato`}
              >
                🔥{urgentes[href]}
              </span>
            )}
            {(selos[href] ?? 0) > 0 && (
              <span
                className="grid min-w-5 place-items-center rounded-full border-2 border-contorno bg-falha px-1 text-[11px] font-extrabold text-white tabular-nums"
                title={`${selos[href]} atrasado${selos[href] === 1 ? "" : "s"}`}
              >
                {selos[href]}
              </span>
            )}
            {aqui.length > 0 && (
              <span className="ml-auto flex -space-x-1.5" aria-label={`${aqui.map((p) => p.nome).join(" e ")} aqui`}>
                {aqui.map((p) =>
                  p.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto pequena do perfil
                    <img key={p.id} src={p.foto} alt="" className="size-5 rounded-full border-2 object-cover" style={{ borderColor: p.cor }} />
                  ) : (
                    <span key={p.id} className="grid size-5 place-items-center rounded-full text-[10px] font-extrabold text-white" style={{ background: p.cor }}>
                      {p.nome.charAt(0).toUpperCase()}
                    </span>
                  ),
                )}
              </span>
            )}
          </LinkRapido>
        );
      })}
    </nav>
  );
}
