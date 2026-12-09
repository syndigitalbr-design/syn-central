import Link from "next/link";
import { ArrowRight, Inbox, PhoneCall } from "lucide-react";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { crmContatos } from "@/db/schema";
import { listarOpcoes } from "@/lib/opcoes";
import { exigirAdmin } from "@/lib/auth/sessao";
import { triagem } from "@/lib/crm-triagem";
import { AbasOperacao } from "../abas";
import { acaoSalvarLeadsIa } from "../acoes";
import { LeadsComIa } from "./leads-ia";

/**
 * Operação → Prospecção (simplificada em 09/12/2026, pedido do Matheus: "muita coisa, não entendo nada").
 * Só uma coisa: trazer leads com a IA. Eles caem no monte da Triagem (Metas → Triagem); de lá cada um
 * puxa os seus e trabalha em Prospectar. Os jeitos antigos (colar números, planilha, cadastro rápido,
 * minerar) e as tabelas do funil saíram desta tela.
 */
export default async function Prospeccao() {
  await exigirAdmin();
  const banco = await db();
  const [areas, contatos, t] = await Promise.all([
    listarOpcoes(banco, "area"),
    banco
      .select({ e: crmContatos.empresa, n: crmContatos.nicho, c: crmContatos.cidade, w: crmContatos.whatsapp, t: crmContatos.telefone })
      .from(crmContatos),
    triagem(banco),
  ]);
  const nichos = [...new Set([...areas.map((a) => a.nome), ...contatos.map((c) => c.n?.trim() ?? "").filter(Boolean)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const cidades = [...new Set(contatos.map((c) => c.c?.trim() ?? "").filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  // para o prompt não repetir e para a prévia marcar quem já existe
  const jaTenho = contatos.map((l) => [l.e, l.n ?? "", l.c ?? "", (l.w || l.t || "").replace(/\D/g, "").slice(-9)] as [string, string, string, string]);

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Prospecção: traga leads com a IA. Eles caem na Triagem, de onde cada um puxa os seus." />
      <AbasOperacao atual="/operacao/prospeccao" />
      <div className="space-y-4">
        {/* o caminho, em 3 passos */}
        <ol className="grid gap-2 sm:grid-cols-3">
          <li className="rounded-2xl border-2 border-contorno bg-acao/15 p-3">
            <p className="font-titulo text-lg font-extrabold">1. Trazer leads</p>
            <p className="text-sm text-tinta-suave">Aqui embaixo, com a IA.</p>
          </li>
          <Link href="/operacao/metas?aba=triagem" className="rounded-2xl border-2 border-linha bg-superficie p-3 hover:border-contorno">
            <p className="flex items-center gap-2 font-titulo text-lg font-extrabold">
              <Inbox aria-hidden className="size-5" /> 2. Triagem <ArrowRight aria-hidden className="ml-auto size-4" />
            </p>
            <p className="text-sm text-tinta-suave">
              <b className="text-tinta">{t.total}</b> {t.total === 1 ? "lead esperando" : "leads esperando"} alguém puxar.
            </p>
          </Link>
          <Link href="/operacao/prospectar" className="rounded-2xl border-2 border-linha bg-superficie p-3 hover:border-contorno">
            <p className="flex items-center gap-2 font-titulo text-lg font-extrabold">
              <PhoneCall aria-hidden className="size-5" /> 3. Prospectar <ArrowRight aria-hidden className="ml-auto size-4" />
            </p>
            <p className="text-sm text-tinta-suave">Mandar mensagem, ligar e marcar o que aconteceu.</p>
          </Link>
        </ol>

        <Painel faixa="amarelo" titulo="Leads com IA" descricao="Escolha o nicho e a cidade, copie o pedido, cole na IA e cole a resposta aqui. O painel arruma tudo e não deixa repetir lead.">
          <LeadsComIa nichos={nichos} cidades={cidades} jaTenho={jaTenho} salvar={acaoSalvarLeadsIa} />
        </Painel>
      </div>
    </>
  );
}
