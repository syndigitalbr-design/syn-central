import {
  CheckCircle2,
  CircleAlert,
  Hash,
  Phone,
  Send,
  Store,
  UserRoundCheck,
} from "lucide-react";
import { Formulario } from "@/components/formulario";
import { AUTOMACOES, type TipoAutomacao } from "@/lib/whatsapp/meta-modelos";
import { Campo, Painel } from "@/components/ui";
import type { clinicaWhatsapp } from "@/db/schema";
import {
  CATEGORIAS_META,
  type PerfilEmpresa,
} from "@/lib/whatsapp/meta-cliente";
import {
  acaoAtivarNumeroMeta,
  acaoCadastrarNumeroMeta,
  acaoConferirNumeroMeta,
  acaoEscolherConexao,
  acaoPedirCodigoMeta,
  acaoSalvarPerfilMeta,
  acaoTestarEnvioMeta,
  acaoEscolherModeloMeta,
} from "./acoes";

type W = typeof clinicaWhatsapp.$inferSelect;

const QUALIDADE: Record<string, { nome: string; cor: string }> = {
  GREEN: { nome: "Alta", cor: "text-ok" },
  YELLOW: { nome: "Média (cuidado)", cor: "text-[#c27803]" },
  RED: { nome: "Baixa (risco de limitar)", cor: "text-falha" },
};
const LIMITE: Record<string, string> = {
  TIER_50: "50 conversas novas por dia",
  TIER_250: "250 conversas novas por dia",
  TIER_1K: "1.000 conversas novas por dia",
  TIER_10K: "10.000 conversas novas por dia",
  TIER_100K: "100.000 conversas novas por dia",
  TIER_UNLIMITED: "Sem limite",
};

/** Por onde o cliente fala: Evolution (QR Code) ou API oficial da Meta. */
export function EscolhaConexao({
  id,
  atual,
}: {
  id: string;
  atual: "evolution" | "meta";
}) {
  const opcoes = [
    {
      v: "evolution",
      nome: "Evolution (QR Code)",
      texto: "O jeito de sempre: escaneia o QR Code no celular da empresa.",
    },
    {
      v: "meta",
      nome: "API oficial (Meta)",
      texto:
        "O WhatsApp oficial da Meta: sem risco de bloqueio, com modelos aprovados e números de entrega.",
    },
  ] as const;
  return (
    <Painel
      titulo="Por onde este cliente fala"
      descricao="Dá para trocar quando quiser: nada do outro lado é apagado."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {opcoes.map((o) => (
          <div
            key={o.v}
            className={`rounded-xl border-2 p-3 ${atual === o.v ? "border-ok bg-ok/5" : "border-linha"}`}
          >
            <p className="flex items-center gap-2 font-bold">
              {atual === o.v && (
                <CheckCircle2 aria-hidden className="size-4 text-ok" />
              )}{" "}
              {o.nome}
            </p>
            <p className="mt-1 text-sm text-tinta-suave">{o.texto}</p>
            {atual !== o.v && (
              <Formulario
                acao={acaoEscolherConexao.bind(null, id, o.v)}
                textoBotao={`Usar ${o.v === "meta" ? "a API oficial" : "a Evolution"}`}
                variante="secundario"
                confirmar={`Trocar este cliente para ${o.nome}? As próximas mensagens passam a sair por ${o.v === "meta" ? "a Meta" : "a Evolution"}.`}
                className="mt-2 [&_button]:px-3 [&_button]:py-1 [&_button]:text-xs"
              />
            )}
          </div>
        ))}
      </div>
    </Painel>
  );
}

