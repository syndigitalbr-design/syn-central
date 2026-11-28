import Link from "next/link";
import { CircleDollarSign, MessagesSquare, Percent, Trophy, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { ETAPAS_CRM_CLIENTE } from "@/db/schema";
import { dataParaDia } from "@/lib/agenda-datas";
import { funilCliente, NOMES_ETAPA } from "@/lib/cliente/crm";
import { exigirCliente } from "@/lib/cliente/sessao";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { RecursoBloqueado, WhatsappPrimeiro } from "../trava";
import { temAcesso } from "@/lib/cliente/planos";
import { centavosParaCampo } from "@/lib/dinheiro";
import { reais, telefone } from "@/lib/formato";
import { CabecalhoTela, FotoContato } from "../ui";
import { acaoMoverCrm, acaoSalvarCrm } from "./acoes";
import { QuadroCrm, type ColunaCrm } from "./quadro";

const CORES: Record<string, string> = { novo: "bg-[#3b82f6]", conversando: "bg-[#8b5cf6]", agendado: "bg-[#f59e0b]", cliente: "bg-[#22c55e]", perdido: "bg-[#94a3b8]" };
const FUSO = { timeZone: "America/Sao_Paulo" } as const;
const dataBr = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
function ultimaVez(d: Date | null) {
  if (!d) return "Ainda sem mensagens";
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (dias <= 0) return `Hoje, ${d.toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", minute: "2-digit" })}`;
  if (dias === 1) return "Ontem";
  return `Há ${dias} dias`;
}

/**
 * CRM do cliente (28/11/2026): o funil da empresa. Todos os contatos do WhatsApp entram sozinhos em
 * "Novos contatos"; o cliente arrasta para Em conversa, Agendado, Virou cliente ou Perdido e anota
 * valor, próximo contato e observações (clicar no cartão). Integração com outro CRM: a SYN configura
 * no admin (pendente).
 */
export default async function CrmCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const banco = await db();
  const cfg = await configuracaoCliente(banco, c.clinicaId);
  // CRM é do ELITE: nos outros planos, o convite para mudar (28/11/2026)
  if (!temAcesso(cfg?.plano, "crm")) return <RecursoBloqueado recurso="crm" planoAtual={cfg?.plano} clinicaNome={c.clinicaNome} />;
  if (travadoSemWhatsapp(cfg, c.admin)) return <WhatsappPrimeiro oQue="o seu CRM" clinicaNome={c.clinicaNome} />;
  const f = await funilCliente(banco, c.clinicaId);
  const hoje = dataParaDia(new Date());
  const colunas: ColunaCrm[] = f.colunas.map((col) => ({
    etapa: col.etapa,
    nome: col.nome,
    cor: CORES[col.etapa],
    valor: col.valorCentavos ? reais(col.valorCentavos) : null,
    cartoes: col.cartoes.map((x) => ({
      id: x.id,
      nome: x.nome || telefone(x.telefone),
      foto: x.foto,
      valor: x.valorCentavos ? reais(x.valorCentavos) : null,
      proximo: x.proximoContato ? `Falar em ${dataBr(x.proximoContato)}` : null,
      atrasado: !!x.proximoContato && x.proximoContato <= hoje && col.etapa !== "cliente" && col.etapa !== "perdido",
      notas: x.notas,
      ultima: ultimaVez(x.ultimaEm),
    })),
  }));
  const aberto = typeof sp.c === "string" ? f.colunas.flatMap((col) => col.cartoes).find((x) => x.id === sp.c) : undefined;

  const resumo: [typeof Trophy, string, string, string][] = [
    [MessagesSquare, "Contatos no funil", String(f.total), "text-azul bg-[#2563eb]/12"],
    [CircleDollarSign, "Em negociação", reais(f.emAberto), "text-laranja-suave bg-[#f59e0b]/12"],
    [Trophy, "Ganho (viraram clientes)", reais(f.ganhoCentavos), "text-verde-suave bg-[#22c55e]/12"],
    [Percent, "Conversão", f.conversao === null ? "—" : `${f.conversao}%`, "text-roxo-suave bg-[#8b5cf6]/12"],
  ];

  return (
    <div>
      <CabecalhoTela titulo="CRM" subtitulo="O caminho de cada cliente, do primeiro oi até fechar. Arraste os cartões entre as colunas." />
      <div className="mb-4 grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        {resumo.map(([Icone, nome, valor, cor]) => (
          <div key={nome} className="flex items-center gap-3 rounded-2xl border border-linha bg-superficie px-3.5 py-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${cor}`}>
              <Icone className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-lg leading-tight font-bold text-tinta">{valor}</span>
              <span className="block truncate text-[12px] text-tinta-suave">{nome}</span>
            </span>
          </div>
        ))}
      </div>

      {f.total === 0 ? (
        <p className="cartao p-8 text-center text-sm text-tinta-suave">Quando alguém falar com o seu WhatsApp, a pessoa aparece aqui sozinha, em “Novos contatos”.</p>
      ) : (
        <QuadroCrm colunas={colunas} mover={acaoMoverCrm} />
      )}

      {aberto && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <Link href="/crm" aria-label="Fechar" className="flex-1 bg-black/40" />
          <aside className="syn-surgir flex h-full w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-linha bg-superficie p-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <FotoContato foto={aberto.foto} className="size-12" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold text-tinta">{aberto.nome || telefone(aberto.telefone)}</p>
                <p className="text-xs text-tinta-suave">
                  {telefone(aberto.telefone)} · contato desde {aberto.desde.toLocaleDateString("pt-BR", FUSO)}
                </p>
              </div>
              <Link href="/crm" aria-label="Fechar" className="rounded-full p-2 text-tinta-media hover:bg-realce">
                <X className="size-5" />
              </Link>
            </div>
            <Link href={`/conversas?c=${aberto.id}`} className="inline-flex w-fit items-center gap-2 rounded-full border border-[#3b82f6]/60 px-4 py-2 text-[13px] font-semibold text-azul hover:bg-[#2563eb]/10">
              <MessagesSquare className="size-4" /> Ver a conversa
            </Link>
            <Formulario acao={acaoSalvarCrm.bind(null, aberto.id)} textoBotao="Salvar" className="space-y-3">
              <label className="block text-sm font-semibold text-tinta">
                Etapa
                <select name="etapa" defaultValue={aberto.etapa} className="mt-1 block w-full rounded-lg border border-linha bg-papel px-3 py-2 text-sm font-normal text-tinta">
                  {ETAPAS_CRM_CLIENTE.map((e) => (
                    <option key={e} value={e}>
                      {NOMES_ETAPA[e]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold text-tinta">
                Valor (R$)
                <input name="valor" inputMode="decimal" defaultValue={centavosParaCampo(aberto.valorCentavos)} placeholder="ex.: 1.500,00" className="mt-1 block w-full rounded-lg border border-linha bg-papel px-3 py-2 text-sm font-normal text-tinta" />
                <span className="mt-1 block text-xs font-normal text-tinta-suave">Quanto este cliente vale ou pode valer para a empresa.</span>
              </label>
              <label className="block text-sm font-semibold text-tinta">
                Próximo contato
                <input type="date" name="proximo" defaultValue={aberto.proximoContato ?? ""} className="mt-1 block w-full rounded-lg border border-linha bg-papel px-3 py-2 text-sm font-normal text-tinta" />
              </label>
              <label className="block text-sm font-semibold text-tinta">
                Anotações
                <textarea name="notas" rows={5} maxLength={5000} defaultValue={aberto.notas} placeholder="O que a pessoa quer, combinados, preferências…" className="mt-1 block w-full rounded-lg border border-linha bg-papel px-3 py-2 text-sm font-normal text-tinta" />
              </label>
            </Formulario>
          </aside>
        </div>
      )}
    </div>
  );
}
