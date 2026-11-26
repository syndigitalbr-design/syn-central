import { redirect } from "next/navigation";
import { ChartNoAxesColumn } from "lucide-react";
import { adminPainelAtual, clienteAtual } from "@/lib/cliente/sessao";
import { db } from "@/db";
import { estiloPadraoClientes } from "@/lib/estilo";
import { FaixasDiagonais, IconeInstagram, IconeWhatsapp, LogoSyn } from "../(painel)/ui";
import { FormularioEntrarCliente } from "./formulario";

/** Login do painel do cliente (clientes.syngroup.online/entrar), no layout SYN. */
export default async function EntrarCliente() {
  if (await clienteAtual()) redirect("/");
  if (await adminPainelAtual()) redirect("/escolher");
  const estilo = await estiloPadraoClientes(await db());
  return (
    <main data-estilo={estilo} className="grid min-h-dvh gap-5 bg-papel p-4 lg:grid-cols-2 lg:p-5">
      {/* a marca: "SYN · Seu cliente não espera, sua IA também não." */}
      <section className="syn-escuro cartao relative hidden overflow-hidden lg:grid lg:place-items-center">
        <FaixasDiagonais />
        <span aria-hidden className="pointer-events-none absolute -top-10 -left-10 h-48 w-40 bg-gradient-to-br from-[#2563eb] to-transparent [clip-path:polygon(0_0,100%_0,0_100%)]" />
        <div className="relative flex flex-col items-center text-center">
          <LogoSyn tamanho="text-[88px]" />
          <p className="mt-8 font-titulo text-[24px] leading-snug font-medium text-white">
            Seu cliente não espera,
            <br />
            sua IA também não.
          </p>
          <span aria-hidden className="mt-10 h-px w-56 bg-gradient-to-r from-transparent via-[#3b82f6] to-transparent" />
          <div className="mt-8 flex items-center gap-5 text-white">
            <IconeWhatsapp className="size-8 bg-transparent! text-white" />
            <span className="h-6 w-px bg-white/25" />
            <IconeInstagram className="size-8 bg-none! text-white" />
            <span className="h-6 w-px bg-white/25" />
            <ChartNoAxesColumn className="size-7" />
          </div>
        </div>
      </section>
      <section className="grid place-items-center px-2 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <LogoSyn tamanho="text-[44px]" />
          </div>
          <h2 className="font-titulo text-[28px] font-semibold tracking-tight text-tinta">Entrar</h2>
          <p className="mt-2 mb-8 text-sm text-tinta-suave">Use o e-mail (ou o login) e a senha que a SYN te enviou.</p>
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
