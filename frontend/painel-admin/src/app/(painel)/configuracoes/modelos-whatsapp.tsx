import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import {
  AUTOMACOES,
  listarModelos,
  MODELOS_PRONTOS,
  type ModeloMeta,
} from "@/lib/whatsapp/meta-modelos";
import {
  acaoApagarModeloMeta,
  acaoCriarModeloMeta,
  acaoCriarModelosProntos,
} from "./acoes";

const SITUACAO: Record<
  string,
  { nome: string; cor: string; Icone: typeof Clock }
> = {
  APPROVED: { nome: "Aprovado", cor: "bg-ok/15 text-ok", Icone: CheckCircle2 },
  PENDING: {
    nome: "Em análise na Meta",
    cor: "bg-[#f59e0b]/15 text-[#c27803]",
    Icone: Clock,
  },
  REJECTED: { nome: "Recusado", cor: "bg-falha/15 text-falha", Icone: XCircle },
  PAUSED: { nome: "Pausado", cor: "bg-falha/15 text-falha", Icone: XCircle },
  DISABLED: {
    nome: "Desligado",
    cor: "bg-falha/15 text-falha",
    Icone: XCircle,
  },
};

/**
 * Configurações → Modelos do WhatsApp (03/12/2026, etapa 5 da API oficial). Os modelos são as únicas
 * mensagens que a Meta deixa mandar depois de 24 h sem o contato escrever (lembrete, follow-up). Tudo
 * pelo painel: criar, ver a aprovação, apagar.
 */
export async function AbaModelosWhatsapp() {
  let modelos: ModeloMeta[] = [];
  let erro: string | null = null;
  try {
    modelos = await listarModelos(await db(), true);
  } catch (e) {
    erro =
      e instanceof Error ? e.message : "Não deu para ler os modelos na Meta.";
  }
  const faltam = MODELOS_PRONTOS.filter(
    (m) => !modelos.some((x) => x.nome === m.nome),
  );
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-tinta-suave">
        Na API oficial, depois de <b>24 horas</b> sem o contato escrever, a Meta
        só deixa mandar <b>modelos aprovados</b>. O painel usa os modelos
        sozinho no lembrete da agenda e no follow-up; se não houver um aprovado,
        a mensagem não sai e aparece um aviso no Início. Cada cliente escolhe os
        dele na aba WhatsApp.
      </p>
      {erro && (
        <p className="rounded-xl border-2 border-falha bg-falha/10 p-3 text-sm font-bold">
          {erro}
        </p>
      )}

      <Painel
        titulo="Modelos prontos da SYN"
        faixa="verde"
        descricao="Os modelos que as automações usam por padrão. Um clique cria os que faltam e manda para a aprovação da Meta."
      >
        <ul className="mb-3 space-y-2 text-sm">
          {MODELOS_PRONTOS.map((m) => {
            const existe = modelos.find((x) => x.nome === m.nome);
            const s = existe ? SITUACAO[existe.status] : null;
            return (
              <li key={m.nome} className="rounded-xl bg-superficie-2 p-3">
                <p className="flex flex-wrap items-center gap-2 font-bold">
                  {AUTOMACOES.find((a) => a.id === m.tipo)?.nome}
                  <code className="text-xs font-normal text-tinta-suave">
                    {m.nome}
                  </code>
                  {s ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] ${s.cor}`}
                    >
                      {s.nome}
                    </span>
                  ) : (
                    <span className="rounded-full bg-superficie px-2 py-0.5 text-[11px] text-tinta-suave">
                      Ainda não criado
                    </span>
                  )}
                </p>
                <p className="mt-1 text-tinta-suave">{m.texto}</p>
              </li>
            );
          })}
        </ul>
        {!erro && faltam.length > 0 && (
          <Formulario
            acao={acaoCriarModelosProntos}
            textoBotao={`Criar ${faltam.length === 1 ? "o modelo que falta" : `os ${faltam.length} modelos que faltam`}`}
            textoEnviando="Criando…"
          />
        )}
      </Painel>

      <Painel
        titulo="Todos os modelos da conta"
        descricao="A situação vem direto da Meta (atualiza ao abrir esta tela)."
      >
        {modelos.length === 0 ? (
          <p className="text-sm text-tinta-suave">
            {erro ? "—" : "Nenhum modelo ainda."}
          </p>
        ) : (
          <ul className="divide-y divide-linha text-sm">
            {modelos.map((m) => {
              const s = SITUACAO[m.status] ?? {
                nome: m.status,
                cor: "bg-superficie-2",
                Icone: Clock,
              };
              return (
                <li
                  key={m.id}
                  className="flex flex-wrap items-start gap-3 py-2.5"
                >
                  <s.Icone aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      {m.nome}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] ${s.cor}`}
                      >
                        {s.nome}
                      </span>
                      <span className="text-xs font-normal text-tinta-suave">
                        {m.categoria === "UTILITY"
                          ? "Utilidade"
                          : m.categoria === "MARKETING"
                            ? "Marketing"
                            : m.categoria}{" "}
                        · {m.idioma}
                      </span>
                    </p>
                    <p className="mt-0.5 text-tinta-suave">{m.texto}</p>
                    {m.motivo && (
                      <p className="mt-0.5 text-xs font-bold text-falha">
                        Motivo da recusa: {m.motivo}
                      </p>
                    )}
                  </div>
                  <Formulario
                    acao={acaoApagarModeloMeta.bind(null, m.nome)}
                    textoBotao="Apagar"
                    variante="discreto"
                    confirmar={`Apagar o modelo ${m.nome} na Meta? Automações que usam ele param de mandar fora das 24 h.`}
                    className="[&_button]:px-2 [&_button]:py-0.5 [&_button]:text-xs"
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Painel>

      <Painel
        titulo="Criar um modelo"
        descricao="Use {{1}}, {{2}}… onde entram os dados de cada pessoa e escreva um exemplo para cada um (a Meta pede). A aprovação costuma levar de minutos a 1 dia."
      >
        <Formulario
          acao={acaoCriarModeloMeta}
          textoBotao="Mandar para aprovação"
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
            <Campo
              rotulo="Nome (minúsculas e _)"
              name="nome"
              placeholder="ex.: confirmacao_horario"
              required
            />
            <label className="block text-sm">
              <span className="mb-1.5 block font-bold">Tipo</span>
              <select
                name="categoria"
                className="w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2.5"
              >
                <option value="UTILITY">
                  Utilidade (lembrete, confirmação)
                </option>
                <option value="MARKETING">Marketing (retomar, oferta)</option>
              </select>
            </label>
          </div>
          <AreaTexto
            rotulo="Texto"
            name="texto"
            rows={3}
            required
            placeholder="Olá, {{1}}! Seu horário de {{2}} está confirmado para {{3}}."
          />
          <Campo
            rotulo="Exemplos, separados por vírgula (um para cada {{n}})"
            name="exemplo"
            placeholder="Maria, Limpeza, sáb 05/12 às 09:00"
          />
        </Formulario>
      </Painel>
    </div>
  );
}
