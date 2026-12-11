import { BuscaInteligente } from "@/components/busca-inteligente";
import { Recolhivel } from "@/components/recolhivel";
import { DetalhesSobDemanda } from "@/components/detalhes-sob-demanda";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel, Selecao } from "@/components/ui";
import { db } from "@/db";
import {
  arvoreComportamento,
  ehPrioridade,
  lerComportamento,
  type Categoria,
  type Nicho,
} from "@/lib/ia-contexto";
import {
  acaoAdicionarCategoria,
  acaoMoverCategoria,
  acaoRemoverCategoria,
  acaoSalvarCategoria,
} from "./acoes";

/** Como o item está valendo, em uma palavra. */
function Situacao({ c }: { c: Categoria }) {
  const texto = !c.texto.trim()
    ? "sem prompt"
    : c.ativo
      ? "padrão"
      : "só quem escolher";
  // verde = configurado (03/12/2026), vermelho = falta o prompt
  const cor = !c.texto.trim()
    ? "bg-falha/20 text-falha"
    : c.ativo
      ? "bg-ok text-[#0b2a20]"
      : "bg-ok/20 text-ok";
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${cor}`}>
      {texto}
    </span>
  );
}

/** Subir, descer e remover. */
function Acoes({
  id,
  oQue,
  confirmar,
  primeiro,
  ultimo,
}: {
  id: string;
  oQue: string;
  confirmar: string;
  primeiro: boolean;
  ultimo: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      {!primeiro && (
        <Formulario
          acao={acaoMoverCategoria.bind(null, id, -1)}
          textoBotao="Subir"
          textoEnviando="…"
          variante="discreto"
        />
      )}
      {!ultimo && (
        <Formulario
          acao={acaoMoverCategoria.bind(null, id, 1)}
          textoBotao="Descer"
          textoEnviando="…"
          variante="discreto"
        />
      )}
      <Formulario
        acao={acaoRemoverCategoria.bind(null, id)}
        textoBotao={`Remover ${oQue}`}
        textoEnviando="Removendo…"
        variante="discreto"
        confirmar={confirmar}
      />
    </div>
  );
}

/** Nicho de opções opostas aceita só uma; os outros combinam várias. */
function Escolha({ valor }: { valor?: Categoria["escolha"] }) {
  return (
    <Selecao
      rotulo="Quantos por cliente"
      name="escolha"
      defaultValue={valor ?? "varias"}
      opcoes={[
        ["varias", "Pode combinar vários"],
        ["uma", "Só um (opções opostas)"],
      ]}
    />
  );
}

/** Editar um subnicho: nome, prompt e padrão. */
function Editar({ c }: { c: Categoria }) {
  return (
    <Formulario
      key={`${c.nome}|${c.descricao}|${c.texto}|${c.ativo}`}
      acao={acaoSalvarCategoria.bind(null, c.id)}
      rascunhoId={`sub:${c.id}`}
      textoBotao="Salvar"
      className="space-y-3"
    >
      <Campo
        rotulo="Nome do subnicho"
        name="nome"
        defaultValue={c.nome}
        required
        maxLength={60}
      />
      <Campo
        rotulo="O que faz (só para vocês; não vai para a IA)"
        name="descricao"
        defaultValue={c.descricao}
        maxLength={160}
      />
      <AreaTexto
        rotulo="Prompt"
        name="texto"
        rows={5}
        defaultValue={c.texto}
        placeholder="Escreva como a IA deve se comportar."
      />
      <label className="flex items-center gap-2 text-sm font-bold">
        <input
          type="checkbox"
          name="ativo"
          defaultChecked={c.ativo}
          className="size-4 accent-[var(--acao)]"
        />{" "}
        Padrão: vale para quem não escolheu o próprio comportamento
      </label>
    </Formulario>
  );
}

function CartaoNicho({
  n,
  primeiro,
  ultimo,
}: {
  n: Nicho;
  primeiro: boolean;
  ultimo: boolean;
}) {
  const prioridade = ehPrioridade(n);
  // verde = algum subnicho tem prompt; vermelho = nenhum (01/12/2026)
  const configurado = n.subs.some((s) => s.texto.trim());
  return (
    <Painel
      titulo={n.nome}
      className={
        configurado ? "!border-ok bg-ok/5" : "!border-falha bg-falha/5"
      }
      descricao={
        n.subs.length
          ? `${n.subs.length} ${n.subs.length === 1 ? "subnicho" : "subnichos"} · ${n.subs.filter((s) => s.texto.trim()).length} com prompt · ${prioridade ? "prioridade máxima: vale sempre, para todos os clientes" : n.escolha === "uma" ? "escolhe só um" : "pode combinar vários"}`
          : "Ainda sem subnichos"
      }
    >
      <DetalhesSobDemanda
        className="rounded-xl border-2 border-linha p-3"
        resumo={
          <summary className="cursor-pointer text-sm font-bold">
            Editar o nicho
          </summary>
        }
      >
        <div className="mt-3 space-y-2">
          <Formulario
            key={`${n.nome}|${n.escolha}`}
            acao={acaoSalvarCategoria.bind(null, n.id)}
            rascunhoId={`nicho:${n.id}`}
            textoBotao="Salvar nicho"
            variante="secundario"
            className="flex flex-wrap items-end gap-3"
          >
            <Campo
              rotulo="Nome do nicho"
              name="nome"
              defaultValue={n.nome}
              required
              maxLength={60}
              className="min-w-0 flex-1"
            />
            <Escolha valor={n.escolha} />
          </Formulario>
          <Acoes
            id={n.id}
            oQue="nicho"
            primeiro={primeiro}
            ultimo={ultimo}
            confirmar={
              n.subs.length
                ? `Remover o nicho “${n.nome}” e os ${n.subs.length} subnichos dele? Os prompts deixam de ir para a IA.`
                : `Remover o nicho “${n.nome}”?`
            }
          />
        </div>
      </DetalhesSobDemanda>

      <details className="mt-2 rounded-xl border-2 border-linha p-3">
        <summary className="cursor-pointer text-sm font-bold">
          Ver os subnichos ({n.subs.length})
        </summary>
        <ul className="mt-3 space-y-2">
          {n.subs.map((s, i) => (
            <li
              key={s.id}
              data-busca={`${n.nome} ${s.nome} ${s.descricao ?? ""} ${s.texto}`}
            >
              <DetalhesSobDemanda
                className={`rounded-xl border-2 p-3 ${s.texto.trim() ? "border-ok bg-ok/10" : "border-falha bg-falha/10"}`}
                resumo={
                  <summary className="cursor-pointer">
                    <span className="inline-flex flex-wrap items-center gap-2 font-bold">
                      {s.nome} <Situacao c={s} />{" "}
                      <span className="text-sm underline">Editar</span>
                    </span>
                    {(s.descricao || s.texto.trim()) && (
                      <span className="mt-0.5 line-clamp-1 block text-xs text-tinta-suave">
                        {s.descricao || s.texto}
                      </span>
                    )}
                  </summary>
                }
              >
                <div className="mt-3 space-y-2">
                  <Editar c={s} />
                  <Acoes
                    id={s.id}
                    oQue="subnicho"
                    primeiro={i === 0}
                    ultimo={i === n.subs.length - 1}
                    confirmar={`Remover o subnicho “${s.nome}”? O prompt dele deixa de ir para a IA.`}
                  />
                </div>
              </DetalhesSobDemanda>
            </li>
          ))}
        </ul>
      </details>
      <DetalhesSobDemanda
        className="mt-2 rounded-xl border-2 border-dashed border-linha p-3"
        resumo={
          <summary className="cursor-pointer text-sm font-bold">
            Adicionar subnicho
          </summary>
        }
      >
        <div className="mt-3">
          {/* a chave limpa os campos depois de criar */}
          <Formulario
            key={n.subs.length}
            acao={acaoAdicionarCategoria.bind(null, n.id)}
            textoBotao="Criar subnicho"
            semRascunho
            className="space-y-3"
          >
            <Campo
              rotulo="Nome"
              name="nome"
              required
              maxLength={60}
              placeholder="ex.: Alegre"
            />
            <Campo
              rotulo="O que faz (só para vocês; não vai para a IA)"
              name="descricao"
              maxLength={160}
            />
            <AreaTexto
              rotulo="Prompt"
              name="texto"
              rows={4}
              placeholder="Escreva como a IA deve se comportar neste subnicho."
            />
            <label className="flex items-center gap-2 text-sm font-bold">
              <input
                type="checkbox"
                name="ativo"
                className="size-4 accent-[var(--acao)]"
              />{" "}
              Padrão: já vale para quem não escolheu o próprio comportamento
            </label>
          </Formulario>
        </div>
      </DetalhesSobDemanda>
    </Painel>
  );
}

/**
 * Comportamento da IA (24/11/2026; nichos e subnichos em 30/11/2026): os sócios criam os nichos
 * (ex.: "Personalidade e tom de voz"), os subnichos de cada um (Alegre, Extrovertida…) e escrevem o
 * prompt de cada subnicho (o nicho só tem nome). O que é Padrão vale para todo cliente que não escolheu; na aba IA de cada
 * cliente dá para escolher. Vai antes do prompt do cliente, que continua exatamente como foi escrito.
 */
export async function AbaComportamento() {
  const nichos = arvoreComportamento(await lerComportamento(await db()));
  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-tinta-suave">
        Crie os nichos (ex.: “Personalidade e tom de voz”) e, dentro de cada um,
        os subnichos (Alegre, Animada, Extrovertida…), com o prompt de cada um.
        O subnicho que estiver como <strong>Padrão</strong> vale para todo
        cliente que não escolheu. Na aba IA de cada cliente você escolhe quais
        subnichos valem para ele. Prompt vazio não vai para a IA. Tudo o que
        valer para o cliente é lido pela IA como um texto só; o prompt do
        cliente fica só com o negócio dele.
      </p>
      <Painel titulo="Novo nicho">
        <Formulario
          key={nichos.length}
          acao={acaoAdicionarCategoria.bind(null, null)}
          textoBotao="Criar nicho"
          semRascunho
          className="flex flex-wrap items-end gap-3"
        >
          <Campo
            rotulo="Nome"
            name="nome"
            required
            maxLength={60}
            placeholder="ex.: Personalidade e tom de voz"
            className="min-w-0 flex-1"
          />
          <Escolha />
        </Formulario>
      </Painel>
      {/* 03/12/2026: dá para ocultar os nichos com um clique (continuam valendo) */}
      <Recolhivel
        chave="config-comportamento"
        rotulo="Os nichos do comportamento"
      >
        <div className="space-y-4">
          <BuscaInteligente placeholder="Buscar nicho, subnicho, descrição ou texto do prompt…" />
          <div className="grid items-stretch gap-4 xl:grid-cols-2 [&>div>section]:h-full">
            {nichos.map((n, i) => (
              <div key={n.id} data-busca-grupo={n.nome}>
                <CartaoNicho
                  n={n}
                  primeiro={i === 0}
                  ultimo={i === nichos.length - 1}
                />
              </div>
            ))}
          </div>
        </div>
      </Recolhivel>
    </div>
  );
}
