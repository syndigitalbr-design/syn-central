import { ExternalLink, FileText, Type } from "lucide-react";
import { EditorCardapio } from "@/components/cardapio/editor";
import { EditorPrecos } from "@/components/precos/editor";
import { acaoPrecosAdmin, acaoPrecosCardapioAdmin } from "./precos-acoes";
import { EditorCatalogos } from "@/components/catalogos/editor";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { listarCardapios } from "@/lib/cardapio";
import { lerPrecos } from "@/lib/precos";
import { soCardapio, temExclusiva } from "@/lib/exclusivos";
import { catalogosLigados, listarCatalogos } from "@/lib/catalogos";
import { hojeDoCliente } from "@/lib/datas-especiais";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { BASE_MAX_CARACTERES, itensComArquivo, listarBase } from "@/lib/ia-contexto";
import { acaoAdicionarTexto, acaoEditarItem, acaoLigarCatalogos, acaoRemoverItem } from "./acoes";
import { Anexar } from "./anexar";

/** O PDF ou a imagem, aberto na própria tela (28/12/2026). Só carrega quando aparece. */
function VerArquivo({ id, item, arquivo }: { id: string; item: { id: string; nome: string; ativo: boolean; iaEnvia: boolean }; arquivo: { tipo: string; em: Date } }) {
  const endereco = `/api/clinicas/${id}/base/${item.id}?v=${arquivo.em.getTime()}`;
  return (
    <details className="mt-2 rounded-xl border-2 border-linha p-3" open={item.ativo && item.iaEnvia}>
      <summary className="cursor-pointer text-sm font-bold">Ver o arquivo</summary>
      <a href={endereco} target="_blank" rel="noreferrer" className="my-2 inline-flex items-center gap-1.5 text-sm font-bold underline">
        <ExternalLink aria-hidden className="size-4" /> Abrir em outra aba
      </a>
      {arquivo.tipo === "application/pdf" ? (
        <iframe key={endereco} src={endereco} title={item.nome} loading="lazy" className="h-[75vh] w-full rounded-lg border-2 border-linha" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- arquivo do banco, só com login
        <img key={endereco} src={endereco} alt={item.nome} loading="lazy" className="max-h-[75vh] rounded-lg border-2 border-linha" />
      )}
    </details>
  );
}

/**
 * Base de dados do cliente (24/11/2026): cardápio, catálogo de preços, nomes da equipe… A IA usa
 * tudo o que estiver marcado "Usar" para responder. Arquivos viram texto (a IA lê uma vez ao anexar).
 */
