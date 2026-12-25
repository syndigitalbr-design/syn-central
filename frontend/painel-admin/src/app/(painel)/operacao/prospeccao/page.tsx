import Link from "next/link";
import { asc } from "drizzle-orm";
import { Sparkles, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { admins, crmContatos } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { lerModeloMensagem, MODELO_PADRAO_MENSAGEM } from "@/lib/crm-ia-followup";
import { contarProspeccao, ehAba, ehDono, listarProspeccao, mandadasHoje } from "@/lib/crm-prospeccao";
import { listarOpcoes } from "@/lib/opcoes";
import { AbasOperacao } from "../abas";
import { acaoDesfazerProspeccao, acaoDistribuir, acaoEscreverFollowup, acaoMarcarProspeccao, acaoPuxar, acaoSalvarLeadsIa, acaoSalvarModeloMensagem } from "../acoes";
import { FilaProspeccao } from "./fila";
import { LeadsComIa } from "./leads-ia";

const texto = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * Operação → Prospecção, tudo numa tela só (24/12/2026, pedido do Matheus: "super confuso, lento").
 * Substituiu os 3 passos (Trazer leads, Triagem e Prospectar). Trazer leads abre aqui em cima
 * (?trazer=1) e eles caem em "Para chamar" de quem trouxe.
 */
export default async function Prospeccao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const eu = await exigirAdmin();
  const sp = await searchParams;
  const aba = ehAba(sp.aba) ? sp.aba : "chamar";
  const dono = ehDono(sp.de) ? sp.de : "meus";
  const trazer = sp.trazer === "1";
  const banco = await db();
  const f = { dono, euId: eu.id, canal: texto(sp.canal), busca: texto(sp.busca) };
  const [lista, contagem, semDono, hoje, equipe, modelo] = await Promise.all([
    listarProspeccao(banco, aba, f),
    contarProspeccao(banco, f),
    contarProspeccao(banco, { dono: "sem_dono", euId: eu.id }),
    mandadasHoje(banco, eu.id),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
    lerModeloMensagem(banco),
  ]);

  return (
    <>
      <Cabecalho
        titulo="Operação"
        descricao="Chame, marque e veja quem respondeu."
        acoes={
          <Link href={trazer ? "/operacao/prospeccao" : "/operacao/prospeccao?trazer=1"} className="botao botao-primario">
            {trazer ? <X aria-hidden className="size-4" /> : <Sparkles aria-hidden className="size-4" />} {trazer ? "Fechar" : "Trazer leads"}
          </Link>
        }
      />
      <AbasOperacao atual="/operacao/prospeccao" />
      {trazer && <TrazerLeads />}
      <FilaProspeccao
        inicio={{ aba, dono, canal: f.canal, busca: f.busca, ...lista }}
        contagem={contagem}
        semDono={semDono.chamar}
        hoje={hoje}
        equipe={equipe}
        euId={eu.id}
        marcar={acaoMarcarProspeccao}
        desfazer={acaoDesfazerProspeccao}
        distribuir={acaoDistribuir}
        puxar={acaoPuxar}
        escrever={acaoEscreverFollowup}
      />
      <details className="mt-6 rounded-2xl border-2 border-linha bg-superficie p-4">
        <summary className="cursor-pointer font-extrabold">
          <Sparkles aria-hidden className="mr-1 inline size-4" /> Modelo da mensagem da IA
        </summary>
        <p className="mt-2 text-sm text-tinta-suave">
          A IA segue este modelo, lê a ficha do lead, adapta ao ramo dele, põe o nome de quem está logado e acerta o bom dia, boa tarde ou boa noite.
        </p>
        <Formulario acao={acaoSalvarModeloMensagem} textoBotao="Salvar modelo" manterCampos className="mt-2 space-y-2">
          <textarea name="modelo" defaultValue={modelo} rows={4} maxLength={2000} placeholder={MODELO_PADRAO_MENSAGEM} aria-label="Modelo da mensagem" className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm" />
          <p className="text-xs text-tinta-suave">Deixe vazio e salve para voltar ao modelo padrão.</p>
        </Formulario>
      </details>
    </>
  );
}

/** Só lê todos os leads (para não repetir ninguém) quando esta parte está aberta. */
async function TrazerLeads() {
  const banco = await db();
  const [areas, contatos] = await Promise.all([
    listarOpcoes(banco, "area"),
    banco.select({ e: crmContatos.empresa, n: crmContatos.nicho, c: crmContatos.cidade, w: crmContatos.whatsapp, t: crmContatos.telefone }).from(crmContatos),
  ]);
  const unicos = (v: string[]) => [...new Set(v.filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return (
    <div className="mb-4">
      <Painel faixa="amarelo" titulo="Trazer leads com a IA" descricao="Escolha o nicho e a cidade, copie o pedido, cole na IA e cole a resposta aqui. O painel não deixa repetir lead.">
        <LeadsComIa
          nichos={unicos([...areas.map((a) => a.nome), ...contatos.map((c) => c.n?.trim() ?? "")])}
          cidades={unicos(contatos.map((c) => c.c?.trim() ?? ""))}
          jaTenho={contatos.map((l) => [l.e, l.n ?? "", l.c ?? "", (l.w || l.t || "").replace(/\D/g, "").slice(-9)] as [string, string, string, string])}
          salvar={acaoSalvarLeadsIa}
        />
      </Painel>
    </div>
  );
}
