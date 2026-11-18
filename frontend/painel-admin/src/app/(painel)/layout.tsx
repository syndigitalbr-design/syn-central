import { LogOut } from "lucide-react";
import { MarcaSyn } from "@/components/marca";
import { Navegacao } from "@/components/navegacao";
import { BotaoTema } from "@/components/tema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { sairDoPainel } from "../entrar/acoes";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  const admin = await exigirAdmin();
  const primeiroNome = admin.nome.trim().split(/\s+/)[0];
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr]">
      <aside className="flex flex-col gap-4 border-b-2 border-contorno bg-lateral px-4 py-5 md:sticky md:top-0 md:h-dvh md:gap-6 md:border-r-2 md:border-b-0">
        <div className="px-1">
          <MarcaSyn claro />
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

      <main className="min-w-0 px-4 py-6 md:px-10 md:py-7">
        <div className="mx-auto max-w-[1080px]">
          {/* Olá no canto de cima, com a foto do Google */}
          <div className="mb-5 flex justify-end">
            <div className="flex items-center gap-3 rounded-full border-2 border-contorno bg-superficie py-1.5 pr-4 pl-1.5 shadow-[3px_3px_0_var(--sombra)]">
              <Avatar nome={admin.nome} foto={admin.fotoUrl} />
              <p className="leading-tight">
                <span className="font-titulo text-lg font-extrabold">
                  Olá, {primeiroNome}! <span className="aceno inline-block">👋</span>
                </span>
                <span className="block text-xs text-tinta-suave">{admin.email}</span>
              </p>
            </div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

function Avatar({ nome, foto }: { nome: string; foto: string | null }) {
  if (foto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- foto da conta Google (endereço externo)
      <img
        src={foto}
        alt=""
        referrerPolicy="no-referrer"
        className="size-10 rounded-full border-2 border-contorno object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid size-10 place-items-center rounded-full border-2 border-contorno bg-secundaria font-titulo text-lg font-extrabold text-[#211d3a]"
    >
      {nome.trim().charAt(0).toUpperCase()}
    </span>
  );
}
