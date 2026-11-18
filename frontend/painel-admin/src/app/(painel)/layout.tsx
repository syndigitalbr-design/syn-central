import { LogOut } from "lucide-react";
import { MarcaSyn } from "@/components/marca";
import { Navegacao } from "@/components/navegacao";
import { exigirAdmin } from "@/lib/auth/sessao";
import { sairDoPainel } from "../entrar/acoes";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  const admin = await exigirAdmin();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
      <aside className="flex flex-col gap-6 bg-tinta px-4 py-5 text-white md:sticky md:top-0 md:h-dvh">
        <div className="flex items-center gap-3 px-1">
          <MarcaSyn claro />
          <div>
            <p className="font-titulo text-lg font-bold leading-none">SYN</p>
            <p className="text-xs text-white/60">Central das clínicas</p>
          </div>
        </div>
        <Navegacao />
        <div className="mt-auto hidden border-t border-white/10 pt-4 md:block">
          <p className="truncate px-1 text-sm font-medium">{admin.nome}</p>
          <p className="truncate px-1 text-xs text-white/60">{admin.email}</p>
          <form action={sairDoPainel} className="mt-3">
            <button className="flex items-center gap-2 rounded-campo px-1 py-1 text-sm text-white/70 hover:text-white">
              <LogOut aria-hidden className="size-4" /> Sair
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-10 md:py-8">
        <div className="mx-auto max-w-[1080px]">{children}</div>
      </main>
    </div>
  );
}
