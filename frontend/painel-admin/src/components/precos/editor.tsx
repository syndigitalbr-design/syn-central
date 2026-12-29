"use client";

import { useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { Formulario, type AcaoFormulario } from "@/components/formulario";
import type { Cardapio } from "@/lib/cardapio";
import { centavosParaCampo, limparDigitacao } from "@/lib/dinheiro";
import type { TelaPrecos } from "@/lib/precos";
import { acharPrecos, CHAVES, GRUPOS, type Grupo, type LinhaPreco } from "@/lib/precos-texto";

const cartao = "rounded-2xl border border-linha bg-superficie p-4 sm:p-5";
const campo = "w-full min-w-0 rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta placeholder:text-tinta-suave/70";
type Linha = { nome: string; valor: string; detalhe: string };
type Lista = Record<Grupo, Linha[]>;

const paraCampos = (t: TelaPrecos): Lista =>
  Object.fromEntries(CHAVES.map((g) => [g, (t.grupos[g] ?? []).map((i) => ({ nome: i.nome, detalhe: i.detalhe, valor: i.valor === 0 ? "0" : centavosParaCampo(i.valor) }))])) as Lista;

/**
 * PREÇOS (29/12/2026, pedido do Breno para a Rock's), a mesma peça no painel do cliente e no admin: rodízio,
 * adicionais, entrega e promoções em cima; os preços do cardápio, item por item, embaixo.
 */
export function EditorPrecos({ inicial, cardapios, salvar, salvarCardapio }: { inicial: TelaPrecos; cardapios: Cardapio[]; salvar: AcaoFormulario; salvarCardapio: AcaoFormulario }) {
  return (
    <div className="space-y-6">
      <Condicoes inicial={inicial} salvar={salvar} />
      <PrecosDoCardapio cardapios={cardapios} salvar={salvarCardapio} />
    </div>
  );
}

function Condicoes({ inicial, salvar }: { inicial: TelaPrecos; salvar: AcaoFormulario }) {
  const chegou = JSON.stringify(inicial);
  const [base, setBase] = useState({ chegou, em: inicial.em, texto: JSON.stringify(paraCampos(inicial)) });
  const [lista, setLista] = useState(() => paraCampos(inicial));
  const [enviado, setEnviado] = useState("");
  const agora = JSON.stringify(lista);
  // versão nova do servidor (salvou aqui ou no outro painel): só troca a tela se não houver nada por salvar
  if (chegou !== base.chegou && (agora === base.texto || agora === enviado)) {
    const nova = paraCampos(inicial);
    setBase({ chegou, em: inicial.em, texto: JSON.stringify(nova) });
    setLista(nova);
  }
  const mexeu = agora !== base.texto;
  const mudar = (g: Grupo, f: (l: Linha[]) => Linha[]) => setLista((x) => ({ ...x, [g]: f(x[g]) }));
  const trocar = (g: Grupo, i: number, k: keyof Linha, v: string) => mudar(g, (l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <Formulario
      acao={(anterior, f) => {
        setEnviado(agora);
        return salvar(anterior, f);
      }}
      textoBotao="Salvar preços e promoções"
      manterCampos
      semRascunho
      className="space-y-4"
    >
      <input type="hidden" name="dados" value={agora} />
      <input type="hidden" name="em" value={base.em ?? ""} />
      <p className="text-sm text-tinta-media">
        {inicial.em
          ? `Última mudança em ${new Date(inicial.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}${inicial.quem ? `, por ${inicial.quem}` : ""}.`
          : "Estes são os valores que a IA usa hoje. Confira, mude o que precisar e salve."}
      </p>
      {CHAVES.map((g) => (
        <section key={g} className={`${cartao} space-y-3`} aria-label={GRUPOS[g].titulo}>
          <div>
            <h2 className="font-semibold text-tinta">{GRUPOS[g].titulo}</h2>
            <p className="text-sm text-tinta-suave">{GRUPOS[g].explica}</p>
          </div>
          {lista[g].map((x, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_40px] gap-2 rounded-xl border border-linha bg-superficie-2 p-3 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1.4fr)_40px]">
              <input className={`${campo} max-sm:col-span-2`} value={x.nome} maxLength={160} placeholder={GRUPOS[g].nome} aria-label={g === "entrega" ? "Bairro" : "Nome"} onChange={(e) => trocar(g, i, "nome", e.target.value)} />
              <div className="flex items-center gap-1.5 max-sm:col-span-2">
                <span className="text-sm text-tinta-suave">R$</span>
                <input className={campo} value={x.valor} inputMode="decimal" maxLength={12} placeholder={g === "entrega" ? "0,00" : "sem preço"} aria-label={`Preço de ${x.nome || "novo item"}`} onChange={(e) => trocar(g, i, "valor", limparDigitacao(e.target.value))} />
              </div>
              <textarea className={`${campo} field-sizing-content resize-none`} rows={1} value={x.detalhe} maxLength={400} placeholder={GRUPOS[g].detalhe} aria-label={`Detalhes de ${x.nome || "novo item"}`} onChange={(e) => trocar(g, i, "detalhe", e.target.value)} />
              <button type="button" onClick={() => mudar(g, (l) => l.filter((_, j) => j !== i))} aria-label={`Tirar ${x.nome || "esta linha"}`} title="Tirar" className="grid size-10 place-items-center rounded-xl text-tinta-suave transition hover:bg-falha/10 hover:text-falha">
                <Trash2 aria-hidden className="size-4" />
              </button>
            </div>
          ))}
          {!lista[g].length && <p className="text-sm text-tinta-suave">Nada aqui no momento.</p>}
          <button type="button" onClick={() => mudar(g, (l) => [...l, { nome: "", valor: "", detalhe: "" }])} className="inline-flex items-center gap-1.5 rounded-full border border-linha px-3 py-1.5 text-sm font-semibold text-tinta-media transition hover:border-azul hover:text-azul">
            <Plus aria-hidden className="size-4" /> Adicionar
          </button>
        </section>
      ))}
      {mexeu && <p className="text-sm font-semibold text-tinta">Você tem mudanças por salvar.</p>}
    </Formulario>
  );
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Tira os sinais de lista e tabela que só fazem sentido no texto que a IA lê. */
const visivel = (s: string) => s.replace(/\*\*/g, "").replace(/^\s*[-*•|]\s*/, "").replace(/\s*\|\s*/g, " · ");

