import { LogOut } from "lucide-react";
import { MarcaSyn } from "@/components/marca";
import { Navegacao } from "@/components/navegacao";
import { BotaoTema } from "@/components/tema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { sairDoPainel } from "../entrar/acoes";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  const admin = await exigirAdmin();
  const inicial = admin.nome.trim().charAt(0).toUpperCase();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr]">
      <aside className="flex flex-col gap-4 md:gap-6 border-b-2 border-contorno bg-lateral px-4 py-5 md:sticky md:top-0 md:h-dvh md:border-r-2 md:border-b-0">
        <div className="px-1">
          <MarcaSyn claro />
        </div>
        <Navegacao />
        <div className="mt-auto flex items-center gap-2 md:block md:space-y-3">
          <BotaoTema claro />
          <div className="flex flex-1 items-center gap-3 rounded-2xl border-2 border-contorno bg-superficie p-2.5 text-tinta shadow-[3px_3px_0_var(--sombra)]">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno bg-atencao font-titulo text-lg font-extrabold text-[#1e1b3a]"
            >
              {inicial}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{admin.nome}</p>
              <p className="truncate text-xs text-tinta-suave">{admin.email}</p>
            </div>
            <form action={sairDoPainel}>
              <button
                title="Sair"
                className="grid size-9 place-items-center rounded-full text-tinta-suave transition-colors hover:bg-falha hover:text-white"
              >
                <LogOut aria-hidden className="size-4" strokeWidth={2.5} />
                <span className="sr-only">Sair</span>
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-10 md:py-9">
        <div className="mx-auto max-w-[1080px]">{children}</div>
      </main>
    </div>
  );
}
