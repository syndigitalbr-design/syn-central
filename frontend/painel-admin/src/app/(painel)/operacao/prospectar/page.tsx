import Link from "next/link";
import { Hand, Search, Sparkles } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { COR_SITUACAO, NOMES_CANAL_PROSPECCAO, NOMES_SITUACAO, type CanalProspeccao, type Situacao } from "@/lib/crm-funil-base";
import { funilDeProspeccao } from "@/lib/crm-funil";
import { linhaDoTempo, NOMES_RESULTADO } from "@/lib/crm-interacoes";
import { listarModelos, preencherModelo } from "@/lib/crm-cadencias";
import { lerModeloMensagem, MODELO_PADRAO_MENSAGEM } from "@/lib/crm-ia-followup";
import { foneBonito } from "@/lib/prospeccao-ia";
import { AbasOperacao } from "../abas";
import { acaoDistribuir, acaoEscreverFollowup, acaoResultadoRapido, acaoSalvarModeloMensagem } from "../acoes";
import { FichaDoLead, paraWhatsapp } from "../lead";
import { MesaDoLead } from "./mesa";
import { PassosProspeccao } from "../passos";

const texto = (v: unknown) => (typeof v === "string" ? v : "");
/** Quem ainda está "em prospecção" (o padrão da lista), na ordem de quem precisa de ação primeiro. */
const PARA_PROSPECTAR: Situacao[] = ["respondeu", "interessado", "nao_respondeu", "novo", "enviado"];
const LIMITE = 300;
const campo = "rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";
const dias = (d: Date, agora: Date) => {
  const n = Math.floor((agora.getTime() - d.getTime()) / 86_400_000);
  return n <= 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`;
};

/**
 * PROSPECTAR (07/12/2026; simplificada em 09/12/2026, "tem que ser super visual"). À esquerda, os MEUS
 * leads (os que puxei da Triagem); à direita, um lead por vez: 1. fale com ele, 2. como foi. Registrou,
 * vem o próximo. Tudo é o mesmo lead do Pipeline.
 */
export default async function Prospectar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const eu = await exigirAdmin();
  const sp = await searchParams;
  const todos = sp.de === "todos";
  const filtro = { busca: texto(sp.busca), situacao: texto(sp.situacao), responsavel: todos ? undefined : eu.id };
  const banco = await db();
  const agora = new Date();
  const [funil, modeloMensagem] = await Promise.all([funilDeProspeccao(banco, filtro, agora), lerModeloMensagem(banco)]);
  const lista = (filtro.situacao ? funil.lista : funil.lista.filter((l) => PARA_PROSPECTAR.includes(l.situacao))).slice(0, LIMITE);
  const leadId = texto(sp.lead);
  // sem lead escolhido, já abre o primeiro da fila (é só começar)
  const aberto = (leadId && funil.lista.find((l) => l.id === leadId)) || lista[0];
  const [linhas, modelos] = aberto ? await Promise.all([linhaDoTempo(banco, aberto.id), listarModelos(banco)]) : [[], []];

  const link = (troca: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ de: todos ? "todos" : "", busca: filtro.busca, situacao: filtro.situacao, lead: aberto?.id ?? "", ...troca }).filter(([, v]) => v));
    return `/operacao/prospectar${p.size ? `?${p}` : ""}`;
  };
  const i = aberto ? lista.findIndex((l) => l.id === aberto.id) : -1;
  const proximo = lista[i + 1] ?? (i === -1 ? lista[0] : undefined);
  const tel = aberto ? aberto.whatsapp || aberto.telefone : null;

  return (
    <>
      <Cabecalho
        titulo="Operação"
        descricao="Prospectar: um lead por vez. 1. fale com ele, 2. marque como foi. Depois vem o próximo."
        acoes={
          <Link href="/operacao/prospeccao/triagem" className="botao botao-primario">
            <Hand aria-hidden className="size-4" /> Puxar leads da Triagem
          </Link>
        }
      />
      <AbasOperacao atual="/operacao/prospeccao" />
      <PassosProspeccao atual="prospectar" />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        {/* a fila */}
        <section aria-label="Fila de leads" className="space-y-2">
          <div className="flex gap-1.5">
            {(
              [
                ["", "Meus leads"],
                ["todos", "Todos"],
              ] as const
            ).map(([k, nome]) => (
              <Link key={nome} href={`/operacao/prospectar${k ? "?de=todos" : ""}`} className={`flex-1 rounded-full border-2 px-3 py-1.5 text-center text-sm font-bold ${(k === "todos") === todos ? "border-contorno bg-acao text-acao-texto" : "border-linha"}`}>
                {nome}
              </Link>
            ))}
          </div>
          <form method="get" className="flex gap-1.5">
            {todos && <input type="hidden" name="de" value="todos" />}
            <label className="relative min-w-0 flex-1">
              <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
              <input name="busca" defaultValue={filtro.busca} placeholder="Buscar…" className={`${campo} w-full pl-9`} aria-label="Buscar" />
            </label>
            <select name="situacao" defaultValue={filtro.situacao} className={`${campo} max-w-32`} aria-label="Situação">
              <option value="">Na fila</option>
              {(["respondeu", "interessado", "nao_respondeu", "novo", "enviado", "reuniao", "sem_interesse"] as Situacao[]).map((s) => (
                <option key={s} value={s}>
                  {NOMES_SITUACAO[s]}
                </option>
              ))}
            </select>
            <button className="botao px-3">Ir</button>
          </form>
          <div className="rounded-2xl border-2 border-contorno bg-superficie lg:sticky lg:top-4 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto">
            <p className="sticky top-0 z-10 border-b-2 border-dashed border-linha bg-superficie px-3 py-2 text-sm font-bold">
              {lista.length} na fila{lista.length === LIMITE ? ` (os primeiros ${LIMITE})` : ""}
            </p>
            <ul className="divide-y divide-linha">
              {lista.map((l) => (
                <li key={l.id}>
                  <Link href={link({ lead: l.id })} scroll={false} aria-current={l.id === aberto?.id ? "true" : undefined} className={`flex items-center gap-2 px-3 py-2.5 hover:bg-superficie-2 ${l.id === aberto?.id ? "bg-acao/20" : ""}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{l.empresa}</span>
                      <span className="block truncate text-xs text-tinta-suave">{[l.nicho, l.cidade].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 text-[11px] font-bold ${COR_SITUACAO[l.situacao]}`}>{NOMES_SITUACAO[l.situacao]}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {lista.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-tinta-suave">
                {todos ? "Nenhum lead em prospecção." : "Você não tem leads na fila."}
                <br />
                <Link href="/operacao/prospeccao/triagem" className="font-bold underline">
                  Puxe leads da Triagem
                </Link>
              </p>
            )}
          </div>
        </section>

        {/* o lead da vez */}
        <section aria-label="Lead da vez" className="min-w-0">
          {aberto ? (
            <MesaDoLead
              key={aberto.id}
              lead={{
                id: aberto.id,
                empresa: aberto.empresa,
                linha: [aberto.responsavel, aberto.nicho, [aberto.cidade, aberto.bairro].filter(Boolean).join(" · "), tel ? foneBonito(tel.replace(/\D/g, "").replace(/^55(\d{10,11})$/, "$1")) : ""].filter(Boolean).join(" · "),
                porque: aberto.porque,
                whatsapp: tel ? paraWhatsapp(tel) : null,
                fone: tel ? paraWhatsapp(tel) : null,
                instagram: aberto.instagram,
                email: aberto.email,
                situacao: NOMES_SITUACAO[aberto.situacao],
                corSituacao: COR_SITUACAO[aberto.situacao],
                ultimo: aberto.ultimo
                  ? `${dias(aberto.ultimo.data, agora)} por ${NOMES_CANAL_PROSPECCAO[aberto.ultimo.tipo as CanalProspeccao] ?? aberto.ultimo.tipo}${aberto.ultimo.resultado ? ` (${NOMES_RESULTADO[aberto.ultimo.resultado]})` : ""}`
                  : null,
              }}
              proximo={proximo ? link({ lead: proximo.id }) : link({ lead: "" })}
              escrever={acaoEscreverFollowup}
              registrar={acaoResultadoRapido}
              devolver={acaoDistribuir}
            >
              <FichaDoLead lead={aberto} linhas={linhas} modelos={modelos.map((m) => ({ id: m.id, canal: m.canal, nome: m.nome, texto: preencherModelo(m.texto, aberto) }))} />
            </MesaDoLead>
          ) : (
            <div className="grid min-h-64 place-items-center rounded-2xl border-2 border-dashed border-linha p-8 text-center">
              <p>
                <Hand aria-hidden className="mx-auto mb-2 size-8" />
                <b className="font-titulo text-xl">Sua fila está vazia.</b>
                <br />
                <Link href="/operacao/prospeccao/triagem" className="botao botao-primario mt-4">
                  Puxar leads da Triagem
                </Link>
              </p>
            </div>
          )}
        </section>
      </div>

      {/* o modelo que a IA segue ao escrever a mensagem (07/12/2026) */}
      <details className="mt-6 rounded-2xl border-2 border-linha bg-superficie p-4">
        <summary className="cursor-pointer font-extrabold">
          <Sparkles aria-hidden className="mr-1 inline size-4" /> Modelo da mensagem da IA
        </summary>
        <p className="mt-2 text-sm text-tinta-suave">
          A IA escreve seguindo este modelo, lê a ficha do lead e adapta ao ramo dele (numa clínica de estética não fala de &quot;cortar&quot;), põe o nome de quem
          está logado e acerta a saudação pelo horário de Brasília: bom dia até 12h, boa tarde de 12h01 até 18h59, boa noite das 19h até meia-noite. Usa a chave de
          IA da SYN.
        </p>
        <Formulario acao={acaoSalvarModeloMensagem} textoBotao="Salvar modelo" manterCampos className="mt-2 space-y-2">
          <textarea name="modelo" defaultValue={modeloMensagem} rows={4} maxLength={2000} placeholder={MODELO_PADRAO_MENSAGEM} aria-label="Modelo da mensagem" className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm" />
          <p className="text-xs text-tinta-suave">Deixe vazio e salve para voltar ao modelo padrão.</p>
        </Formulario>
      </details>
    </>
  );
}
