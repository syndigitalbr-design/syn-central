import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { arvoreComportamento, lerComportamento, type Categoria, type Nicho } from "@/lib/ia-contexto";
import { acaoAdicionarCategoria, acaoMoverCategoria, acaoRemoverCategoria, acaoSalvarCategoria } from "./acoes";

/** Como o item está valendo, em uma palavra. */
function Situacao({ c, nichoLigado = true }: { c: Categoria; nichoLigado?: boolean }) {
  const texto = !c.texto.trim() ? "sem prompt" : c.ativo && nichoLigado ? "padrão" : "só quem escolher";
  return <span className="rounded-full bg-superficie-2 px-2 py-0.5 text-xs font-bold text-tinta-suave">{texto}</span>;
}

/** Subir, descer e remover. */
function Acoes({ id, oQue, confirmar, primeiro, ultimo }: { id: string; oQue: string; confirmar: string; primeiro: boolean; ultimo: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      {!primeiro && <Formulario acao={acaoMoverCategoria.bind(null, id, -1)} textoBotao="Subir" textoEnviando="…" variante="discreto" />}
      {!ultimo && <Formulario acao={acaoMoverCategoria.bind(null, id, 1)} textoBotao="Descer" textoEnviando="…" variante="discreto" />}
      <Formulario acao={acaoRemoverCategoria.bind(null, id)} textoBotao={`Remover ${oQue}`} textoEnviando="Removendo…" variante="discreto" confirmar={confirmar} />
    </div>
  );
}

function Editar({ c, rotulo, exemplo, padrao }: { c: Categoria; rotulo: string; exemplo: string; padrao: string }) {
  return (
    <Formulario key={`${c.nome}|${c.texto}|${c.ativo}`} acao={acaoSalvarCategoria.bind(null, c.id)} textoBotao="Salvar" className="space-y-3">
      <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required maxLength={60} />
      <AreaTexto rotulo={rotulo} name="texto" rows={5} defaultValue={c.texto} placeholder={exemplo} />
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" name="ativo" defaultChecked={c.ativo} className="size-4 accent-[var(--acao)]" /> {padrao}
      </label>
    </Formulario>
  );
}

function CartaoNicho({ n, primeiro, ultimo }: { n: Nicho; primeiro: boolean; ultimo: boolean }) {
  const vai = n.ativo && (n.texto.trim() || n.subs.some((s) => s.ativo && s.texto.trim()));
  return (
    <Painel titulo={n.nome} faixa={vai ? "verde" : undefined} descricao={n.subs.length ? `${n.subs.length} ${n.subs.length === 1 ? "subnicho" : "subnichos"}` : "Ainda sem subnichos"}>
      <details className="rounded-xl border-2 border-linha p-3">
        <summary className="cursor-pointer text-sm font-bold">
          <span className="inline-flex flex-wrap items-center gap-2">
            Nome e prompt geral do nicho <Situacao c={n} />
          </span>
        </summary>
        <div className="mt-3 space-y-2">
          <Editar
            c={n}
            rotulo="Prompt geral (opcional: vale junto com qualquer subnicho daqui)"
            exemplo="ex.: A sua personalidade é a mesma em toda a conversa."
            padrao="Padrão: este nicho vale para quem não escolheu o próprio comportamento"
          />
          <Acoes
            id={n.id}
            oQue="nicho"
            primeiro={primeiro}
            ultimo={ultimo}
            confirmar={n.subs.length ? `Remover o nicho “${n.nome}” e os ${n.subs.length} subnichos dele? Os prompts deixam de ir para a IA.` : `Remover o nicho “${n.nome}”? O prompt dele deixa de ir para a IA.`}
          />
        </div>
      </details>

      <p className="mt-4 mb-2 text-sm font-bold">Subnichos</p>
      <ul className="space-y-2">
        {n.subs.map((s, i) => (
          <li key={s.id}>
            <details className="rounded-xl border-2 border-linha p-3">
              <summary className="cursor-pointer">
                <span className="inline-flex flex-wrap items-center gap-2 font-bold">
                  {s.nome} <Situacao c={s} nichoLigado={n.ativo} />
                </span>
                {s.texto.trim() && <span className="mt-0.5 line-clamp-1 block text-xs text-tinta-suave">{s.texto}</span>}
              </summary>
              <div className="mt-3 space-y-2">
                <Editar c={s} rotulo="Prompt" exemplo="Escreva como a IA deve se comportar." padrao="Padrão: vale para quem não escolheu o próprio comportamento" />
                <Acoes id={s.id} oQue="subnicho" primeiro={i === 0} ultimo={i === n.subs.length - 1} confirmar={`Remover o subnicho “${s.nome}”? O prompt dele deixa de ir para a IA.`} />
              </div>
            </details>
          </li>
        ))}
      </ul>
      <details className="mt-2 rounded-xl border-2 border-dashed border-linha p-3">
        <summary className="cursor-pointer text-sm font-bold">Adicionar subnicho</summary>
        <div className="mt-3">
          {/* a chave limpa os campos depois de criar */}
          <Formulario key={n.subs.length} acao={acaoAdicionarCategoria.bind(null, n.id)} textoBotao="Criar subnicho" className="space-y-3">
            <Campo rotulo="Nome" name="nome" required maxLength={60} placeholder="ex.: Alegre" />
            <AreaTexto rotulo="Prompt" name="texto" rows={4} placeholder="Escreva como a IA deve se comportar neste subnicho." />
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="checkbox" name="ativo" className="size-4 accent-[var(--acao)]" /> Padrão: já vale para quem não escolheu o próprio comportamento
            </label>
          </Formulario>
        </div>
      </details>
    </Painel>
  );
}

/**
 * Comportamento da IA (24/11/2026; nichos e subnichos em 30/11/2026): os sócios criam os nichos
 * (ex.: "Personalidade e tom de voz"), os subnichos de cada um (Alegre, Extrovertida…) e escrevem o
 * prompt de cada coisa. O que é Padrão vale para todo cliente que não escolheu; na aba IA de cada
 * cliente dá para escolher. Vai antes do prompt do cliente, que continua exatamente como foi escrito.
 */
export async function AbaComportamento() {
  const nichos = arvoreComportamento(await lerComportamento(await db()));
  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-tinta-suave">
        Crie os nichos (ex.: “Personalidade e tom de voz”) e, dentro de cada um, os subnichos (Alegre, Animada, Extrovertida…), com o prompt de cada um. O que estiver como{" "}
        <strong>Padrão</strong> vale para todo cliente que não escolheu. Na aba IA de cada cliente você escolhe quais subnichos valem para ele. Prompt vazio não vai para a IA.
      </p>
      <Painel titulo="Novo nicho">
        <Formulario key={nichos.length} acao={acaoAdicionarCategoria.bind(null, null)} textoBotao="Criar nicho" className="flex flex-wrap items-end gap-3">
          <Campo rotulo="Nome" name="nome" required maxLength={60} placeholder="ex.: Personalidade e tom de voz" className="min-w-0 flex-1" />
        </Formulario>
      </Painel>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {nichos.map((n, i) => (
          <CartaoNicho key={n.id} n={n} primeiro={i === 0} ultimo={i === nichos.length - 1} />
        ))}
      </div>
    </div>
  );
}
