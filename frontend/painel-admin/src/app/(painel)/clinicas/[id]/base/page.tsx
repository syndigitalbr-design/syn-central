import { FileText, Type } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { BASE_MAX_CARACTERES, itensComArquivo, listarBase } from "@/lib/ia-contexto";
import { acaoAdicionarTexto, acaoEditarItem, acaoRemoverItem } from "./acoes";
import { Anexar } from "./anexar";

/**
 * Base de dados do cliente (24/11/2026): cardápio, catálogo de preços, nomes da equipe… A IA usa
 * tudo o que estiver marcado "Usar" para responder. Arquivos viram texto (a IA lê uma vez ao anexar).
 */
export default async function AbaBase({ params }: PageProps<"/clinicas/[id]/base">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const banco = await db();
  const itens = await listarBase(banco, id);
  const comArquivo = await itensComArquivo(banco, id);
  const total = itens.filter((i) => i.ativo).reduce((t, i) => t + i.texto.length, 0);
  return (
    <div className="space-y-6">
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
