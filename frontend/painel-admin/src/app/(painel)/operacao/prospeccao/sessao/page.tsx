import Link from "next/link";
import { ExternalLink, Phone } from "lucide-react";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { CANAIS_CRM } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_CANAL, NOMES_ETAPA } from "@/lib/crm";
import { listarModelos, preencherModelo } from "@/lib/crm-cadencias";
import { NOMES_RESULTADO, NOMES_TIPO, RESULTADOS_POR_CANAL } from "@/lib/crm-interacoes";
import { CANAIS_SESSAO, feitosHojeNaSessao, proximoDaSessao } from "@/lib/crm-mineracao";
import { AbasOperacao } from "../../abas";
import { acaoEscreverFollowup, acaoResultadoSessao } from "../../acoes";
import { FollowupIa } from "../../followup-ia";
import { paraWhatsapp } from "../../lead";
import { MensagemPronta } from "../../mensagens";
import { ResultadoSessao } from "./resultado";

const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const CANAIS: [string, string][] = CANAIS_SESSAO.map((c) => [c, NOMES_TIPO[c]]);
const RESULTADOS = Object.fromEntries(Object.entries(RESULTADOS_POR_CANAL).map(([c, rs]) => [c, rs.map((r) => [r, NOMES_RESULTADO[r]] as [string, string])]));

/**
 * Operação → Prospecção → Sessão de prospecção (etapa 8): um lead frio por vez. Contata, clica
 * no resultado, e o próximo aparece. Filtros no endereço (nicho, cidade, origem); "Pular" guarda
 * os pulados no endereço também.
 */
