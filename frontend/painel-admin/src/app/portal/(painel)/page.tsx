import Link from "next/link";
import { ArrowUpRight, Bot, MessageCircle, Smartphone, UserRound, Users } from "lucide-react";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import { contatosCliente, resumoCliente, situacaoCliente } from "@/lib/cliente/dados";
import { horaBrasilia, saudacaoDaHora } from "@/lib/hora";

const quando = (d: Date | null) => {
  if (!d) return "";
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const dia = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return dia === hoje ? d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : dia.slice(0, 5);
};

/** Início do painel do cliente: como está o atendimento hoje e no mês, e as últimas conversas. */
export default async function InicioCliente() {
  const c = await exigirCliente();
  const banco = await db();
  const [s, r, ultimas] = await Promise.all([situacaoCliente(banco, c.clinicaId), resumoCliente(banco, c.clinicaId), contatosCliente(banco, c.clinicaId, 6)]);
  const conectado = s?.whatsapp === "conectado";
  const iaLigada = s?.modo === "ia";
  const taxa = r.mes.recebidas ? Math.round((r.mes.respondidas / r.mes.recebidas) * 100) : null;

  const numeros: { nome: string; valor: number; extra: string; Icone: typeof MessageCircle }[] = [
    { nome: "Mensagens hoje", valor: r.hoje.recebidas, extra: `${r.hoje.respondidas} respondidas pela IA`, Icone: MessageCircle },
    { nome: "Contatos novos hoje", valor: r.hoje.leads, extra: `${r.mes.leads} no mês`, Icone: Users },
    { nome: "Respostas da IA no mês", valor: r.mes.respondidas, extra: taxa === null ? "nenhuma mensagem ainda" : `${taxa}% das mensagens`, Icone: Bot },
  ];

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[28px] bg-lateral px-6 py-8 text-lateral-tinta sm:px-10 sm:py-10">
        <span aria-hidden className="absolute -top-20 -right-10 size-72 rounded-full bg-acao/30 blur-3xl" />
        <span aria-hidden className="absolute -bottom-24 left-1/3 size-72 rounded-full bg-lateral-tinta/10 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm font-semibold text-lateral-tinta/70">{saudacaoDaHora(horaBrasilia(new Date()))},</p>
            <h1 className="font-titulo text-3xl font-extrabold tracking-tight sm:text-4xl">{primeiroNomeCliente(c.nome)}</h1>
            <p className="mt-2 max-w-lg text-lateral-tinta/80">
              {r.esperandoHumano
                ? `${r.esperandoHumano === 1 ? "1 pessoa está esperando" : `${r.esperandoHumano} pessoas estão esperando`} alguém da sua equipe no WhatsApp.`
                : "Ninguém esperando por você agora. A IA está cuidando do atendimento."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm font-semibold">
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 ${conectado ? "bg-lateral-tinta/15" : "bg-falha text-white"}`}>
              <Smartphone className="size-4" /> WhatsApp {conectado ? "conectado" : "desconectado"}
            </span>
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 ${iaLigada ? "bg-lateral-tinta/15" : "bg-lateral-tinta/10 text-lateral-tinta/70"}`}>
              <Bot className="size-4" /> IA {iaLigada ? "atendendo" : "desligada"}
            </span>
          </div>
        </div>
      </section>

      {!conectado && (
        <Link href="/whatsapp" className="cartao flex items-center justify-between gap-4 border-falha px-5 py-4">
          <span>
            <b className="text-falha">O WhatsApp está desconectado.</b> Enquanto isso a IA não responde. Toque aqui para conectar de novo.
          </span>
          <ArrowUpRight className="size-5 shrink-0 text-falha" />
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {numeros.map(({ nome, valor, extra, Icone }) => (
          <div key={nome} className="cartao p-5">
            <span className="grid size-10 place-items-center rounded-2xl bg-superficie-2 text-tinta">
              <Icone className="size-5" />
            </span>
            <p className="mt-4 text-4xl font-extrabold tracking-tight tabular-nums">{valor.toLocaleString("pt-BR")}</p>
            <p className="mt-1 font-semibold">{nome}</p>
            <p className="text-sm text-tinta-suave">{extra}</p>
          </div>
        ))}
      </div>

      <section className="cartao p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-titulo text-lg font-extrabold">Últimas conversas</h2>
          <Link href="/conversas" className="text-sm font-semibold text-tinta hover:underline">
            Ver todas
          </Link>
        </div>
        {ultimas.length === 0 ? (
          <p className="text-tinta-suave">Nenhuma conversa ainda.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {ultimas.map((u) => (
              <li key={u.id}>
                <Link href={`/conversas?contato=${u.id}`} className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-superficie-2">
                  {u.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto pequena do contato, guardada no banco
                    <img src={u.foto} alt="" className="size-10 rounded-full object-cover" />
                  ) : (
                    <span className="grid size-10 place-items-center rounded-full bg-acao/20 text-tinta">
                      <UserRound className="size-5" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <b className="truncate">{u.nome || u.telefone}</b>
                      {u.transferida && <span className="rounded-full bg-acao/20 px-2 text-[11px] font-bold text-tinta">esperando você</span>}
                    </span>
                    <span className="block truncate text-sm text-tinta-suave">
                      {u.ultimaOrigem === "ia" ? "IA: " : u.ultimaOrigem === "humano" ? "Você: " : ""}
                      {u.ultimoTexto ?? ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-tinta-suave">{quando(u.ultimaEm)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
