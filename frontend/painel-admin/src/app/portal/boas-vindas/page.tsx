import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Bot, LogOut, MessagesSquare, PauseCircle, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { mostrarBoasVindas } from "@/lib/cliente/recursos";
import { exigirCliente } from "@/lib/cliente/sessao";
import { estiloCliente } from "@/lib/estilo";
import { sairDoPainelCliente } from "../entrar/acoes";
import { FaixasDiagonais, LogoSyn } from "../(painel)/ui";
import { acaoPularWhatsapp } from "../(painel)/whatsapp/acoes";
import { QrCliente } from "../(painel)/whatsapp/qr";
import { AjudaQr } from "../(painel)/suporte";

/**
 * Boas-vindas (26/11/2026): a primeira tela de quem ainda NUNCA conectou um WhatsApp. O QR Code
 * (igual ao do admin, com o login da clínica) e o que acontece depois. "Pular por agora" abre o
 * painel; o aviso de conectar continua no Início. Conectou: vai sozinho para o painel.
 */
export default async function BoasVindas() {
  const c = await exigirCliente();
  const banco = await db();
  const [{ estilo }, cfg] = await Promise.all([estiloCliente(banco, c.clinicaId), configuracaoCliente(banco, c.clinicaId)]);
  const pulou = (await cookies()).get("syn_pulou_whatsapp")?.value === c.clinicaId;
  if (!mostrarBoasVindas(cfg, pulou, c.admin)) redirect("/");
  const nome = primeiroNomeCliente(c.nome);
  const depois: [typeof Bot, string, string][] = [
    [Bot, "A IA começa a responder", "Ela responde as mensagens que chegarem no WhatsApp da empresa, do jeito combinado com a SYN."],
    [MessagesSquare, "Tudo aparece aqui", "Cada conversa, os números do dia e os relatórios ficam neste painel, ao vivo."],
    [PauseCircle, "Você no controle", "Em qualquer conversa dá para pausar a IA e responder você mesmo."],
  ];
  return (
    <main data-estilo={estilo} className="syn-fundo min-h-dvh px-4 py-6 text-tinta sm:px-6 lg:py-10">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header className="syn-surgir flex items-center justify-between gap-3">
          <LogoSyn tamanho="text-[30px] sm:text-[34px]" />
          <form action={sairDoPainelCliente}>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-tinta-media transition hover:bg-realce hover:text-tinta">
              <LogOut className="size-3.5" /> Sair
            </button>
          </form>
        </header>

        <section className="cartao relative overflow-hidden p-5 sm:p-8">
          <FaixasDiagonais />
          <div className="relative">
            <p className="text-[11px] font-bold tracking-wide text-azul uppercase">Primeiro passo</p>
            <h1 className="mt-1 font-titulo text-[24px] leading-tight font-semibold tracking-tight text-tinta sm:text-[30px]">
              {nome ? `Bem-vindo(a), ${nome}!` : "Bem-vindo(a)!"} Vamos conectar o WhatsApp da {c.clinicaNome}
            </h1>
            <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-tinta-media">
              É por ele que a IA atende os seus clientes. Leva menos de um minuto: abra o WhatsApp no celular da empresa e escaneie o QR Code.
            </p>
            <div className="mt-6 sm:mt-8">
              <QrCliente />
            </div>
            <div className="mt-6">
              <AjudaQr clinicaNome={c.clinicaNome} />
            </div>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          {depois.map(([Icone, titulo, texto]) => (
            <div key={titulo} className="cartao p-4 sm:p-5">
              <span className="grid size-10 place-items-center rounded-xl bg-[#2563eb]/15 text-azul">
                <Icone className="size-5" />
              </span>
              <p className="mt-3 text-[14px] font-semibold text-tinta">{titulo}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-tinta-media">{texto}</p>
            </div>
          ))}
        </section>

        <div className="syn-surgir flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-xs text-tinta-suave">
            <ShieldCheck className="size-4 shrink-0 text-[#22c55e]" /> A conexão é a mesma do WhatsApp Web. Dá para desconectar quando quiser, pelo próprio celular.
          </p>
          <form action={acaoPularWhatsapp}>
            <button type="submit" className="w-full rounded-full border border-linha-forte px-5 py-2.5 text-[13px] font-semibold text-tinta-media transition hover:border-[#3b82f6] hover:text-tinta sm:w-auto">
              Pular por agora e ver o painel
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

export const metadata = { title: "Conecte seu WhatsApp · SYN" };
