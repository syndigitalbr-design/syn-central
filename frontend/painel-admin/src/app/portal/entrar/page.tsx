import { redirect } from "next/navigation";
import { Clock, Hourglass, MessageCircle, ShieldCheck } from "lucide-react";
import { adminPainelAtual, clienteAtual } from "@/lib/cliente/sessao";
import { db } from "@/db";
import { linkWhatsapp, suporteSyn } from "@/lib/cliente/recursos";
import { FaixasDiagonais, LogoSyn } from "../(painel)/ui";
import { FormularioEntrarCliente } from "./formulario";

/**
 * Login do painel do cliente (clientes.syngroup.online/entrar), no layout SYN. No computador: o
 * formulário à esquerda e, à direita, a marca e uma prévia do que o cliente acompanha lá dentro.
 */
export default async function EntrarCliente() {
  if (await clienteAtual()) redirect("/");
  if (await adminPainelAtual()) redirect("/escolher");
  const linkEsqueci = linkWhatsapp(await suporteSyn(await db()), "Olá! Esqueci a senha do painel da SYN. Pode me ajudar? Meu e-mail de acesso é: ");
  // o que o cliente acompanha lá dentro (sem números de exemplo: nada inventado)
  const previa: { Icone: typeof Clock; titulo: string; texto: string }[] = [
    { Icone: MessageCircle, titulo: "Cada conversa, ao vivo", texto: "O que o cliente perguntou e o que a IA respondeu." },
    { Icone: Clock, titulo: "Os números do atendimento", texto: "Mensagens do dia, tempo de resposta e relatórios." },
    { Icone: Hourglass, titulo: "O seu retorno", texto: "Quanto tempo a IA economizou para a sua equipe." },
  ];
  return (
    <main data-estilo="syn" className="syn-fundo grid min-h-dvh gap-5 p-4 lg:grid-cols-[1fr_1.1fr] lg:p-5">
      <section className="syn-surgir grid place-items-center px-2 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-10">
            <LogoSyn tamanho="text-[44px]" />
            <p className="mt-3 text-sm text-tinta-suave lg:hidden">Seu cliente não espera, sua IA também não.</p>
          </div>
          <h1 className="font-titulo text-[28px] font-semibold tracking-tight text-tinta">Entrar</h1>
          <p className="mt-2 mb-8 text-sm text-tinta-suave">Use o e-mail (ou o login) e a senha que a SYN te enviou.</p>
          <FormularioEntrarCliente linkEsqueci={linkEsqueci} />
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

      {/* a marca e o que o cliente acompanha lá dentro */}
      <section className="syn-escuro cartao relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-center lg:px-14">
        <FaixasDiagonais />
        <span aria-hidden className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-[#2563eb]/25 blur-3xl" />
        <div className="relative max-w-md">
          <LogoSyn tamanho="text-[64px]" />
          <p className="mt-6 font-titulo text-[28px] leading-snug font-semibold text-tinta">
            Seu cliente não espera,
            <br />
            sua IA também não.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-tinta-media">Aqui você acompanha, em tempo real, tudo o que a sua IA faz no WhatsApp da sua empresa.</p>
          <ul className="mt-8 space-y-3">
            {previa.map(({ Icone, titulo, texto }, i) => (
              <li key={titulo} className="syn-surgir relative flex items-center gap-4 overflow-hidden rounded-2xl border border-linha bg-superficie/80 px-4 py-3.5 backdrop-blur" style={{ animationDelay: `${200 + i * 140}ms` }}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#2563eb]/15 text-azul">
                  <Icone className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-tinta">{titulo}</span>
                  <span className="mt-0.5 block text-xs text-tinta-suave">{texto}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-center gap-2 text-xs text-tinta-suave">
            <ShieldCheck className="size-4 text-[#22c55e]" /> Você só vê os dados da sua empresa.
          </p>
        </div>
      </section>
    </main>
  );
}
