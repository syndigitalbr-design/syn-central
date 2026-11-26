import { redirect } from "next/navigation";
import { clienteAtual } from "@/lib/cliente/sessao";
import { FormularioEntrarCliente } from "./formulario";

/** Login do painel do cliente (app.syngroup.online/entrar). */
export default async function EntrarCliente() {
  if (await clienteAtual()) redirect("/");
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-p-marca p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <span aria-hidden className="absolute -top-24 -right-24 size-96 rounded-full bg-p-destaque/25 blur-2xl" />
        <span aria-hidden className="absolute -bottom-32 -left-16 size-[28rem] rounded-full bg-white/10 blur-2xl" />
        <p className="relative text-lg font-extrabold tracking-tight">SYN</p>
        <div className="relative max-w-md">
          <h1 className="text-4xl leading-tight font-extrabold">O atendimento da sua empresa, num lugar só.</h1>
          <p className="mt-4 text-white/80">Veja as conversas da IA no seu WhatsApp, quem precisa de você e como foi o mês.</p>
        </div>
        <p className="relative text-sm text-white/60">Atendimento com IA no WhatsApp · SynGroup</p>
      </section>
      <section className="grid place-items-center px-5 py-12">
        <div className="w-full max-w-sm">
          <p className="mb-8 text-2xl font-extrabold text-p-marca lg:hidden">SYN</p>
          <h2 className="text-3xl font-extrabold tracking-tight">Entrar</h2>
          <p className="mt-2 mb-8 text-p-suave">Use o e-mail e a senha que a SYN te enviou.</p>
          <FormularioEntrarCliente />
          <p className="mt-8 text-center text-xs text-p-suave">
            <a href="/privacidade" className="underline">
              Privacidade
            </a>{" "}
            ·{" "}
            <a href="/termos" className="underline">
              Termos
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
