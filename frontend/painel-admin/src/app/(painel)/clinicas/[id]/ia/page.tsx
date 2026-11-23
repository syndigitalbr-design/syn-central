import { abertoAgora } from "@/lib/edicao";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { telefone } from "@/lib/formato";
import { chaveDoModelo, MODOS, type ModoResposta } from "@/lib/ia";
import { custoUsd, dolares, dolaresParaCampo, modeloDaTabela, MODELOS_IA } from "@/lib/ia-modelos";
import { lerChave } from "@/lib/integracoes/chaves";
import { listarVersoes } from "@/lib/prompt-versoes";
import {
  acaoDefinirModo,
  acaoDescartarRascunho,
  acaoPublicarPrompt,
  acaoSalvarIa,
  acaoSalvarRascunho,
  acaoSalvarTeste,
  acaoSimular,
} from "./acoes";
import { Simulador } from "./simulador";

/** Estimativa de 1 resposta típica de WhatsApp: ~2.000 tokens lidos (prompt + conversa) e ~200 escritos. */
const porMilRespostas = (id: string) => {
  const c = custoUsd(id, 2_000, 200);
  return c === null ? "" : `≈ US$ ${(c * 1000).toFixed(2).replace(".", ",")} a cada 1.000 respostas`;
};

const MODO: Record<ModoResposta, { nome: string; explica: string; cor: string }> = {
  desligado: {
    nome: "Desligado",
    explica: "Ninguém responde. As mensagens são gravadas e aparecem em Conversas e no Telegram.",
    cor: "bg-apagado",
  },
  teste: {
    nome: "Teste",
    explica: "Responde SÓ a mensagem fixa do bloco “Modo Teste”. Não usa IA, prompt nem modelo, e não custa nada.",
    cor: "bg-atencao",
  },
  ia: {
    nome: "IA",
    explica: "A IA responde de verdade, seguindo o Prompt e usando o Modelo dos blocos “Modo IA”. A mensagem de teste não é usada.",
    cor: "bg-ok",
  },
};

