import { LogOut } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Navegacao } from "@/components/navegacao";
import { BotaoTema } from "@/components/tema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { sairDoPainel } from "../entrar/acoes";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  const admin = await exigirAdmin();
  const primeiroNome = admin.nome.trim().split(/\s+/)[0];
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
      <aside className="flex flex-col gap-4 border-b-2 border-contorno bg-lateral px-3 py-4 md:sticky md:top-0 md:h-dvh md:gap-5 md:overflow-y-auto md:border-r-2 md:border-b-0">
        {/* Olá, com a foto */}
        <div className="flex items-center gap-3 rounded-2xl border-2 border-contorno bg-superficie-2 p-2 text-tinta shadow-[3px_3px_0_var(--sombra)]">
          <Avatar nome={admin.nome} foto={admin.fotoUrl} />
          <p className="min-w-0 leading-tight">
            <span className="block truncate font-titulo text-lg font-extrabold">
              Olá, {primeiroNome}! <span className="aceno inline-block">👋</span>
            </span>
            <span className="block truncate text-xs text-tinta-suave">{admin.email}</span>
          </p>
        </div>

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

      <main className="min-w-0 px-4 py-5 md:px-8 md:py-6">
        <div className="mx-auto max-w-[1240px]">{children}</div>
      </main>
    </div>
  );
}