export default async function AbaBase({ params }: PageProps<"/clinicas/[id]/base">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const banco = await db();
  // com a tela Cardápio (Rock's e SYN), ele tem o lugar dele no topo e sai da lista de baixo
  const comCardapio = temExclusiva(c.nome, "cardapio");
  const cardapios = comCardapio ? await listarCardapios(banco, id) : [];
  const precos = comCardapio ? await lerPrecos(banco, id) : null;
  const todos = await listarBase(banco, id);
  const itens = todos.filter((i) => !cardapios.some((c) => c.id === i.id));
  const comArquivo = await itensComArquivo(banco, id);
  const [catalogos, ligados, hoje] = await Promise.all([listarCatalogos(banco, id), catalogosLigados(banco, id), hojeDoCliente(banco, id)]);
  const total = todos.filter((i) => i.ativo).reduce((t, i) => t + i.texto.length, 0);
  return (
    <div className="space-y-6">
      {comCardapio && (
        <Painel titulo="Cardápio" faixa="amarelo" descricao={`Só mandar o PDF ou a foto: a IA lê, responde pelos preços dele e manda o arquivo para quem pedir. É o mesmo que aparece no painel de ${c.nome}.`}>
          <EditorCardapio lista={cardapios} endereco={`/api/clinicas/${id}/cardapio`} />
        </Painel>
      )}
      {precos && (
        <Painel titulo="Preços e promoções" descricao={`Rodízio, adicionais, entrega, promoções e os preços do cardápio. É a mesma tela Preços do painel de ${c.nome}. O que for salvo aqui vale mais do que o prompt.`}>
          <EditorPrecos inicial={precos} cardapios={cardapios} salvar={acaoPrecosAdmin.bind(null, id)} salvarCardapio={acaoPrecosCardapioAdmin.bind(null, id)} />
        </Painel>
      )}
      <Painel
        titulo="Base de dados"
        faixa="verde"
        descricao={`O que a IA de ${c.nome} sabe sobre a empresa além do prompt: cardápio, tabela de preços, catálogo, nomes da equipe, endereço… Vai para a IA junto com cada mensagem (e no teste da aba IA).`}
      >
        <p className="text-sm text-tinta-suave">
          {itens.length ? `${itens.length} ${itens.length === 1 ? "item" : "itens"} · ` : ""}
          {total.toLocaleString("pt-BR")} de {BASE_MAX_CARACTERES.toLocaleString("pt-BR")} caracteres em uso
        </p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border-2 border-linha p-3">
            <p className="mb-2 flex items-center gap-1.5 font-extrabold">
              <FileText aria-hidden className="size-4" /> Anexar arquivo
            </p>
            <Anexar id={id} />
          </div>
          <div className="rounded-xl border-2 border-linha p-3">
            <p className="mb-2 flex items-center gap-1.5 font-extrabold">
              <Type aria-hidden className="size-4" /> Escrever
            </p>
            <Formulario acao={acaoAdicionarTexto.bind(null, id)} textoBotao="Adicionar" className="space-y-3">
              <Campo rotulo="Nome" name="nome" required maxLength={120} placeholder="ex.: Equipe e horários" />
              <AreaTexto rotulo="Conteúdo" name="texto" required rows={5} placeholder="Dra. Ana: segunda a sexta, 8h às 17h…" />
            </Formulario>
          </div>
        </div>
      </Painel>

      {/* cliente que só usa Cardápio (Rock's): os Catálogos só aparecem se já tiver algum */}
      {(!soCardapio(c.nome) || catalogos.length > 0) && (
        <Painel
          titulo="Catálogos"
          descricao={`Os catálogos que a IA manda, em PDF ou link, com vencimento. É a mesma lista que o cliente vê na tela Catálogos do painel dele. Depois de vencer, o PDF ou o link é apagado sozinho.${comCardapio ? " O cardápio não vai aqui: use o quadro Cardápio, no topo." : ""}`}
        >
          <Formulario key={String(ligados)} acao={acaoLigarCatalogos.bind(null, id, !ligados)} textoBotao={ligados ? "Esconder do painel do cliente" : "Mostrar no painel do cliente"} variante={ligados ? "discreto" : "secundario"} className="mb-4 space-y-2" semRascunho>
            <p className="text-sm text-tinta-suave">{ligados ? "O cliente vê a tela Catálogos e pode trocar sozinho." : "O cliente ainda não vê a tela Catálogos."}</p>
          </Formulario>
          <EditorCatalogos lista={catalogos} hoje={hoje} endereco={`/api/clinicas/${id}/catalogos`} />
        </Painel>
      )}

      {itens.length > 0 && (
        <Painel titulo="O que a IA sabe" descricao="Corrija o texto à vontade. Desmarque “Usar” para a IA ignorar um item sem apagar.">
          <ul className="space-y-3">
            {itens.map((i) => (
              <li key={i.id} className={`rounded-xl border-2 p-3 ${i.ativo ? "border-linha" : "border-dashed border-linha opacity-70"}`}>
                <p className="mb-2 text-xs text-tinta-suave">
                  {i.origem === "arquivo" ? `Arquivo${i.arquivoBytes ? ` (${Math.ceil(i.arquivoBytes / 1024)} KB)` : ""}, lido pela IA` : "Escrito no painel"} ·{" "}
                  {i.criadoEm.toLocaleDateString("pt-BR")} · {i.texto.length.toLocaleString("pt-BR")} caracteres
                </p>
                <Formulario
                  key={i.atualizadoEm.toISOString()}
                  acao={acaoEditarItem.bind(null, id, i.id)}
                  textoBotao="Salvar"
                  variante="secundario"
                  className="space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      name="nome"
                      defaultValue={i.nome}
                      required
                      maxLength={120}
                      aria-label="Nome"
                      className="min-w-0 flex-1 rounded-lg border-2 border-contorno bg-superficie px-2 py-1 font-bold"
                    />
                    <label className="flex items-center gap-1.5 text-sm font-bold">
                      <input type="checkbox" name="ativo" defaultChecked={i.ativo} className="size-4 accent-[var(--acao)]" /> Usar
                    </label>
                    {comArquivo.has(i.id) && (
                      <label className="flex items-center gap-1.5 text-sm font-bold" title="Quando o contato pedir, a IA manda este arquivo (o PDF ou a imagem original) no WhatsApp.">
                        <input type="hidden" name="temArquivo" value="1" />
                        <input type="checkbox" name="iaEnvia" defaultChecked={i.iaEnvia} className="size-4 accent-[var(--acao)]" /> A IA pode mandar o arquivo
                      </label>
                    )}
                  </div>
                  <textarea
                    name="texto"
                    defaultValue={i.texto}
                    rows={6}
                    aria-label={`Conteúdo de ${i.nome}`}
                    className="max-h-96 w-full rounded-xl border-2 border-contorno bg-superficie p-2 font-mono text-sm"
                  />
                </Formulario>
                {comArquivo.has(i.id) && <VerArquivo id={id} item={i} arquivo={comArquivo.get(i.id)!} />}
                {i.origem === "arquivo" && (
                  <details className="mt-2 rounded-xl border-2 border-linha p-3">
                    <summary className="cursor-pointer text-sm font-bold">Trocar arquivo</summary>
                    <p className="my-2 text-sm text-tinta-suave">
                      Mudou o cardápio ou os preços? Mande o arquivo novo aqui. A IA lê, troca o texto acima e passa a mandar o novo. O antigo sai.
                    </p>
                    <Anexar id={id} trocar={i.id} />
                  </details>
                )}
                <div className="mt-2">
                  <Formulario
                    acao={acaoRemoverItem.bind(null, id, i.id)}
                    textoBotao="Remover"
                    textoEnviando="Removendo…"
                    variante="discreto"
                    confirmar={`Remover “${i.nome}” da base de dados? A IA deixa de saber isso.`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Painel>
      )}
    </div>
  );
}
