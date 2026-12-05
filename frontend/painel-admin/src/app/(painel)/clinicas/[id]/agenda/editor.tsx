"use client";

import { useState, type ReactNode } from "react";
import {
  CalendarOff,
  ClipboardList,
  Clock,
  Plus,
  Stethoscope,
  Trash2,
  UserRound,
  Handshake,
  BellRing,
  Users,
} from "lucide-react";
import Link from "next/link";
import { Formulario, type AcaoFormulario } from "@/components/formulario";
import type { ConfigAgenda } from "@/lib/agenda-config";
import { resumoQuandoMarca } from "@/lib/agenda-resumo";

type Combinado = { id: string; rotulo: string; ajuda: string };
type Pedir = { id: string; rotulo: string };

const campo =
  "w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-[15px] placeholder:text-tinta-suave/60";
const SUGESTOES_SERVICO = [
  "Avaliação",
  "Consulta",
  "Retorno",
  "Limpeza",
  "Clareamento",
  "Sessão",
];

/** Um bloco numerado da base da agenda, com ícone, título e uma frase do que é. */
function Bloco({
  etiqueta,
  id,
  Icone,
  titulo,
  ajuda,
  children,
}: {
  /** 03/12/2026: sem números; "essencial" (a IA precisa) ou "opcional" (deixa melhor). */
  etiqueta?: "essencial" | "opcional";
  id: string;
  Icone: typeof Clock;
  titulo: string;
  ajuda: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border-2 border-linha bg-superficie p-4 sm:p-5"
    >
      <header className="mb-3 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-superficie-2 text-tinta">
          <Icone aria-hidden className="size-5" />
        </span>
        <div>
          <h3 className="flex flex-wrap items-center gap-2 font-extrabold">
            {titulo}
            {etiqueta && (
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${etiqueta === "essencial" ? "bg-acao/15 text-tinta" : "bg-superficie-2 text-tinta-suave"}`}>
                {etiqueta === "essencial" ? "essencial" : "opcional"}
              </span>
            )}
          </h3>
          <p className="text-sm text-tinta-suave">{ajuda}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function BotaoAdicionar({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-contorno px-3 py-1.5 text-sm font-bold text-tinta-suave transition hover:border-tinta/40 hover:text-tinta"
    >
      <Plus aria-hidden className="size-4" /> {children}
    </button>
  );
}

function Apagar({ onClick, rotulo }: { onClick: () => void; rotulo: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={rotulo}
      title={rotulo}
      className="grid size-9 shrink-0 place-items-center rounded-xl text-tinta-suave transition hover:bg-falha/10 hover:text-falha"
    >
      <Trash2 aria-hidden className="size-4" />
    </button>
  );
}

/**
 * Base da agenda do cliente (03/12/2026): tudo num formulário só, em blocos numerados, com um botão
 * de salvar que fica sempre à vista. As listas (serviços, quem atende, dias fechados) ganham linhas
 * com "+ adicionar" e somem com a lixeira.
 */
export function EditorAgenda({
  inicial,
  salvar,
  pedirOpcoes,
  combinados,
  duracaoPadrao: duracaoInicial,
  fuso: fusoInicial,
  fusos,
  hoje,
  linkGrupos,
}: {
  inicial: ConfigAgenda;
  salvar: AcaoFormulario;
  pedirOpcoes: readonly Pedir[];
  combinados: Combinado[];
  duracaoPadrao: number;
  fuso: string;
  fusos: [string, string][];
  hoje: string;
  /** Onde ligar o aviso no grupo de WhatsApp quando a IA marca. */
  linkGrupos?: string;
}) {
  const [c, setC] = useState(inicial);
  const [convidadosTexto, setConvidadosTexto] = useState(inicial.convidados.join(", "));
  const [duracaoPadrao, setDuracao] = useState(duracaoInicial);
  const [fuso, setFuso] = useState(fusoInicial);
  const mudar = <K extends keyof ConfigAgenda>(k: K, v: ConfigAgenda[K]) =>
    setC((x) => ({ ...x, [k]: v }));
  const trocarItem = <K extends "servicos" | "profissionais" | "bloqueios">(
    k: K,
    i: number,
    campoNome: string,
    valor: string | number,
  ) =>
    setC((x) => ({
      ...x,
      [k]: (x[k] as Record<string, unknown>[]).map((item, j) =>
        j === i ? { ...item, [campoNome]: valor } : item,
      ),
    }));
  const tirar = (k: "servicos" | "profissionais" | "bloqueios", i: number) =>
    setC((x) => ({ ...x, [k]: (x[k] as unknown[]).filter((_, j) => j !== i) }));

  return (
    <Formulario
      acao={salvar}
      textoBotao="Salvar"
      className="space-y-4"
      manterCampos
    >
      <input type="hidden" name="dados" value={JSON.stringify({ ...c, convidados: convidadosTexto, duracaoPadrao, fuso })} />

      <Bloco
        etiqueta="essencial"
        id="servicos"
        Icone={Stethoscope}
        titulo="Serviços e quanto tempo cada um ocupa"
        ajuda={`O que a IA pode marcar e quanto tempo cada um ocupa na agenda. Serviço que não estiver aqui usa ${duracaoPadrao} min.`}
      >
        <div className="space-y-2">
          {c.servicos.length > 0 && (
            <div className="hidden grid-cols-[minmax(0,1.4fr)_110px_minmax(0,0.9fr)_minmax(0,1.6fr)_36px] gap-2 px-1 text-xs font-bold text-tinta-suave md:grid">
              <span>Serviço</span>
              <span>Duração (min)</span>
              <span>Preço</span>
              <span>Observação para a IA</span>
            </div>
          )}
          {c.servicos.map((s, i) => (
            <div
              key={i}
              className="grid grid-cols-2 gap-2 rounded-xl bg-superficie-2 p-2 md:grid-cols-[minmax(0,1.4fr)_110px_minmax(0,0.9fr)_minmax(0,1.6fr)_36px] md:bg-transparent md:p-0"
            >
              <input
                aria-label="Serviço"
                className={`${campo} col-span-2 md:col-span-1`}
                placeholder="Ex.: Limpeza"
                value={s.nome}
                onChange={(e) =>
                  trocarItem("servicos", i, "nome", e.target.value)
                }
              />
              <input
                aria-label="Duração em minutos"
                className={campo}
                type="number"
                min={5}
                max={600}
                step={5}
                value={s.duracaoMin}
                onChange={(e) =>
                  trocarItem(
                    "servicos",
                    i,
                    "duracaoMin",
                    Number(e.target.value),
                  )
                }
              />
              <input
                aria-label="Preço"
                className={campo}
                placeholder="R$ 150 ou sob avaliação"
                value={s.preco}
                onChange={(e) =>
                  trocarItem("servicos", i, "preco", e.target.value)
                }
              />
              <input
                aria-label="Observação"
                className={`${campo} col-span-2 md:col-span-1`}
                placeholder="Ex.: só para maiores de 12 anos"
                value={s.observacao}
                onChange={(e) =>
                  trocarItem("servicos", i, "observacao", e.target.value)
                }
              />
              <div className="col-span-2 flex justify-end md:col-span-1">
                <Apagar
                  onClick={() => tirar("servicos", i)}
                  rotulo={`Tirar ${s.nome || "este serviço"}`}
                />
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <BotaoAdicionar
              onClick={() =>
                mudar("servicos", [
                  ...c.servicos,
                  {
                    nome: "",
                    duracaoMin: duracaoPadrao,
                    preco: "",
                    observacao: "",
                  },
                ])
              }
            >
              Adicionar serviço
            </BotaoAdicionar>
            {SUGESTOES_SERVICO.filter(
              (n) =>
                !c.servicos.some(
                  (s) => s.nome.toLowerCase() === n.toLowerCase(),
                ),
            ).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() =>
                  mudar("servicos", [
                    ...c.servicos,
                    {
                      nome: n,
                      duracaoMin: duracaoPadrao,
                      preco: "",
                      observacao: "",
                    },
                  ])
                }
                className="rounded-full bg-superficie-2 px-2.5 py-1 text-xs font-bold text-tinta-suave transition hover:text-tinta"
              >
                + {n}
              </button>
            ))}
          </div>
        </div>
      </Bloco>

      <Bloco
        etiqueta="opcional"
        id="profissionais"
        Icone={UserRound}
        titulo="Quem atende"
        ajuda="Cada profissional, o que faz e quando atende. A IA usa para responder “com quem vou ser atendido?” e respeitar preferências."
      >
        <div className="space-y-2">
          {c.profissionais.map((p, i) => (
            <div
              key={i}
              className="grid grid-cols-2 gap-2 rounded-xl bg-superficie-2 p-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.4fr)_36px] md:bg-transparent md:p-0"
            >
              <input
                aria-label="Nome"
                className={`${campo} col-span-2 md:col-span-1`}
                placeholder="Ex.: Dra. Ana Souza"
                value={p.nome}
                onChange={(e) =>
                  trocarItem("profissionais", i, "nome", e.target.value)
                }
              />
              <input
                aria-label="O que faz"
                className={`${campo} col-span-2 md:col-span-1`}
                placeholder="Ex.: Ortodontista"
                value={p.funcao}
                onChange={(e) =>
                  trocarItem("profissionais", i, "funcao", e.target.value)
                }
              />
              <input
                aria-label="Quando atende"
                className={`${campo} col-span-2 md:col-span-1`}
                placeholder="Ex.: seg a qua, 8h às 14h"
                value={p.quando}
                onChange={(e) =>
                  trocarItem("profissionais", i, "quando", e.target.value)
                }
              />
              <input
                aria-label="Observação"
                className={`${campo} col-span-2 md:col-span-1`}
                placeholder="Ex.: só atende adultos"
                value={p.observacao}
                onChange={(e) =>
                  trocarItem("profissionais", i, "observacao", e.target.value)
                }
              />
              <div className="col-span-2 flex justify-end md:col-span-1">
                <Apagar
                  onClick={() => tirar("profissionais", i)}
                  rotulo={`Tirar ${p.nome || "esta pessoa"}`}
                />
              </div>
            </div>
          ))}
          <BotaoAdicionar
            onClick={() =>
              mudar("profissionais", [
                ...c.profissionais,
                { nome: "", funcao: "", quando: "", observacao: "" },
              ])
            }
          >
            Adicionar quem atende
          </BotaoAdicionar>
        </div>
      </Bloco>

      <Bloco
        id="regras-horario"
        Icone={Clock}
        titulo="Quando a IA pode marcar"
        ajuda="A cada mensagem, o painel lê a agenda do Google e entrega para a IA a lista de TODOS os horários livres que cabem nestas regras; ela só oferece e marca o que está na lista. O quadro abaixo mostra como fica na prática."
      >
        <p className="mb-3 rounded-xl bg-acao/10 px-3 py-2 text-sm font-bold">{resumoQuandoMarca(c, duracaoPadrao)}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Duração padrão</span>
            <select className={campo} value={duracaoPadrao} onChange={(e) => setDuracao(Number(e.target.value))}>
              {[...new Set([15, 20, 30, 40, 45, 50, 60, 90, 120, 180, duracaoPadrao])]
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {m} minutos
                  </option>
                ))}
            </select>
            <span className="mt-1 block text-xs text-tinta-suave">Para o que não estiver na lista de serviços.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">
              Antecedência mínima
            </span>
            <select
              className={campo}
              value={c.antecedenciaMin}
              onChange={(e) => mudar("antecedenciaMin", Number(e.target.value))}
            >
              {[0, 30, 60, 120, 180, 240, 720, 1440, 2880].map((m) => (
                <option key={m} value={m}>
                  {m === 0
                    ? "Pode marcar para já"
                    : m < 60
                      ? `${m} minutos antes`
                      : m < 1440
                        ? `${m / 60} ${m === 60 ? "hora" : "horas"} antes`
                        : `${m / 1440} ${m === 1440 ? "dia" : "dias"} antes`}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-tinta-suave">
              O horário mais cedo que a IA oferece, contando de agora.
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">
              Marca até quantos dias à frente
            </span>
            <select
              className={campo}
              value={c.diasAFrente}
              onChange={(e) => mudar("diasAFrente", Number(e.target.value))}
            >
              {[3, 5, 7, 14, 21, 30, 45, 60].map((d) => (
                <option key={d} value={d}>
                  {d} dias
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-tinta-suave">
              Depois disso, a IA diz que a agenda ainda não abriu.
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">
              Intervalo depois de cada atendimento
            </span>
            <select
              className={campo}
              value={c.intervaloMin}
              onChange={(e) => mudar("intervaloMin", Number(e.target.value))}
            >
              {[...new Set([0, 5, 10, 15, 20, 30, 40, 45, 60, 90, 120, c.intervaloMin])].sort((a, b) => a - b).map((m) => (
                <option key={m} value={m}>
                  {m === 0 ? "Sem intervalo" : `${m} minutos`}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-tinta-suave">
              Tempo livre entre um atendimento e o próximo. Ex.: dura 20 min + 40 de intervalo = um horário por hora.
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Fuso horário</span>
            <select className={campo} value={fuso} onChange={(e) => setFuso(e.target.value)}>
              {fusos.map(([k, nome]) => (
                <option key={k} value={k}>
                  {nome}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-tinta-suave">Onde o cliente fica. Quase sempre Brasília.</span>
          </label>
        </div>
      </Bloco>

      <Bloco
        etiqueta="opcional"
        id="fechados"
        Icone={CalendarOff}
        titulo="Dias fechados"
        ajuda="Feriados, férias, reformas: a IA não oferece nem aceita horário nesses dias."
      >
        <div className="space-y-2">
          {c.bloqueios.map((b, i) => (
            <div
              key={i}
              className={`grid grid-cols-2 gap-2 rounded-xl bg-superficie-2 p-2 md:grid-cols-[170px_170px_minmax(0,1fr)_36px] md:bg-transparent md:p-0 ${b.ate && b.ate < hoje ? "opacity-50" : ""}`}
            >
              <label className="block">
                <span className="mb-0.5 block text-xs font-bold text-tinta-suave">
                  De
                </span>
                <input
                  className={campo}
                  type="date"
                  value={b.de}
                  onChange={(e) =>
                    trocarItem("bloqueios", i, "de", e.target.value)
                  }
                />
              </label>
              <label className="block">
                <span className="mb-0.5 block text-xs font-bold text-tinta-suave">
                  Até
                </span>
                <input
                  className={campo}
                  type="date"
                  value={b.ate}
                  min={b.de}
                  onChange={(e) =>
                    trocarItem("bloqueios", i, "ate", e.target.value)
                  }
                />
              </label>
              <label className="col-span-2 block md:col-span-1">
                <span className="mb-0.5 block text-xs font-bold text-tinta-suave">
                  Motivo (a IA pode contar)
                </span>
                <input
                  className={campo}
                  placeholder="Ex.: Natal, férias coletivas"
                  value={b.motivo}
                  onChange={(e) =>
                    trocarItem("bloqueios", i, "motivo", e.target.value)
                  }
                />
              </label>
              <div className="col-span-2 flex items-end justify-end md:col-span-1">
                <Apagar
                  onClick={() => tirar("bloqueios", i)}
                  rotulo="Tirar este dia"
                />
              </div>
            </div>
          ))}
          <BotaoAdicionar
            onClick={() =>
              mudar("bloqueios", [
                ...c.bloqueios,
                { de: hoje, ate: hoje, motivo: "" },
              ])
            }
          >
            Adicionar dia fechado
          </BotaoAdicionar>
        </div>
      </Bloco>

      <Bloco
        etiqueta="opcional"
        id="pedir"
        Icone={ClipboardList}
        titulo="O que a IA pede antes de confirmar"
        ajuda="Marque o que a clínica precisa saber. A IA pergunta de forma natural, sem parecer formulário."
      >
        <div className="flex flex-wrap gap-2">
          {pedirOpcoes.map((p) => {
            const marcado = c.pedir.includes(p.id);
            return (
              <label
                key={p.id}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-3 py-1.5 text-sm font-bold transition ${marcado ? "border-tinta/50 bg-tinta text-superficie" : "border-contorno text-tinta-suave hover:text-tinta"}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={marcado}
                  onChange={() =>
                    mudar(
                      "pedir",
                      marcado
                        ? c.pedir.filter((x) => x !== p.id)
                        : [...c.pedir, p.id],
                    )
                  }
                />
                {marcado ? "✓" : "+"} {p.rotulo}
              </label>
            );
          })}
        </div>
      </Bloco>

      <Bloco
        etiqueta="opcional"
        id="combinados"
        Icone={Handshake}
        titulo="Combinados"
        ajuda="O que a IA explica quando a pessoa perguntar. Deixe em branco o que não se aplica: a IA não inventa."
      >
        <div className="grid gap-3 md:grid-cols-2">
          {combinados.map((k) => (
            <label key={k.id} className="block">
              <span className="mb-1 block text-sm font-bold">{k.rotulo}</span>
              <textarea
                className={`${campo} min-h-[76px] leading-relaxed`}
                placeholder={k.ajuda}
                value={
                  c.combinados[k.id as keyof ConfigAgenda["combinados"]] ?? ""
                }
                onChange={(e) =>
                  mudar("combinados", {
                    ...c.combinados,
                    [k.id]: e.target.value,
                  })
                }
              />
            </label>
          ))}
        </div>
      </Bloco>

      {/* ao marcar (04/12/2026, pedido do Matheus): quem mais recebe o convite, local/link e aviso no grupo */}
      <Bloco
        id="ao-marcar"
        Icone={Users}
        titulo="Quando a IA marcar"
        ajuda="O evento entra no Google Agenda com o tamanho real do serviço (ex.: 3 h ocupa 3 h), a duração e as respostas da pessoa na descrição. Aqui você escolhe o que mais vai junto."
      >
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">E-mails da equipe que recebem o convite</span>
            <input
              className={campo}
              value={convidadosTexto}
              onChange={(e) => setConvidadosTexto(e.target.value)}
              placeholder="recepcao@clinica.com.br, dra.ana@clinica.com.br"
            />
            <span className="mt-1 block text-xs text-tinta-suave">Separados por vírgula (até 10). O Google manda o convite e o lembrete por e-mail para eles.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Local ou link do atendimento</span>
            <input className={campo} value={c.local} onChange={(e) => mudar("local", e.target.value)} placeholder="Rua das Flores, 123 · ou o link do Google Meet" maxLength={300} />
            <span className="mt-1 block text-xs text-tinta-suave">Vai no evento e a IA fala na confirmação.</span>
          </label>
        </div>
        {linkGrupos && (
          <p className="mt-3 text-sm">
            <b>Aviso no grupo do WhatsApp:</b> o grupo de avisos deste cliente recebe &quot;Horário combinado pela IA&quot; a cada marcação.{" "}
            <Link href={linkGrupos} className="font-bold text-azul underline-offset-2 hover:underline">
              Ligar ou escolher o grupo →
            </Link>
          </p>
        )}
      </Bloco>

      {/* lembrete (03/12/2026): mensagem automática no WhatsApp antes do horário marcado pela IA */}
      <Bloco
        id="lembrete"
        Icone={BellRing}
        titulo="Lembrete antes do horário"
        ajuda="Quando a IA marca um horário, ela manda um lembrete no WhatsApp da pessoa antes. Se o horário for remarcado, o lembrete muda junto; se for cancelado, não sai."
      >
        <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">
              Mandar quanto tempo antes
            </span>
            <select
              className={campo}
              value={c.lembreteHoras}
              onChange={(e) => mudar("lembreteHoras", Number(e.target.value))}
            >
              {[0, 2, 3, 6, 12, 24, 48].map((h) => (
                <option key={h} value={h}>
                  {h === 0
                    ? "Não mandar lembrete"
                    : h === 24
                      ? "1 dia antes"
                      : h === 48
                        ? "2 dias antes"
                        : `${h} horas antes`}
                </option>
              ))}
            </select>
          </label>
          <label className={`block ${c.lembreteHoras ? "" : "opacity-50"}`}>
            <span className="mb-1 block text-sm font-bold">
              Texto do lembrete (deixe vazio para usar o padrão)
            </span>
            <textarea
              className={`${campo} min-h-[76px] leading-relaxed`}
              disabled={!c.lembreteHoras}
              placeholder="Oi, {nome}! Passando para lembrar do seu horário de {servico} {quando} na {empresa}. Se precisar remarcar, é só responder aqui. 😊"
              value={c.lembreteTexto}
              onChange={(e) => mudar("lembreteTexto", e.target.value)}
            />
            <span className="mt-1 block text-xs text-tinta-suave">
              Use {"{nome}"}, {"{servico}"}, {"{quando}"} e {"{empresa}"}: o
              painel troca pelos dados de cada pessoa.
            </span>
          </label>
        </div>
      </Bloco>
    </Formulario>
  );
}

/** Copia a ficha de perguntas para mandar ao cliente pelo WhatsApp. */
export function CopiarFicha({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
      }}
      className="inline-flex items-center gap-2 rounded-full border-2 border-contorno bg-superficie px-4 py-2 text-sm font-bold transition hover:border-tinta/40"
    >
      <ClipboardList aria-hidden className="size-4" />
      {copiado
        ? "Copiado! Cole no WhatsApp do cliente"
        : "Copiar ficha para o cliente preencher"}
    </button>
  );
}
