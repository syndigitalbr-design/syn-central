import { abertoAgora } from "@/lib/edicao";
import Link from "next/link";
import { Suspense } from "react";
import { Check, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { eq } from "drizzle-orm";
import { AreaTexto, Painel } from "@/components/ui";
import { telefone } from "@/lib/formato";
import { QuadroGastoIa } from "@/components/gasto-ia";
import { resumoGastoIa } from "@/lib/gasto-ia";
import { db } from "@/db";
import { admins, clinicaIa, clinicas } from "@/db/schema";
import { and, isNull, ne } from "drizzle-orm";
import { exigirAdmin } from "@/lib/auth/sessao";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { lerConversaTeste } from "@/lib/conversa-teste";
import { chaveDoModelo, MODOS_DO_PAINEL } from "@/lib/ia";
import {
  custoUsd,
  dolaresParaCampo,
  modeloDaTabela,
  MODELOS_IA,
} from "@/lib/ia-modelos";
import { lerRitmo } from "@/lib/ritmo-ia";
import { BuscaInteligente } from "@/components/busca-inteligente";
import { diagnosticoAudio, LIMITES_AUDIO, textoLimites } from "@/lib/audio-ia";
import { nivelDoPlano } from "@/lib/cliente/planos";
import { lerChave } from "@/lib/integracoes/chaves";
import {
  arvoreComportamento,
  categoriasDoCliente,
  ehPrioridade,
  lerComportamento,
} from "@/lib/ia-contexto";
import { listarVersoes } from "@/lib/prompt-versoes";
import { ResumoNicho } from "./resumo-nicho";
import { NICHO_FORMATO } from "@/lib/formato-mensagens";
import { AnalisarConversas } from "./analisar-conversas";
import {
  acaoAutosalvarRascunho,
  acaoComportamentoCliente,
  acaoDefinirModo,
  acaoDescartarRascunho,
  acaoPublicarPrompt,
  acaoRecomecarTeste,
  acaoSalvarRitmo,
  acaoRodarTestes,
  acaoAvaliarTeste,
  acaoAudio,
  acaoSalvarNumerosIa,
  acaoSalvarIa,
  acaoSimular,
} from "./acoes";
import { Simulador } from "./simulador";
import { EspelharComportamento } from "./espelhar";
import { BateriaIa } from "./bateria";
import { Recolhivel } from "@/components/recolhivel";
import { ExemploRitmo } from "./exemplo-ritmo";
import { QuemResponde } from "./quem-responde";
import { contatosParaEscolher, lerIgnorados } from "@/lib/quem-responde";

/** Campo de número do Ritmo das respostas (aceita decimal: 1,5 s). */
/** Um número do ritmo dentro de uma frase ("Esperar [10] segundos depois…"), para ficar claro o que ele faz. */
function FraseRitmo({
  n,
  antes,
  nome,
  valor,
  min,
  max,
  depois,
}: {
  n?: number;
  antes: string;
  nome: string;
  valor: number;
  min: number;
  max: number;
  depois: string;
}) {
  return (
    <li className="flex gap-2 text-sm leading-relaxed">
      {n && (
        <span className="mt-1.5 grid size-5 shrink-0 place-items-center rounded-full bg-superficie-2 text-[11px] font-bold">
          {n}
        </span>
      )}
      <label className="min-w-0">
        {antes}{" "}
        <input
          name={nome}
          type="number"
          min={min}
          max={max}
          step="any"
          inputMode="decimal"
          defaultValue={valor}
          required
          className="mx-0.5 inline-block w-16 rounded-lg border-2 border-contorno bg-superficie px-2 py-0.5 text-center font-bold tabular-nums"
        />{" "}
        {depois}
      </label>
    </li>
  );
}

function NumeroRitmo({
  nome,
  rotulo,
  sufixo,
  valor,
  min,
  max,
  ajuda,
}: {
  nome: string;
  rotulo: string;
  sufixo: string;
  valor: number;
  min: number;
  max: number;
  ajuda?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-bold">{rotulo}</span>
      <span className="flex items-center rounded-xl border-2 border-contorno bg-superficie focus-within:border-tinta/40 focus-within:ring-[3px] focus-within:ring-tinta/10">
        <input
          name={nome}
          type="number"
          min={min}
          max={max}
          step="any"
          inputMode="decimal"
          defaultValue={valor}
          required
          className="w-20 bg-transparent px-3 py-2 tabular-nums outline-none"
        />
        <span className="pr-3 font-bold text-tinta-suave">{sufixo}</span>
      </span>
      {ajuda && (
        <span className="mt-1 block text-xs text-tinta-suave">{ajuda}</span>
      )}
    </label>
  );
}

/** Estimativa de 1 resposta típica de WhatsApp: ~2.000 tokens lidos (prompt + conversa) e ~200 escritos. */
const porMilRespostas = (id: string) => {
  const c = custoUsd(id, 2_000, 200);
  return c === null
    ? ""
    : `≈ US$ ${(c * 1000).toFixed(2).replace(".", ",")} a cada 1.000 respostas`;
};

const MODO: Record<
  (typeof MODOS_DO_PAINEL)[number],
  { nome: string; explica: string; cor: string }
> = {
  desligado: {
    nome: "Desligado",
    explica:
      "Ninguém responde. As mensagens são gravadas e aparecem em Conversas.",
    cor: "bg-apagado",
  },
  ia: {
    nome: "IA",
    explica:
      "A IA responde sozinha no WhatsApp, em poucos segundos, seguindo o prompt PUBLICADO e usando o modelo escolhido. Respeita pausa humana, horário e contatos com a resposta desligada.",
    cor: "bg-ok",
  },
};

/** "Breno" quando outra pessoa mexeu no rascunho nos últimos 2 minutos. */
async function quemEditaAgora(por: string | null, em: Date | null, eu: string) {
  if (!por || por === eu || !em || Date.now() - em.getTime() > 120_000)
    return null;
  const [a] = await (
    await db()
  )
    .select({ nome: admins.nome })
    .from(admins)
    .where(eq(admins.id, por));
  return a?.nome.trim().split(/\s+/)[0] ?? null;
}

export default async function AbaIa({
  params,
}: PageProps<"/clinicas/[id]/ia">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const { ia } = c;
  const eu = await exigirAdmin();
  const modo = ia.modoResposta;
  const chave = ia.modelo.trim() ? chaveDoModelo(ia.modelo) : null;
  // 09/12/2026: tudo de uma vez (antes era um depois do outro e a aba demorava a abrir)
  const banco = await db();
  const [
    rascunhoDeOutro,
    temChave,
    categorias,
    { rodadasDoCliente },
    { CATALOGO_TESTES, MAX_POR_RODADA },
    listaAdmins,
    diag,
    outrosBrutos,
    versoesBrutas,
  ] = await Promise.all([
    ia.promptRascunho !== null
      ? quemEditaAgora(ia.promptRascunhoPor, ia.promptRascunhoEm, eu.id)
      : null,
    chave ? lerChave(banco, chave).then((v) => !!v) : false,
    lerComportamento(banco),
    import("@/lib/bateria-ia"),
    import("@/lib/testes-ia-catalogo"),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins),
    diagnosticoAudio(banco, id),
    banco
      .select({
        id: clinicas.id,
        nome: clinicas.nome,
        ids: clinicaIa.comportamentoIds,
      })
      .from(clinicas)
      .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
      .where(and(ne(clinicas.id, id), isNull(clinicas.excluidaEm)))
      .orderBy(clinicas.nome),
    listarVersoes(banco, id),
  ]);
  // testes da IA (03/12/2026): histórico das rodadas com quem rodou
  const rodadasBrutas = await rodadasDoCliente(banco, id);
  const nomesAdmins = new Map(
    listaAdmins.map((a) => [a.id, a.nome.trim().split(/\s+/)[0]]),
  );
  const rodadas = rodadasBrutas.map((r) => ({
    ...r,
    quem: (r.adminId && nomesAdmins.get(r.adminId)) || "—",
  }));
  const ritmo = lerRitmo(ia.ritmo);
  const emUso = new Set(
    categoriasDoCliente(categorias, ia.comportamentoIds).map((x) => x.id),
  );
  // "Espelhar de outro cliente" (04/12/2026): o que cada outro cliente tem marcado
  const outrosClientes = outrosBrutos.map((o) => ({
    id: o.id,
    nome: o.nome,
    padrao: o.ids === null,
    ids: categoriasDoCliente(categorias, o.ids).map((x) => x.id),
  }));
  const versoes = versoesBrutas.map((v) => ({
    ...v,
    publicadoEm: v.publicadoEm.toISOString(),
  }));
  const requisitos: [string, boolean, string][] = [
    ["Modelo escolhido", !!modeloDaTabela(ia.modelo), "#modelo-da-ia"],
    [
      chave === "OPENAI_API_KEY" ? "Chave da OpenAI" : "Chave da Anthropic",
      temChave,
      "/configuracoes?aba=apis",
    ],
  ];

  return (
    <div className="space-y-6">
      <Painel
        faixa="amarelo"
        titulo="Modo de resposta"
        descricao="O que acontece quando chega mensagem no WhatsApp deste cliente. Toda troca fica na Auditoria."
      >
        {modo === "teste" && (
          <p className="mb-3 rounded-xl border-2 border-atencao bg-atencao/15 p-2 text-sm font-semibold">
            Este cliente ainda está no antigo modo Teste (saiu do painel).
            Escolha Desligado ou IA.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {MODOS_DO_PAINEL.map((m) => {
            const info = MODO[m];
            const atual = m === modo;
            return (
              <div
                key={m}
                className={`flex flex-col gap-2 rounded-2xl border-2 p-3 ${atual ? "border-contorno bg-superficie-2 shadow-[3px_3px_0_var(--sombra)]" : "border-dashed border-linha-forte"}`}
              >
                <p className="flex items-center gap-2 font-extrabold">
                  <span
                    aria-hidden
                    className={`size-3 rounded-full border-2 border-contorno ${info.cor}`}
                  />
                  {info.nome}
                  {atual && (
                    <span className="rounded-full bg-acao px-2 text-xs text-acao-texto">
                      em uso
                    </span>
                  )}
                </p>
                <p className="flex-1 text-sm text-tinta-suave">
                  {info.explica}
                </p>
                {m === "ia" && (
                  <ul className="space-y-0.5 text-sm">
                    {requisitos.map(([nome, ok, href]) => (
                      <li key={nome} className="flex items-center gap-1.5">
                        {ok ? (
                          <Check
                            aria-hidden
                            className="size-4 text-ok"
                            strokeWidth={3}
                          />
                        ) : (
                          <X
                            aria-hidden
                            className="size-4 text-falha"
                            strokeWidth={3}
                          />
                        )}
                        {ok ? (
                          nome
                        ) : (
                          <Link
                            href={href}
                            className="font-semibold underline-offset-2 hover:underline"
                          >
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
                        : `Ligar a IA de ${c.nome}? A partir da próxima mensagem, ela responde sozinha os contatos no WhatsApp com o prompt publicado.`
                    }
                  />
                )}
              </div>
            );
          })}
        </div>
      </Painel>

      <Painel
        titulo="Comportamento da IA"
        faixa="roxo"
        descricao="Como a IA deste cliente se comporta (tom de voz, humanização, formato…). Os nichos, os subnichos e os prompts ficam em Configurações → Comportamento da IA; aqui você escolhe quais valem para este cliente. Vai para a IA antes do prompt."
      >
        <Recolhivel chave="ia-comportamento" rotulo="Comportamento">
          <Formulario
            key={`${(ia.comportamentoIds ?? ["padrao"]).join(",")}|${categorias.map((x) => x.id + x.ativo).join(",")}`}
            acao={acaoComportamentoCliente.bind(null, id)}
            textoBotao="Salvar comportamento"
            variante="secundario"
            className="space-y-3 [&:has(input[value=padrao]:checked)_ul]:pointer-events-none [&:has(input[value=padrao]:checked)_ul]:opacity-50"
          >
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="modo"
                  value="padrao"
                  defaultChecked={ia.comportamentoIds === null}
                  className="size-4 accent-[var(--acao)]"
                />
                Padrão da SYN (o que está marcado como padrão em Configurações)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="modo"
                  value="escolher"
                  defaultChecked={ia.comportamentoIds !== null}
                  className="size-4 accent-[var(--acao)]"
                />
                Escolher para este cliente
              </label>
            </div>
            <EspelharComportamento clientes={outrosClientes} />
            <AnalisarConversas clinicaId={id} />
            <BuscaInteligente placeholder="Buscar nicho ou subnicho (ex.: emoji, alegre, preço)…" />
            <ul className="grid items-stretch gap-3 lg:grid-cols-2">
              {arvoreComportamento(categorias).map((n) => {
                const marcados = n.subs.filter((s) => emUso.has(s.id));
                const uma = n.escolha === "uma";
                if (ehPrioridade(n)) {
                  return (
                    <li
                      key={n.id}
                      className={`rounded-xl border-2 p-3 ${n.subs.some((s) => s.texto.trim()) ? "border-ok bg-ok/10" : "border-falha bg-falha/10"}`}
                    >
                      <span className="block font-bold">{n.nome}</span>
                      <span className="block text-xs text-tinta-suave">
                        {n.subs.some((s) => s.texto.trim())
                          ? "Prioridade máxima: sempre ligado, para todos os clientes."
                          : "Prioridade máxima, mas ainda sem prompt: não está protegendo."}
                      </span>
                    </li>
                  );
                }
                const opcao =
                  "flex h-full cursor-pointer gap-2.5 rounded-xl border-2 border-linha p-2.5 has-[:checked]:border-ok has-[:checked]:bg-ok/15";
                return (
                  <li
                    key={n.id}
                    data-busca-grupo={n.nome}
                    data-nicho={n.id}
                    data-marcado={marcados.length ? "sim" : "nao"}
                    className="rounded-xl border-2 border-falha bg-falha/10 p-3 data-[marcado=sim]:border-ok data-[marcado=sim]:bg-ok/10"
                  >
                    <details>
                      <summary className="cursor-pointer">
                        <span className="font-bold">{n.nome}</span>{" "}
                        <span className="text-xs text-tinta-suave">
                          {uma ? "escolha um" : "pode combinar"}
                        </span>
                        <ResumoNicho inicial={marcados.map((s) => s.nome)} />
                      </summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {uma && n.subs.length > 0 && (
                          <label className={opcao}>
                            <input
                              type="radio"
                              name={`uma:${n.id}`}
                              value=""
                              defaultChecked={!marcados.length}
                              className="mt-0.5 size-4 shrink-0 accent-[var(--acao)]"
                            />
                            <span className="text-sm font-bold">
                              Deixar de fora
                            </span>
                          </label>
                        )}
                        {n.subs.map((s) => (
                          <label
                            key={s.id}
                            data-busca={`${n.nome} ${s.nome} ${s.descricao ?? ""} ${s.texto}`}
                            className={opcao}
                          >
                            <input
                              type={uma ? "radio" : "checkbox"}
                              name={uma ? `uma:${n.id}` : "ids"}
                              value={s.id}
                              data-nome={s.nome}
                              defaultChecked={emUso.has(s.id)}
                              className="mt-0.5 size-4 shrink-0 accent-[var(--acao)]"
                            />
                            <span className="min-w-0">
                              <span className="block text-sm font-bold">
                                {s.nome}
                                {s.ativo && (
                                  <span className="ml-1.5 rounded-full bg-superficie-2 px-1.5 text-[11px] font-bold text-tinta-suave">
                                    padrão
                                  </span>
                                )}
                                {!s.texto.trim() && (
                                  <span className="ml-1.5 rounded-full bg-superficie-2 px-1.5 text-[11px] font-bold text-tinta-suave">
                                    sem prompt
                                  </span>
                                )}
                              </span>
                              <span className="line-clamp-2 text-xs text-tinta-suave">
                                {s.descricao || s.texto.trim()}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                      {/* 11/12/2026: só neste nicho, o jeito de picotar (antes ficava no Ritmo das respostas) */}
                      {n.id === NICHO_FORMATO && (
                        <fieldset className="pointer-events-auto mt-3 space-y-2 rounded-xl border-2 border-linha bg-superficie p-3">
                          <legend className="px-1 text-sm font-bold">✂️ Como picotar</legend>
                          <ol className="space-y-2.5">
                            <FraseRitmo
                              antes="Mandar em no máximo"
                              nome="partes"
                              valor={ritmo.maxPartes}
                              min={1}
                              max={8}
                              depois="mensagens separadas (no “Pouco picotada”, até 3),"
                            />
                            <FraseRitmo
                              antes="com"
                              nome="pausa"
                              valor={ritmo.pausaEntrePartesSeg}
                              min={0}
                              max={30}
                              depois="segundos de pausa entre uma mensagem e a próxima."
                            />
                          </ol>
                          <p className="text-xs text-tinta-suave">
                            Vale no WhatsApp e nos testes, com qualquer Ritmo. Em <b>Tudo numa mensagem só</b>, não picota. Se a IA mandar um bloco só, o sistema quebra pelas frases (sem cortar valor, endereço ou lista). Se o contato escrever no meio, a IA termina o que estava dizendo e depois responde o que chegou.
                          </p>
                        </fieldset>
                      )}
                    </details>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-tinta-suave">
              Marcar as caixas só vale com “Escolher para este cliente”. No
              padrão, valem as marcadas como <b>padrão</b>.{" "}
              <Link
                href="/configuracoes?aba=comportamento"
                className="font-bold underline"
              >
                Editar os prompts em Configurações
              </Link>
            </p>
          </Formulario>
        </Recolhivel>
      </Painel>

      <div id="como-a-ia-atende" className="scroll-mt-4">
        <Painel
          titulo="Modo IA: prompt (como a IA responde)"
          faixa="verde"
          descricao="Aqui vai só o negócio do cliente: o que a empresa é, o que oferece, preços, horários, regras e quando chamar um humano. O jeito de conversar vem do Comportamento da IA, acima. Vai para a IA exatamente como está escrito. Edite à esquerda (salva sozinho e todos veem ao vivo), teste à direita (o teste usa o mesmo tempo de resposta, modo humanizado e comportamento do WhatsApp) e clique em Publicar: no modo IA, o WhatsApp passa a responder com ele na hora. Borda verde = é o que está no ar."
        >
          <Simulador
            publicado={ia.prompt}
            rascunho={ia.promptRascunho?.trim() ? ia.promptRascunho : null}
            rascunhoDeOutro={rascunhoDeOutro}
            versoes={versoes}
            conversa={lerConversaTeste(id)}
            autosalvar={acaoAutosalvarRascunho.bind(null, id)}
            publicar={acaoPublicarPrompt.bind(null, id)}
            descartar={acaoDescartarRascunho.bind(null, id)}
            simular={acaoSimular.bind(null, id)}
            recomecar={acaoRecomecarTeste.bind(null, id)}
          />
        </Painel>
      </div>

      {/* 09/12/2026: grupos e contatos pessoais, de forma visual */}
      <Painel
        titulo="Quem a IA nunca responde"
        faixa="amarelo"
        descricao="Contatos pessoais (família, amigos, fornecedores) que a IA nunca responde. A IA nos grupos fica em Conversas → Grupos, um botão em cada grupo."
      >
        <p className="mb-3 text-sm">
          A IA nos grupos fica em{" "}
          <Link href={`/clinicas/${id}/conversas?lista=grupos`} className="font-bold underline">
            Conversas → Grupos
          </Link>
          : cada grupo tem o seu botão, que liga a IA só nele.
        </p>
        {/* carrega à parte: a aba abre na hora mesmo se o WhatsApp demorar para listar os grupos */}
        <Suspense
          fallback={
            <p className="animate-pulse text-sm text-tinta-suave">
              Carregando contatos…
            </p>
          }
        >
          <QuemRespondeDados clinicaId={id} />
        </Suspense>
      </Painel>

      <Painel
        titulo="Responder só alguns números no privado (opcional)"
        descricao="Quase sempre fica vazio: assim a IA responde todo mundo no privado. Com números aqui, no privado ela responde SÓ esses (não vale para grupos). As mensagens dos outros continuam aparecendo em Conversas."
      >
        <Formulario
          key={ia.numerosIa.join(",")}
          acao={acaoSalvarNumerosIa.bind(null, id)}
          textoBotao="Salvar números"
          variante="secundario"
          className="space-y-3"
        >
          <AreaTexto
            rotulo={
              ia.numerosIa.length
                ? `Responde só ${ia.numerosIa.length === 1 ? "este número" : `estes ${ia.numerosIa.length} números`}`
                : "Responde todo mundo (lista vazia)"
            }
            name="numeros"
            rows={3}
            defaultValue={ia.numerosIa.map((n) => telefone(n)).join("\n")}
            placeholder={"(15) 99189-6694\n(11) 98888-7777"}
            ajuda="Um por linha, com DDD. Para voltar a responder todo mundo, apague tudo e salve."
          />
        </Formulario>
      </Painel>

      <Painel
        titulo="A IA ouve áudio"
        faixa={ia.audioLigado ? "verde" : undefined}
        descricao="Quando o contato manda áudio, o sistema transcreve (OpenAI, em português) e a IA lê e responde normalmente. A transcrição aparece em Conversas com 🎤 e custa cerca de US$ 0,006 por minuto, no gasto do cliente. Precisa da chave da OpenAI em Configurações → APIs."
      >
        <div className="flex flex-wrap items-center gap-4">
          <p className="font-bold">
            {ia.audioLigado ? "Ligado" : "Desligado"} · plano{" "}
            {c.plano || "sem plano (tudo liberado)"}:{" "}
            {textoLimites(nivelDoPlano(c.plano))}
          </p>
          {LIMITES_AUDIO[nivelDoPlano(c.plano)] && (
            <Formulario
              acao={acaoAudio.bind(null, id, !ia.audioLigado)}
              textoBotao={ia.audioLigado ? "Desligar áudio" : "Ligar áudio"}
              textoEnviando="Salvando…"
              variante={ia.audioLigado ? "secundario" : "primario"}
            />
          )}
        </div>
        {/* diagnóstico (03/12/2026): o que falta para funcionar e o que aconteceu nos últimos áudios */}
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {diag.itens.map(([t, ok]) => (
            <li
              key={t}
              className={`rounded-full border-2 px-3 py-1 font-bold ${ok ? "border-ok bg-ok/15" : "border-falha bg-falha/15"}`}
            >
              {ok ? "✓" : "✗"} {t}
            </li>
          ))}
        </ul>
        {diag.ultimos.length > 0 && (
          <div className="mt-3 text-sm">
            <p className="font-bold">Últimos áudios</p>
            <ul className="mt-1 space-y-1">
              {diag.ultimos.map((u, i) => (
                <li
                  key={i}
                  className={`rounded-lg px-2 py-1 ${u.texto.startsWith("🎤") ? "bg-ok/10" : "bg-falha/10"}`}
                >
                  <span className="text-xs text-tinta-suave">
                    {u.em.toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    ·{" "}
                  </span>
                  {u.texto.slice(0, 200)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Painel>

      <Painel
        titulo="Testes da IA"
        faixa="amarelo"
        descricao="Escolha mensagens (ou escreva as suas), mande para a IA de verdade (com tudo o que vale no WhatsApp: segurança, comportamento, base, agenda e o prompt publicado), leia cada resposta e clique em Aprovar ou Reprovar. Fica tudo no histórico."
      >
        <BateriaIa
          catalogo={CATALOGO_TESTES}
          maximo={MAX_POR_RODADA}
          rodadas={rodadas}
          rodar={acaoRodarTestes.bind(null, id)}
          avaliar={acaoAvaliarTeste.bind(null, id)}
        />
      </Painel>

      <Painel
        titulo="Ritmo das respostas"
        faixa="roxo"
        descricao="Como a IA demora e mostra “digitando…” antes de responder. Toda mudança vale a partir da próxima resposta e fica na Auditoria."
      >
        <Formulario
          key={`${ia.ritmoModo}|${ia.esperaSegundos}|${JSON.stringify(ritmo)}`}
          acao={acaoSalvarRitmo.bind(null, id)}
          textoBotao="Salvar ritmo"
          className="space-y-4 [&:has(input[value=padrao]:checked)_.so-realista]:hidden [&:has(input[value=realista]:checked)_.so-padrao]:hidden"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                [
                  "padrao",
                  "Tempo padrão",
                  "Vocês escolhem o tempo total. 30% dele em silêncio e 70% mostrando “digitando…”; a mensagem chega no fim.",
                ],
                [
                  "realista",
                  "Humanizado",
                  "Responde como uma pessoa: espera o contato terminar, digita no tempo certo e divide respostas longas em várias mensagens. Ajuste os tempos abaixo.",
                ],
              ] as const
            ).map(([v, nome, explica]) => (
              <label
                key={v}
                className="flex cursor-pointer gap-3 rounded-xl border-2 border-linha p-3 has-[:checked]:border-contorno has-[:checked]:bg-acao/10"
              >
                <input
                  type="radio"
                  name="modo"
                  value={v}
                  defaultChecked={ia.ritmoModo === v}
                  className="mt-1 size-4 shrink-0"
                />
                <span>
                  <span className="block font-bold">{nome}</span>
                  <span className="block text-sm text-tinta-suave">
                    {explica}
                  </span>
                </span>
              </label>
            ))}
          </div>

          <div className="so-padrao flex flex-wrap items-end gap-3">
            <NumeroRitmo
              nome="segundos"
              rotulo="Tempo total para responder"
              sufixo="s"
              valor={ia.esperaSegundos}
              min={0}
              max={300}
            />
            <p className="max-w-md text-sm text-tinta-suave">
              Ex.: 10 s = 3 s em silêncio (juntando mensagens picadas) + 7 s
              digitando. 0 = responde na hora, com 1,5 s de digitando.
            </p>
          </div>

          {/* humanizado: cada número numa frase (03/12/2026; os "jeitos prontos" saíram a pedido do Matheus) */}
          <div className="so-realista space-y-4">
            {/* 03/12/2026 (pedido do Matheus: "números soltos, não entendi"): cada número numa frase, com exemplo ao vivo */}
            <div className="space-y-4">
              <div className="grid gap-3 lg:grid-cols-2">
                {(
                  [
                    [
                      "n",
                      "🙂 Ritmo normal",
                      "Vale na maioria das conversas.",
                      ritmo.normal,
                    ],
                    [
                      "r",
                      "⚡ Ritmo de conversa animada",
                      "Vale quando o contato está respondendo na hora (o que é “na hora” fica logo abaixo). Costuma ser mais rápido que o normal.",
                      ritmo.rapido,
                    ],
                  ] as const
                ).map(([p, nome, explica, a]) => (
                  <fieldset
                    key={p}
                    className="space-y-2 rounded-xl border-2 border-linha p-3"
                  >
                    <legend className="px-1 text-sm font-bold">{nome}</legend>
                    <p className="text-xs text-tinta-suave">{explica}</p>
                    <ol className="space-y-2.5">
                      <FraseRitmo
                        n={1}
                        antes="Esperar"
                        nome={`${p}_juntar`}
                        valor={a.juntarSeg}
                        min={0}
                        max={120}
                        depois="segundos depois da última mensagem do contato, para ver se ele ainda vai mandar mais coisa. Se mandar, a IA responde tudo junto."
                      />
                      <FraseRitmo
                        n={2}
                        antes="Só começar a digitar pelo menos"
                        nome={`${p}_silencio`}
                        valor={a.silencioSeg}
                        min={0}
                        max={60}
                        depois="segundos depois da última mensagem do contato (como quem está lendo). Se a espera acima já for maior, este número não muda nada."
                      />
                      <FraseRitmo
                        n={3}
                        antes="Mostrar “digitando…” na velocidade de"
                        nome={`${p}_letras`}
                        valor={a.letrasPorSeg}
                        min={1}
                        max={40}
                        depois="letras por segundo. 5 = uma pessoa normal no celular; 10 = alguém bem rápido."
                      />
                      <FraseRitmo
                        n={4}
                        antes="Mas nunca ficar mais de"
                        nome={`${p}_max`}
                        valor={a.maxDigitandoSeg}
                        min={1}
                        max={60}
                        depois="segundos em “digitando…” numa mesma mensagem, mesmo que ela seja grande."
                      />
                    </ol>
                    <ExemploRitmo prefixo={p} />
                  </fieldset>
                ))}
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <fieldset className="space-y-2 rounded-xl border-2 border-linha p-3">
                  <legend className="px-1 text-sm font-bold">
                    ⚡ Quando a conversa conta como “animada”
                  </legend>
                  <input
                    type="hidden"
                    name="janela_de"
                    value={ritmo.janelaRapida.de}
                  />
                  <ol>
                    <FraseRitmo
                      antes="Quando o contato responde a IA em até"
                      nome="janela_ate"
                      valor={ritmo.janelaRapida.ate}
                      min={0}
                      max={3600}
                      depois="segundos depois que ela mandou a mensagem."
                    />
                  </ol>
                  <p className="text-xs text-tinta-suave">
                    Exemplo: com 40, se a IA pergunta “Qual horário prefere?” e
                    a pessoa responde 20 segundos depois, a próxima resposta usa
                    o ritmo animado. Se ela responder só 5 minutos depois, usa o
                    normal.
                  </p>
                </fieldset>
              </div>
            </div>
          </div>
        </Formulario>
      </Painel>

      <div id="modelo-da-ia" className="scroll-mt-4">
        <Painel
          titulo="Modo IA: modelo e limite"
          descricao="Qual Claude responde (pela API da Anthropic) e quanto pode gastar por mês, em dólar."
        >
          <Formulario
            key={`${ia.modelo}|${ia.limiteMensalCentavos}`}
            acao={acaoSalvarIa.bind(null, id)}
            textoBotao="Salvar modelo e limite"
            versao={abertoAgora()}
            className="space-y-4"
          >
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-bold">Modelo</legend>
              <div className="overflow-x-auto rounded-xl border-2 border-contorno">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-superficie-2 text-tinta-suave">
                    <tr>
                      <th className="w-10 px-3 py-2" />
                      <th className="px-3 py-2 font-bold">Modelo</th>
                      <th className="px-3 py-2 font-bold">Para quê</th>
                      <th className="px-3 py-2 font-bold">
                        Preço (US$ por 1 milhão de tokens)
                      </th>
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
                          <label
                            htmlFor={`modelo-${m.id}`}
                            className="cursor-pointer font-extrabold"
                          >
                            {m.nome}
                          </label>
                        </td>
                        <td className="px-3 py-2.5 align-top text-tinta-suave">
                          {m.resumo}
                        </td>
                        <td className="px-3 py-2.5 align-top tabular-nums">
                          lê{" "}
                          {m.entradaUsd.toLocaleString("pt-BR", {
                            minimumFractionDigits: 2,
                          })}{" "}
                          · escreve{" "}
                          {m.saidaUsd.toLocaleString("pt-BR", {
                            minimumFractionDigits: 2,
                          })}
                          <span className="block text-xs text-tinta-suave">
                            {porMilRespostas(m.id)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
            <label className="block max-w-xs">
              <span className="mb-1 block text-sm font-bold">
                Limite de gasto por mês
              </span>
              <span className="flex items-center rounded-xl border-2 border-contorno bg-superficie focus-within:border-tinta/40 focus-within:ring-[3px] focus-within:ring-tinta/10">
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
                Só o número. Vazio = sem limite. Ao chegar no limite, o
                atendimento por IA desliga sozinho e aparece no Início.
              </span>
            </label>
          </Formulario>
        </Painel>
      </div>

      <Painel
        titulo="Gasto da IA no mês"
        descricao="Ao vivo, em dólar (o que a Anthropic e a OpenAI cobram): respostas, follow-ups, áudios, resumos e a conversa de teste. Fica registrado para sempre: apagar conversas não diminui o gasto."
      >
        <Suspense
          fallback={
            <p className="animate-pulse text-sm text-tinta-suave">
              Carregando o gasto…
            </p>
          }
        >
          <GastoDoCliente clinicaId={id} />
        </Suspense>
      </Painel>
    </div>
  );
}

async function GastoDoCliente({ clinicaId }: { clinicaId: string }) {
  return <QuadroGastoIa g={await resumoGastoIa(await db(), { clinicaId })} />;
}

/** Carrega os contatos pessoais e os contatos para escolher (os grupos ficam em Conversas → Grupos, 10/12/2026). */
async function QuemRespondeDados({ clinicaId }: { clinicaId: string }) {
  const banco = await db();
  const [ignorados, lista] = await Promise.all([
    lerIgnorados(banco, clinicaId),
    contatosParaEscolher(banco, clinicaId),
  ]);
  const nomeDe = (n: string) =>
    lista.find(
      (c) =>
        c.telefone.replace(/\D/g, "").slice(-8) ===
        n.replace(/\D/g, "").slice(-8),
    )?.nome ?? null;
  return (
    <QuemResponde
      clinicaId={clinicaId}
      parte="pessoais"
      onde="privado"
      grupos={[]}
      pessoais={ignorados.map((n) => ({ numero: n, nome: nomeDe(n) }))}
      contatos={lista}
    />
  );
}