export default async function Sessao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await exigirAdmin();
  const sp = await searchParams;
  const filtro = { nicho: texto(sp.nicho), cidade: texto(sp.cidade), origem: texto(sp.origem) };
  const pular = texto(sp.pular).split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(-200);
  const banco = await db();
  const [{ lead, restantes }, feitos, modelos] = await Promise.all([proximoDaSessao(banco, filtro, pular), feitosHojeNaSessao(banco, admin.id), listarModelos(banco)]);
  const url = (extra: Record<string, string>) =>
    `/operacao/prospeccao/sessao?${new URLSearchParams(Object.entries({ ...filtro, ...(pular.length ? { pular: pular.join(",") } : {}), ...extra }).filter(([, v]) => v))}`;
  const campo = "rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";
  const tel = lead ? lead.whatsapp || lead.telefone : null;
  const insta = lead?.instagram?.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, "");
  const canalInicial = tel ? (lead?.whatsapp ? "whatsapp" : "ligacao") : insta ? "dm_instagram" : lead?.email ? "email" : "ligacao";
  const prontos = lead ? modelos.filter((m) => ["whatsapp", "dm_instagram", "ligacao", "email", "msg_linkedin"].includes(m.canal)) : [];

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Sessão de prospecção: um lead frio por vez. Faça o contato, clique no resultado e o próximo aparece." />
      <AbasOperacao atual="/operacao/prospeccao" />
      <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
        <Link href="/operacao/prospeccao" className="pilula text-sm">
          ← Prospecção
        </Link>
        <input name="nicho" defaultValue={filtro.nicho} placeholder="Nicho" aria-label="Nicho" className={campo} />
        <input name="cidade" defaultValue={filtro.cidade} placeholder="Cidade" aria-label="Cidade" className={campo} />
        <select name="origem" defaultValue={filtro.origem} aria-label="Origem" className={campo}>
          <option value="">Toda origem</option>
          {CANAIS_CRM.map((c) => (
            <option key={c} value={c}>
              {NOMES_CANAL[c]}
            </option>
          ))}
        </select>
        <button type="submit" className={`${campo} font-bold`}>
          Filtrar
        </button>
        <span className="ml-auto text-sm text-tinta-suave">
          <b className="text-tinta">{restantes}</b> {restantes === 1 ? "lead na fila" : "leads na fila"} · você fez <b className="text-tinta">{feitos}</b> {feitos === 1 ? "contato" : "contatos"} hoje
        </span>
      </form>

      {!lead ? (
        <Painel titulo="Fila vazia 🎉">
          <p className="text-sm">
            Nenhum lead frio {Object.values(filtro).some(Boolean) ? "com esses filtros " : ""}esperando contato hoje
            {pular.length ? ` (${pular.length} ${pular.length === 1 ? "pulado" : "pulados"})` : ""}.{" "}
            {pular.length > 0 && (
              <Link href={url({ pular: "" })} className="font-bold underline">
                Voltar aos pulados
              </Link>
            )}{" "}
            Cadastre mais em{" "}
            <Link href="/operacao/prospeccao" className="font-bold underline">
              Prospecção
            </Link>
            .
          </p>
        </Painel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
          <Painel faixa="amarelo" titulo={lead.empresa} descricao={[lead.responsavel, lead.nicho, lead.cidade].filter(Boolean).join(" · ") || undefined}>
            <p className="mb-3 flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full bg-acao/25 px-2 font-bold">{NOMES_ETAPA[lead.etapa]}</span>
              {lead.canalOrigem && <span className="rounded-full bg-superficie-2 px-2 font-bold">Origem: {NOMES_CANAL[lead.canalOrigem]}</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              {tel && (
                <>
                  <a href={`tel:${tel.replace(/[^\d+]/g, "")}`} className="botao botao-secundario px-3 py-1.5 text-sm">
                    <Phone aria-hidden className="size-4" /> {tel}
                  </a>
                  <a href={`https://wa.me/${paraWhatsapp(tel)}`} target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1.5 text-sm">
                    WhatsApp ↗
                  </a>
                </>
              )}
              {insta && (
                <a href={`https://instagram.com/${insta}`} target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1.5 text-sm">
                  Instagram ↗
                </a>
              )}
              {lead.site && (
                <a href={/^https?:\/\//.test(lead.site) ? lead.site : `https://${lead.site}`} target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1.5 text-sm">
                  Site ↗
                </a>
              )}
              {lead.email && (
                <a href={`mailto:${lead.email}`} className="botao botao-secundario px-3 py-1.5 text-sm">
                  E-mail
                </a>
              )}
              <Link href={`/operacao?lead=${lead.id}`} className="botao botao-secundario px-3 py-1.5 text-sm">
                <ExternalLink aria-hidden className="size-4" /> Ficha
              </Link>
            </div>
            {lead.observacoes && <p className="mt-3 rounded-lg bg-superficie-2 p-2 text-sm whitespace-pre-line">{lead.observacoes}</p>}
            <div className="mt-3">
              <FollowupIa key={lead.id} contatoId={lead.id} tel={tel} email={lead.email} escrever={acaoEscreverFollowup} canalInicial={tel ? "whatsapp" : insta ? "dm_instagram" : "email"} />
            </div>
            {prontos.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-bold">Mensagens prontas ({prontos.length})</summary>
                <ul className="mt-2 space-y-3">
                  {prontos.map((m) => {
                    const t = preencherModelo(m.texto, lead);
                    return (
                      <li key={m.id}>
                        <p className="text-xs font-bold">
                          {NOMES_TIPO[m.canal]} · {m.nome}
                        </p>
                        <p className="my-1 rounded-lg bg-superficie-2 p-2 text-sm whitespace-pre-line">{t}</p>
                        <MensagemPronta canal={m.canal} texto={t} tel={tel} email={lead.email} pequeno />
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </Painel>
          <Painel titulo="Como foi?" descricao="O resultado vai para a linha do tempo do lead e já marca o próximo passo: amanhã às 9h, o retorno ou a reunião no dia escolhido, ou Perdido se não tem interesse.">
            <ResultadoSessao key={lead.id} acao={acaoResultadoSessao.bind(null, lead.id)} canais={CANAIS} canalInicial={canalInicial} resultados={RESULTADOS} />
            <div className="mt-3 border-t-2 border-dashed border-linha pt-3">
              <Link href={url({ pular: [...pular, lead.id].join(",") })} className="text-sm font-bold underline">
                Pular este lead (fica para depois) →
              </Link>
            </div>
          </Painel>
        </div>
      )}
    </>
  );
}