export default async function AbaIa({ params }: PageProps<"/clinicas/[id]/ia">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const { ia } = c;
  const modo = ia.modoResposta;
  const usoPct = ia.limiteMensalCentavos ? Math.min(100, (ia.gastoMesCentavos / ia.limiteMensalCentavos) * 100) : 0;
  const chave = ia.modelo.trim() ? chaveDoModelo(ia.modelo) : null;
  const temChave = chave ? !!(await lerChave(await db(), chave)) : false;
  const versoes = (await listarVersoes(await db(), id)).map((v) => ({ ...v, publicadoEm: v.publicadoEm.toISOString() }));
  const requisitos: [string, boolean, string][] = [
    ["Prompt publicado", !!ia.prompt.trim(), "#como-a-ia-atende"],
    ["Modelo escolhido", !!modeloDaTabela(ia.modelo), "#modelo-da-ia"],
    [chave === "OPENAI_API_KEY" ? "Chave da OpenAI" : "Chave da Anthropic", temChave, "/configuracoes?aba=apis"],
  ];

  return (
    <div className="space-y-6">
      <Painel
        faixa="amarelo"
        titulo="Modo de resposta"
        descricao="O que acontece quando chega mensagem no WhatsApp deste cliente. Toda troca fica na Auditoria."
      >
        <div className="grid gap-3 md:grid-cols-3">
          {MODOS.map((m) => {
            const info = MODO[m];
            const atual = m === modo;
            return (
              <div
                key={m}
                className={`flex flex-col gap-2 rounded-2xl border-2 p-3 ${atual ? "border-contorno bg-superficie-2 shadow-[3px_3px_0_var(--sombra)]" : "border-dashed border-linha-forte"}`}
              >
                <p className="flex items-center gap-2 font-extrabold">
                  <span aria-hidden className={`size-3 rounded-full border-2 border-contorno ${info.cor}`} />
                  {info.nome}
                  {atual && <span className="rounded-full bg-acao px-2 text-xs text-acao-texto">em uso</span>}
                </p>
                <p className="flex-1 text-sm text-tinta-suave">{info.explica}</p>
                {m === "ia" && (
                  <ul className="space-y-0.5 text-sm">
                    {requisitos.map(([nome, ok, href]) => (
                      <li key={nome} className="flex items-center gap-1.5">
                        {ok ? (
                          <Check aria-hidden className="size-4 text-ok" strokeWidth={3} />
                        ) : (
                          <X aria-hidden className="size-4 text-falha" strokeWidth={3} />
                        )}
                        {ok ? (
                          nome
                        ) : (
                          <Link href={href} className="font-semibold underline-offset-2 hover:underline">
                            {nome}: falta
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {!atual && (
                  <Formulario
                    acao={acaoDefinirModo.bind(null, id, m)}
                    textoBotao={`Usar modo ${info.nome}`}
                    textoEnviando="Trocando…"
                    variante={m === "desligado" ? "secundario" : "primario"}
                    className="space-y-2"
                    confirmar={
                      m === "desligado"
                        ? `Desligar as respostas de ${c.nome}? As mensagens continuam sendo gravadas.`
                        : m === "teste"
                          ? `Ligar o modo teste em ${c.nome}? ${
                              ia.numerosTeste.length
                                ? `Só ${ia.numerosTeste.length === 1 ? "o número da lista recebe" : "os números da lista recebem"} a mensagem de teste.`
                                : "ATENÇÃO: a lista de números está vazia, então QUALQUER pessoa que mandar mensagem recebe a resposta de teste."
                            }`
                          : `Ligar a IA de ${c.nome}? Ela passa a responder sozinha os pacientes no WhatsApp.`
                    }
                  />
                )}
              </div>
            );
          })}
        </div>
      </Painel>

      <Painel
        titulo="Modo Teste: mensagem fixa"
        descricao="Só vale quando o modo é Teste. É exatamente o texto que a pessoa recebe; não passa pela IA."
      >
        <Formulario acao={acaoSalvarTeste.bind(null, id)} textoBotao="Salvar modo teste" versao={abertoAgora()}>
          <AreaTexto
            rotulo="Mensagem de teste"
            name="mensagem"
            rows={3}
            defaultValue={ia.mensagemTeste}
            ajuda="Vai exatamente como você escrever."
          />
          <AreaTexto
            rotulo="Responder só estes números"
            name="numeros"
            rows={4}
            defaultValue={ia.numerosTeste.map((n) => telefone(n)).join("\n")}
            placeholder={"(11) 99999-0000\n(21) 98888-7777"}
            ajuda="Um por linha, com DDD. Com a lista preenchida, mensagens de QUALQUER outro número e as enviadas pelo próprio celular conectado são ignoradas por completo: não respondem, não são gravadas e não vão para o Telegram. Lista vazia = todos são processados. A lista só vale no modo Teste."
          />
        </Formulario>
      </Painel>

      <div id="como-a-ia-atende" className="scroll-mt-4">
        <Painel
          titulo="Modo IA: prompt (como a IA responde)"
          faixa="verde"
          descricao="Só vale quando o modo é IA. O prompt é a ordem que a IA segue: quem ela é, o que a empresa oferece, preços, horários, tom de voz, o que NÃO fazer e quando chamar um humano. Vai para a IA exatamente como está escrito, sem nada acrescentado. Edite à esquerda, teste à direita e publique quando estiver bom."
        >
          <Simulador
            publicado={ia.prompt}
            rascunho={ia.promptRascunho}
            versoes={versoes}
            salvarRascunho={acaoSalvarRascunho.bind(null, id)}
            publicar={acaoPublicarPrompt.bind(null, id)}
            descartar={acaoDescartarRascunho.bind(null, id)}
            simular={acaoSimular.bind(null, id)}
          />
        </Painel>
      </div>

      <div id="modelo-da-ia" className="scroll-mt-4">
        <Painel titulo="Modo IA: modelo e limite" descricao="Qual Claude responde (pela API da Anthropic) e quanto pode gastar por mês, em dólar.">
          <Formulario acao={acaoSalvarIa.bind(null, id)} textoBotao="Salvar modelo e limite" versao={abertoAgora()} className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-bold">Modelo</legend>
              <div className="overflow-x-auto rounded-xl border-2 border-contorno">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-superficie-2 text-tinta-suave">
                    <tr>
                      <th className="w-10 px-3 py-2" />
                      <th className="px-3 py-2 font-bold">Modelo</th>
                      <th className="px-3 py-2 font-bold">Para quê</th>
                      <th className="px-3 py-2 font-bold">Preço (US$ por 1 milhão de tokens)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linha">
                    {MODELOS_IA.map((m) => (
                      <tr key={m.id} className="has-[:checked]:bg-acao/15">
                        <td className="px-3 py-2.5 align-top">
                          <input
                            type="radio"
                            name="modelo"
                            value={m.id}
                            id={`modelo-${m.id}`}
                            defaultChecked={ia.modelo === m.id}
                            required
                            className="size-4 accent-[var(--acao)]"
                          />
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <label htmlFor={`modelo-${m.id}`} className="cursor-pointer font-extrabold">
                            {m.nome}
                          </label>
                        </td>
                        <td className="px-3 py-2.5 align-top text-tinta-suave">{m.resumo}</td>
                        <td className="px-3 py-2.5 align-top tabular-nums">
                          lê {m.entradaUsd.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} · escreve {m.saidaUsd.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                          <span className="block text-xs text-tinta-suave">{porMilRespostas(m.id)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
            <label className="block max-w-xs">
              <span className="mb-1 block text-sm font-bold">Limite de gasto por mês</span>
              <span className="flex items-center rounded-xl border-2 border-contorno bg-superficie focus-within:ring-2 focus-within:ring-acao">
                <span className="pl-3 font-bold text-tinta-suave">US$</span>
                <input
                  name="limiteDolares"
                  inputMode="decimal"
                  defaultValue={dolaresParaCampo(ia.limiteMensalCentavos)}
                  placeholder="sem limite (ex.: 20)"
                  className="w-full bg-transparent px-2 py-2 outline-none"
                />
              </span>
              <span className="mt-1 block text-xs text-tinta-suave">
                Só o número. Vazio = sem limite. Ao chegar no limite, o atendimento por IA desliga sozinho e avisa no Telegram.
              </span>
            </label>
          </Formulario>
        </Painel>
      </div>

      <Painel titulo="Gasto da IA no mês" descricao="Quanto a IA deste cliente já custou neste mês (em dólar, direto da Anthropic).">
        <p className="font-titulo text-3xl font-extrabold">
          {dolares(ia.gastoMesCentavos)}{" "}
          <span className="text-base font-normal text-tinta-suave">
            {ia.limiteMensalCentavos ? `de ${dolares(ia.limiteMensalCentavos)}` : "· sem limite"}
          </span>
        </p>
        {ia.limiteMensalCentavos > 0 && (
          <div className="mt-3 h-4 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="presentation">
            <div
              className={`h-full ${usoPct >= 90 ? "bg-falha" : usoPct >= 70 ? "bg-atencao" : "bg-ok"}`}
              style={{ width: `${usoPct}%` }}
            />
          </div>
        )}
      </Painel>
    </div>
  );
}
