import { redirect } from "next/navigation";
import { clienteAtual } from "@/lib/cliente/sessao";
import { db } from "@/db";
import { estiloPadraoClientes } from "@/lib/estilo";
import { FormularioEntrarCliente } from "./formulario";

/** Login do painel do cliente (clientes.syngroup.online/entrar). */
export default async function EntrarCliente() {
  if (await clienteAtual()) redirect("/");
  const estilo = await estiloPadraoClientes(await db());
  return (
    <main data-estilo={estilo} className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-lateral p-12 text-lateral-tinta lg:flex lg:flex-col lg:justify-between">
        <span aria-hidden className="absolute -top-24 -right-24 size-96 rounded-full bg-acao/25 blur-2xl" />
        <span aria-hidden className="absolute -bottom-32 -left-16 size-[28rem] rounded-full bg-lateral-tinta/10 blur-2xl" />
        <p className="relative text-lg font-extrabold tracking-tight">SYN</p>
        <div className="relative max-w-md">
          <h1 className="font-titulo text-4xl leading-tight font-extrabold">O atendimento da sua empresa, num lugar só.</h1>
          <p className="mt-4 text-lateral-tinta/80">Veja as conversas da IA no seu WhatsApp, quem precisa de você e como foi o mês.</p>
        </div>
        <p className="relative text-sm text-lateral-tinta/60">Atendimento com IA no WhatsApp · SynGroup</p>
      </section>
      <section className="grid place-items-center px-5 py-12">
        <div className="w-full max-w-sm">
          <p className="mb-8 text-2xl font-extrabold text-tinta lg:hidden">SYN</p>
          <h2 className="font-titulo text-3xl font-extrabold tracking-tight">Entrar</h2>
          <p className="mt-2 mb-8 text-tinta-suave">Use o e-mail e a senha que a SYN te enviou.</p>
          <FormularioEntrarCliente />
          <p className="mt-8 text-center text-xs text-tinta-suave">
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
