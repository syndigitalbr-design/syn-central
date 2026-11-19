import { abertoAgora } from "@/lib/edicao";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { telefone } from "@/lib/formato";
import { chaveDoModelo, MODELOS_SUGERIDOS, MODOS, type ModoResposta } from "@/lib/ia";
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

const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MODO: Record<ModoResposta, { nome: string; explica: string; cor: string }> = {
  desligado: {
    nome: "Desligado",
    explica: "Ninguém responde. As mensagens são gravadas e aparecem em Conversas e no Telegram.",
    cor: "bg-apagado",
  },
  teste: {
    nome: "Teste",
    explica: "Responde sempre a mesma mensagem fixa (abaixo). Sem IA e sem custo. Liga sem prompt nem chave.",
    cor: "bg-atencao",
  },
  ia: {
    nome: "IA",
    explica: "A IA responde usando o prompt e o modelo. Precisa de prompt, modelo e da chave da IA.",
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
    ["Prompt salvo", !!ia.prompt.trim(), "#como-a-ia-atende"],
    ["Modelo escolhido", !!ia.modelo.trim(), "#como-a-ia-atende"],
    [chave === "OPENAI_API_KEY" ? "Chave da OpenAI" : "Chave da Anthropic", temChave, "/configuracoes?aba=apis"],
  ];

  return (
    <div className="space-y-6">
      <Painel
        faixa="amarelo"
        titulo="Modo de resposta"
        descricao="O que acontece quando chega mensagem no WhatsApp desta clínica. Toda troca fica na Auditoria."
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

      <Painel titulo="Modo teste" descricao="A mensagem fixa e quem pode recebê-la. Vale quando o modo Teste estiver em uso.">
        <Formulario acao={acaoSalvarTeste.bind(null, id)} textoBotao="Salvar modo teste" versao={abertoAgora()}>
          <AreaTexto
            rotulo="Mensagem de teste"
            name="mensagem"
            rows={3}
            defaultValue={ia.mensagemTeste}
            ajuda="Ela sempre começa com 🤖 (se você não colocar, o painel coloca): é assim que o sistema reconhece a própria resposta e não responde a si mesmo."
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

      <Painel titulo="Gasto do mês" descricao="Quanto a IA desta clínica já custou neste mês, perto do limite.">
        <p className="font-titulo text-3xl font-extrabold">
          R$ {reais(ia.gastoMesCentavos)}{" "}
          <span className="text-base font-normal text-tinta-suave">de R$ {reais(ia.limiteMensalCentavos)}</span>
        </p>
        <div className="mt-3 h-4 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="presentation">
          <div
            className={`h-full ${usoPct >= 90 ? "bg-falha" : usoPct >= 70 ? "bg-atencao" : "bg-ok"}`}
            style={{ width: `${usoPct}%` }}
          />
        </div>
      </Painel>

      <div id="como-a-ia-atende" className="scroll-mt-4">
        <Painel
          titulo="Prompt e simulador"
          faixa="verde"
          descricao="O prompt é a instrução que a IA segue: quem ela é, o que a clínica oferece, preços, tom de voz e quando chamar um humano. Edite à esquerda, teste à direita e publique quando estiver bom."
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

      <div>
        <Painel titulo="Modelo e limite" descricao="Qual IA responde e quanto ela pode gastar por mês.">
          <Formulario acao={acaoSalvarIa.bind(null, id)} textoBotao="Salvar configuração" versao={abertoAgora()}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                rotulo="Modelo de IA"
                name="modelo"
                defaultValue={ia.modelo}
                list="modelos"
                placeholder="claude-haiku-5-5"
                ajuda="Haiku é mais barato e rápido; Sonnet é mais caprichado."
              />
              <datalist id="modelos">
                {MODELOS_SUGERIDOS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <Campo
                rotulo="Limite de gasto por mês (R$)"
                name="limiteReais"
                inputMode="decimal"
                defaultValue={reais(ia.limiteMensalCentavos)}
                ajuda="Ao chegar no limite, o n8n desliga o atendimento e avisa no Telegram."
              />
            </div>
          </Formulario>
        </Painel>
      </div>
    </div>
  );
}