function PrecosDoCardapio({ cardapios, salvar }: { cardapios: Cardapio[]; salvar: AcaoFormulario }) {
  return (
    <>
      {!cardapios.length && (
        <section className={cartao}>
          <h2 className="font-semibold text-tinta">Preços do cardápio</h2>
          <p className="mt-1 text-sm text-tinta-media">Mande o cardápio na tela Cardápio e os preços de cada item aparecem aqui.</p>
        </section>
      )}
      {cardapios.map((c) => (
        <UmCardapio key={c.id} c={c} titulo={cardapios.length > 1 ? `Preços: ${c.nome}` : "Preços do cardápio"} salvar={salvar} />
      ))}
    </>
  );
}

function UmCardapio({ c, titulo, salvar }: { c: Cardapio; titulo: string; salvar: AcaoFormulario }) {
  const [busca, setBusca] = useState("");
  const [mexidos, setMexidos] = useState<Record<number, { texto: string; valores: string[] }>>({});
  const linhas = acharPrecos(c.texto);
  // a linha mudou no servidor (acabou de salvar aqui ou no outro painel): o que foi digitado nela sai
  const digitado = (l: LinhaPreco) => (mexidos[l.linha]?.texto === l.texto ? mexidos[l.linha].valores : l.valores);
  const mudancas = linhas.filter((l) => digitado(l).some((v, i) => v !== l.valores[i])).map((l) => ({ linha: l.linha, texto: l.texto, valores: digitado(l) }));
  const procura = semAcento(busca.trim());
  const achadas = linhas.filter((l) => !procura || semAcento(`${l.secao} ${l.texto}`).includes(procura));
  const secoes = achadas.reduce<{ nome: string; linhas: LinhaPreco[] }[]>((s, l) => {
    if (s.at(-1)?.nome === l.secao) s.at(-1)!.linhas.push(l);
    else s.push({ nome: l.secao, linhas: [l] });
    return s;
  }, []);
  return (
    <section className={`${cartao} space-y-4`} aria-label={titulo}>
      <div>
        <h2 className="font-semibold text-tinta">{titulo}</h2>
        <p className="text-sm text-tinta-suave">Mude só o número. Para item novo, item que saiu ou cardápio novo inteiro, use a tela Cardápio.</p>
      </div>
      {c.arquivoAntigo && (
        <p className="rounded-xl border border-laranja-suave p-3 text-sm text-tinta">
          ⚠️ O arquivo que a IA manda para os clientes ainda mostra preços antigos. Ela já responde pelos novos e avisa disso ao mandar. Quando tiver o arquivo atualizado, troque na tela Cardápio.
        </p>
      )}
      {!linhas.length ? (
        <p className="text-sm text-tinta-media">Não achei preços no texto deste cardápio. Corrija em Cardápio → “Ver ou corrigir o que a IA leu”.</p>
      ) : (
        <Formulario acao={salvar} textoBotao={mudancas.length ? `Salvar ${mudancas.length} ${mudancas.length === 1 ? "item mudado" : "itens mudados"}` : "Salvar preços do cardápio"} manterCampos semRascunho className="space-y-4">
          <input type="hidden" name="id" value={c.id} />
          <input type="hidden" name="dados" value={JSON.stringify(mudancas)} />
          <label className="relative block sm:max-w-sm">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Procurar item (ex.: calabresa)" aria-label="Procurar item do cardápio" className={`${campo} pl-9`} />
          </label>
          <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            {!achadas.length && <p className="text-sm text-tinta-suave">Nenhum item com esse nome.</p>}
            {secoes.map((s) => (
              <div key={s.linhas[0].linha}>
                {s.nome && <h3 className="mb-1 text-sm font-semibold text-tinta">{s.nome}</h3>}
                <ul className="divide-y divide-linha">
                  {s.linhas.map((l) => (
                    <li key={l.linha} className="py-2 text-sm leading-9 text-tinta-media">
                      {l.partes.map((p, i) => (
                        <span key={i}>
                          {visivel(p)}
                          {i < l.valores.length && (
                            <input
                              value={digitado(l)[i]}
                              inputMode="decimal"
                              maxLength={12}
                              aria-label={`Preço ${l.valores.length > 1 ? `${i + 1} ` : ""}de ${visivel(l.partes[0]).trim()}`}
                              onChange={(e) => setMexidos((m) => ({ ...m, [l.linha]: { texto: l.texto, valores: digitado(l).map((v, j) => (j === i ? limparDigitacao(e.target.value) : v)) } }))}
                              className={`mx-1 w-20 rounded-lg border bg-superficie px-2 py-1 text-[15px] leading-6 text-tinta ${digitado(l)[i] !== l.valores[i] ? "border-azul font-semibold" : "border-linha"}`}
                            />
                          )}
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Formulario>
      )}
    </section>
  );
}
