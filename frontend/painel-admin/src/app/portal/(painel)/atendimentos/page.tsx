import Link from "next/link";
import { Bot, UserRound } from "lucide-react";
import { db } from "@/db";
import { atendimentosPainel } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { telefone } from "@/lib/formato";
import { CabecalhoTela, FotoContato } from "../ui";

const quando = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Atendimentos (layout SYN): cada conversa dos últimos 30 dias, quem atendeu e quantas mensagens. */
export default async function AtendimentosCliente() {
  const c = await exigirCliente();
  const lista = await atendimentosPainel(await db(), c.clinicaId, 30);
  const total = lista.length;
  const soIa = lista.filter((a) => a.daEquipe === 0 && a.daIa > 0).length;
  const comEquipe = lista.filter((a) => a.daEquipe > 0).length;
  const resumo: [string, number][] = [
    ["Atendimentos (30 dias)", total],
    ["Resolvidos só pela IA", soIa],
    ["Com alguém da equipe", comEquipe],
  ];
  return (
    <div>
      <CabecalhoTela titulo="Atendimentos" subtitulo="Cada conversa dos últimos 30 dias e quem atendeu." />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        {resumo.map(([nome, n]) => (
          <div key={nome} className="cartao p-5">
            <p className="font-titulo text-[28px] font-bold text-tinta tabular-nums">{n.toLocaleString("pt-BR")}</p>
            <p className="mt-1 text-[13px] text-tinta-media">{nome}</p>
          </div>
        ))}
      </div>
      <section className="cartao overflow-hidden">
        {lista.length === 0 ? (
          <p className="p-6 text-sm text-tinta-suave">Nenhum atendimento nos últimos 30 dias.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {lista.map((a) => (
              <li key={a.id}>
                <Link href={`/conversas/${a.contatoId}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 transition hover:bg-realce sm:px-5">
                  <FotoContato foto={a.foto} className="size-9" />
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block truncate text-[14px] font-semibold text-tinta">{a.nome || telefone(a.telefone)}</span>
                    <span className="text-xs text-tinta-suave">Começou {quando(a.iniciadaEm)}</span>
                  </span>
                  <span className="text-xs text-tinta-media tabular-nums">{a.recebidas} recebidas</span>
                  <span className="inline-flex items-center gap-1 text-xs text-tinta-media">
                    {a.daEquipe > 0 ? <UserRound className="size-3.5 text-[#22c55e]" /> : <Bot className="size-3.5 text-azul" />}
                    {a.daEquipe > 0 ? "Equipe + IA" : "IA"}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${a.status === "encerrada" ? "border-[#22c55e]/50 bg-[#22c55e]/10 text-verde-suave" : "border-[#3b82f6]/60 bg-[#1d4ed8]/15 text-azul-suave"}`}
                  >
                    {a.status === "encerrada" ? "Resolvido" : "Em andamento"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
