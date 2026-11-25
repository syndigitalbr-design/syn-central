import { EquipeAoVivo } from "@/components/equipe-ao-vivo";
import { LogOut } from "lucide-react";
import { cookies } from "next/headers";
import { BoasVindas } from "@/components/boas-vindas";
import { fraseDeBoasVindas } from "@/lib/boas-vindas";
import { ProvedorAoVivo } from "@/components/ao-vivo";
import { ProvedorSomenteLeitura } from "@/components/formulario";
import { Avatar } from "@/components/avatar";
import { GavetaCelular } from "@/components/gaveta";
import { Navegacao } from "@/components/navegacao";
import { ProvedorPresenca, QuemOnline } from "@/components/presenca";
import { BotaoTema } from "@/components/tema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { sairDoPainel } from "../entrar/acoes";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  const admin = await exigirAdmin();
  const primeiroNome = admin.nome.trim().split(/\s+/)[0];
  // selo vermelho no menu: leads atrasados na Operação (etapa 2, 24/11/2026)
  const { resumoCrm } = await import("@/lib/crm");
  const { db } = await import("@/db");
  // animação de boas-vindas logo depois do login (o aviso vem do entrar)
  const bemVindo = (await cookies()).get("syn_bem_vindo")?.value ?? null;
  const selos = { "/operacao": await resumoCrm(await db()).then((r) => r.atrasados).catch(() => 0) };

  const ola = (
    <a
      href="/configuracoes"
      className="flex items-center gap-3 rounded-2xl border-2 border-contorno bg-acao p-2 text-acao-texto shadow-[3px_3px_0_var(--sombra)] transition-transform hover:-translate-y-0.5"
    >
      <Avatar nome={admin.nome} foto={admin.fotoUrl} />
      <p className="min-w-0 leading-tight">
        <span className="block truncate font-titulo text-lg font-extrabold">
          Olá, {primeiroNome}! <span className="aceno inline-block">👋</span>
        </span>
        <span className="block truncate text-xs opacity-75">{admin.email}</span>
      </p>
    </a>
  );

  const rodape = (
    <div className="mt-auto flex flex-col items-stretch gap-1">
      <BotaoTema claro sempreComTexto />
      <form action={sairDoPainel}>
        <button className="inline-flex w-full items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold text-lateral-suave transition-colors hover:bg-falha hover:text-white">
          <LogOut aria-hidden className="size-4" strokeWidth={2.5} />
          Sair
        </button>
      </form>
    </div>
  );

  return (
    <ProvedorPresenca>
      <ProvedorAoVivo>
      <EquipeAoVivo>
      {bemVindo && (
        <BoasVindas
          nome={primeiroNome}
          foto={admin.fotoUrl}
          // sorteio fixo por login: a mesma frase mesmo se a tela se atualizar durante a animação
          frase={fraseDeBoasVindas(
            primeiroNome,
            bemVindo === "primeira" ? null : new Date(bemVindo),
            new Date(),
            [...bemVindo].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1000, 7) / 1000,
          )}
        />
      )}
      {/* celular: barra fina no topo + gaveta */}
      <GavetaCelular
        topo={
          <a href="/configuracoes" className="flex items-center gap-2 text-lateral-tinta">
            <Avatar nome={admin.nome} foto={admin.fotoUrl} tamanho="size-9" />
            <span className="truncate font-titulo text-lg font-extrabold">
              Olá, {primeiroNome}! <span className="aceno inline-block">👋</span>
            </span>
          </a>
        }
      >
        {ola}
        <QuemOnline />
        <Navegacao vertical selos={selos} />
        {rodape}
      </GavetaCelular>

      {/* computador: a tela tem altura fixa; o menu e o conteúdo rolam cada um por si,
          com barra de rolagem própria (não depende da rolagem da página) */}
      <div className="min-h-dvh md:grid md:h-dvh md:grid-cols-[228px_1fr] md:overflow-hidden">
        <aside className="relative hidden flex-col gap-4 border-r-2 border-contorno bg-lateral px-3 py-3 md:flex md:min-h-0 md:overflow-y-auto">
          {ola}
          <QuemOnline />
          <Navegacao vertical selos={selos} />
          {rodape}
        </aside>

        {/* relative: nada posicionado lá dentro escapa e cria uma segunda rolagem na página */}
        <main id="conteudo-painel" className="relative min-w-0 px-3 py-3 sm:px-4 md:min-h-0 md:overflow-y-auto md:px-6 md:py-4" style={{ scrollbarGutter: "stable" }}>
          <div className="mx-auto max-w-[1280px]">
            {admin.papel === "leitura" && (
              <p className="mb-3 rounded-xl border-2 border-contorno bg-atencao/30 px-3 py-1.5 text-sm font-bold">
                👀 Seu acesso é só leitura: você vê tudo, mas os botões de salvar ficam desligados.
              </p>
            )}
            <ProvedorSomenteLeitura ligado={admin.papel === "leitura"}>{children}</ProvedorSomenteLeitura>
          </div>
        </main>
      </div>
      </EquipeAoVivo>
      </ProvedorAoVivo>
    </ProvedorPresenca>
  );
}
