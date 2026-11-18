import { LogOut } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Navegacao } from "@/components/navegacao";
import { ProvedorPresenca, QuemOnline } from "@/components/presenca";
import { BotaoTema } from "@/components/tema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { sairDoPainel } from "../entrar/acoes";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  const admin = await exigirAdmin();
  const primeiroNome = admin.nome.trim().split(/\s+/)[0];
  return (
    <ProvedorPresenca>
      <div className="min-h-dvh md:grid md:grid-cols-[228px_1fr]">
        <aside className="flex flex-col gap-3 border-b-2 border-contorno bg-lateral px-3 py-3 md:sticky md:top-0 md:h-dvh md:gap-4 md:overflow-y-auto md:border-r-2 md:border-b-0">
          {/* Olá, com a foto */}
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

          <QuemOnline />
          <Navegacao />

          <div className="mt-auto flex items-center gap-1 md:flex-col md:items-stretch">
            <BotaoTema claro />
            <form action={sairDoPainel}>
              <button className="inline-flex w-full items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold text-white/85 transition-colors hover:bg-falha hover:text-white">
                <LogOut aria-hidden className="size-4" strokeWidth={2.5} />
                Sair
              </button>
            </form>
          </div>
        </aside>

        <main className="min-w-0 px-4 py-3 md:px-6 md:py-4">
          <div className="mx-auto max-w-[1280px]">{children}</div>
        </main>
      </div>
    </ProvedorPresenca>
  );
}
