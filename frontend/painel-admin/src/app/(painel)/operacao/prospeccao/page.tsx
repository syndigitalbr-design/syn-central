import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { crmContatos } from "@/db/schema";
import { listarOpcoes } from "@/lib/opcoes";
import { exigirAdmin } from "@/lib/auth/sessao";
import { triagem } from "@/lib/crm-triagem";
import { AbasOperacao } from "../abas";
import { acaoSalvarLeadsIa } from "../acoes";
import { LeadsComIa } from "./leads-ia";
import { PassosProspeccao } from "../passos";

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
      <Cabecalho titulo="Operação" descricao="Prospecção em 3 passos: 1. traga leads com a IA, 2. puxe os seus na Triagem, 3. fale com cada um em Prospectar." />
      <AbasOperacao atual="/operacao/prospeccao" />
      <PassosProspeccao atual="trazer" naTriagem={t.total} />
      <div className="space-y-4">

        <Painel faixa="amarelo" titulo="Leads com IA" descricao="Escolha o nicho e a cidade, copie o pedido, cole na IA e cole a resposta aqui. O painel arruma tudo e não deixa repetir lead.">
          <LeadsComIa nichos={nichos} cidades={cidades} jaTenho={jaTenho} salvar={acaoSalvarLeadsIa} />
        </Painel>
      </div>
    </>
  );
}