/** O menu de configurações da API oficial do cliente (tudo pelo painel, sem abrir a Meta). */
export function PainelMeta({
  id,
  w,
  perfil,
  nomeCliente,
  modelos,
}: {
  id: string;
  w: W;
  perfil: PerfilEmpresa | null;
  nomeCliente: string;
  modelos: {
    escolhidos: Record<TipoAutomacao, string>;
    aprovados: string[];
    lidos: boolean;
  };
}) {
  const q = w.metaQualidade ? QUALIDADE[w.metaQualidade] : null;
  const ativo = w.metaStatus === "CONNECTED";
  const esperandoCodigo = w.metaStatus === "PENDENTE_CODIGO";
  return (
    <div className="space-y-6">
      <Painel
        titulo="Número na Meta"
        faixa={ativo ? "verde" : "amarelo"}
        descricao="O número de WhatsApp oficial deste cliente. A situação é conferida direto na Meta."
      >
        {w.metaPhoneNumberId ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Número", w.metaNumero ?? "—", Phone],
              ["Nome que aparece", w.metaNome ?? "—", UserRoundCheck],
              [
                "Situação",
                ativo
                  ? "Ativo"
                  : esperandoCodigo
                    ? "Esperando o código"
                    : (w.metaStatus ?? "—"),
                CheckCircle2,
              ],
              ["Qualidade", q?.nome ?? "—", CircleAlert],
              [
                "Limite",
                w.metaLimite ? (LIMITE[w.metaLimite] ?? w.metaLimite) : "—",
                Send,
              ],
              ["Phone Number ID", w.metaPhoneNumberId, Hash],
            ].map(([rotulo, valor, Icone]) => {
              const I = Icone as typeof Phone;
              return (
                <div
                  key={rotulo as string}
                  className="rounded-xl bg-superficie-2 px-3 py-2"
                >
                  <dt className="flex items-center gap-1.5 text-xs font-bold text-tinta-suave">
                    <I aria-hidden className="size-3.5" /> {rotulo as string}
                  </dt>
                  <dd
                    className={`font-bold break-all ${rotulo === "Qualidade" && q ? q.cor : ""}`}
                  >
                    {valor as string}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="text-sm text-tinta-suave">
            Nenhum número ainda. Cadastre um número novo (abaixo) ou informe um
            que já existe na Meta.
          </p>
        )}
        {w.metaErro && (
          <p className="mt-3 rounded-xl border-2 border-falha bg-falha/10 p-2.5 text-sm font-bold">
            {w.metaErro}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-end gap-3">
          {w.metaPhoneNumberId && (
            <Formulario
              acao={acaoConferirNumeroMeta.bind(null, id)}
              textoBotao="Conferir de novo na Meta"
              variante="secundario"
              className="[&_button]:px-3 [&_button]:py-1.5 [&_button]:text-sm"
            />
          )}
        </div>
        <details className="mt-4 rounded-xl border-2 border-linha p-3">
          <summary className="cursor-pointer text-sm font-bold">
            Já tenho o número na Meta (informar o Phone Number ID)
          </summary>
          <Formulario
            acao={acaoConferirNumeroMeta.bind(null, id)}
            textoBotao="Salvar e conferir"
            className="mt-3 space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo
                rotulo="Phone Number ID"
                name="phoneNumberId"
                defaultValue={w.metaPhoneNumberId ?? ""}
                placeholder="ex.: 1479077198622938"
                required
              />
              <Campo
                rotulo="Conta (WABA) — opcional"
                name="wabaId"
                defaultValue={w.metaWabaId ?? ""}
                placeholder="vazio = a conta da SYN"
              />
              <Campo
                rotulo="Token próprio — opcional"
                name="token"
                type="password"
                autoComplete="off"
                placeholder={
                  w.metaTokenCifrado
                    ? "•••• guardado"
                    : "vazio = o token da SYN"
                }
              />
            </div>
          </Formulario>
        </details>
      </Painel>

      <Painel
        titulo="Cadastrar um número novo"
        descricao="O painel cadastra o número na conta da SYN, a Meta manda um código por SMS (ou ligação) para o celular desse número, e você digita o código aqui. Pronto: ninguém abre a Meta. O número não pode estar em uso no aplicativo do WhatsApp."
      >
        <ol className="space-y-4">
          <li>
            <p className="mb-2 text-sm font-bold">
              1. O número e o nome que vai aparecer
            </p>
            <Formulario
              acao={acaoCadastrarNumeroMeta.bind(null, id)}
              textoBotao="Cadastrar e mandar o código"
              className="space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-[90px_minmax(0,1fr)_minmax(0,1fr)_150px] sm:items-end">
                <Campo
                  rotulo="DDI"
                  name="pais"
                  defaultValue="55"
                  inputMode="numeric"
                />
                <Campo
                  rotulo="Número com DDD"
                  name="numero"
                  placeholder="ex.: 11 99999-0000"
                  required
                  inputMode="tel"
                />
                <Campo
                  rotulo="Nome no WhatsApp"
                  name="nome"
                  defaultValue={nomeCliente}
                  required
                />
                <label className="block text-sm">
                  <span className="mb-1.5 block font-bold">Código por</span>
                  <select
                    name="metodo"
                    className="w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2.5"
                  >
                    <option value="SMS">SMS</option>
                    <option value="VOICE">Ligação</option>
                  </select>
                </label>
              </div>
            </Formulario>
          </li>
          <li>
            <p className="mb-2 text-sm font-bold">
              2. O código que chegou no celular
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <Formulario
                acao={acaoAtivarNumeroMeta.bind(null, id)}
                textoBotao="Ativar o número"
                className="flex flex-wrap items-end gap-3"
              >
                <Campo
                  rotulo="Código"
                  name="codigo"
                  placeholder="ex.: 123456"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="w-40"
                />
              </Formulario>
              <Formulario
                acao={acaoPedirCodigoMeta.bind(null, id, "SMS")}
                textoBotao="Mandar o SMS de novo"
                variante="discreto"
                className="[&_button]:px-2 [&_button]:py-1 [&_button]:text-xs"
              />
              <Formulario
                acao={acaoPedirCodigoMeta.bind(null, id, "VOICE")}
                textoBotao="Receber por ligação"
                variante="discreto"
                className="[&_button]:px-2 [&_button]:py-1 [&_button]:text-xs"
              />
            </div>
          </li>
        </ol>
      </Painel>

      <Painel
        titulo="Perfil da empresa no WhatsApp"
        descricao="O que aparece quando alguém abre o contato da empresa. Salvo direto na Meta."
      >
        {!w.metaPhoneNumberId ? (
          <p className="text-sm text-tinta-suave">
            Cadastre ou informe o número primeiro.
          </p>
        ) : (
          <Formulario
            acao={acaoSalvarPerfilMeta.bind(null, id)}
            textoBotao="Salvar o perfil"
            className="space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo
                rotulo="Recado (até 139 letras)"
                name="about"
                defaultValue={perfil?.about ?? ""}
                maxLength={139}
                placeholder="ex.: Atendimento 24 h pela nossa IA 😊"
              />
              <label className="block text-sm">
                <span className="mb-1.5 flex items-center gap-1.5 font-bold">
                  <Store aria-hidden className="size-4" /> Categoria
                </span>
                <select
                  name="vertical"
                  defaultValue={perfil?.vertical ?? ""}
                  className="w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2.5"
                >
                  <option value="">—</option>
                  {CATEGORIAS_META.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <Campo
                rotulo="Descrição"
                name="description"
                defaultValue={perfil?.description ?? ""}
                maxLength={512}
                className="sm:col-span-2"
              />
              <Campo
                rotulo="Endereço"
                name="address"
                defaultValue={perfil?.address ?? ""}
                maxLength={256}
              />
              <Campo
                rotulo="E-mail"
                name="email"
                type="email"
                defaultValue={perfil?.email ?? ""}
              />
              <Campo
                rotulo="Site"
                name="site1"
                defaultValue={perfil?.websites?.[0] ?? ""}
                placeholder="https://"
              />
              <Campo
                rotulo="Outro site / Instagram"
                name="site2"
                defaultValue={perfil?.websites?.[1] ?? ""}
                placeholder="https://"
              />
            </div>
          </Formulario>
        )}
      </Painel>

      <Painel
        titulo="Mensagens depois de 24 horas"
        descricao="Quando o contato não escreve há mais de 24 h, a Meta só deixa mandar um modelo aprovado. Escolha qual modelo cada automação usa. Sem modelo aprovado, a mensagem não sai e aparece um aviso no Início. Os modelos são criados em Configurações → Modelos do WhatsApp."
      >
        {!modelos.lidos && (
          <p className="mb-3 text-sm font-bold text-falha">
            Não deu para ler os modelos na Meta agora.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {AUTOMACOES.map((a) => {
            const atual = modelos.escolhidos[a.id];
            const aprovado = modelos.aprovados.includes(atual);
            const opcoes = Array.from(new Set([atual, ...modelos.aprovados]));
            return (
              <Formulario
                key={a.id}
                acao={acaoEscolherModeloMeta.bind(null, id, a.id)}
                textoBotao="Salvar"
                variante="secundario"
                className="space-y-2 rounded-xl bg-superficie-2 p-3"
              >
                <p className="text-sm font-bold">{a.nome}</p>
                <select
                  name="modelo"
                  defaultValue={atual}
                  className="w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-sm"
                >
                  {opcoes.map((n) => (
                    <option key={n} value={n}>
                      {n}
                      {modelos.aprovados.includes(n) ? "" : " (não aprovado)"}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-tinta-suave">
                  {aprovado
                    ? "✓ Aprovado: sai sozinho depois de 24 h."
                    : "⚠ Ainda não aprovado: depois de 24 h esta mensagem não sai."}{" "}
                  Campos: {a.variaveis}
                </p>
              </Formulario>
            );
          })}
        </div>
      </Painel>

      <Painel
        titulo="Testar o envio"
        descricao="Manda a mensagem de teste aprovada da Meta (hello_world) para um celular. No número de teste da Meta, só vai para os celulares cadastrados como destinatários de teste."
      >
        <Formulario
          acao={acaoTestarEnvioMeta.bind(null, id)}
          textoBotao="Mandar teste"
          className="flex flex-wrap items-end gap-3"
        >
          <Campo
            rotulo="Para (com DDI e DDD)"
            name="para"
            placeholder="5511999990000"
            required
            inputMode="tel"
            className="w-56"
          />
        </Formulario>
      </Painel>

      <p className="text-xs text-tinta-suave">
        Os grupos de avisos continuam saindo pelo número da SYN (Evolution): a
        API oficial não cria grupos.
      </p>
    </div>
  );
}
