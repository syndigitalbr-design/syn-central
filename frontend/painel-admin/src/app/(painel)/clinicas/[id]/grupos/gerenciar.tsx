import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { dataHora, telefone } from "@/lib/formato";
import { gruposDeAviso, lerEquipe, MODELOS_GRUPO, type ModeloGrupo, type Pessoa } from "@/lib/grupos-cliente";
import { numeroPadraoSyn } from "@/lib/ia-grupo-dono";
import { acaoAdicionarPessoa, acaoCriarGrupoModelo, acaoRemoverPessoa, acaoResponsavel } from "./acoes";

/**
 * Cliente → Conversas → CONFIGURAR GRUPOS (09/12/2026, pedido do Matheus; primeiro foi uma aba, depois foi para Conversas): quais e quantos grupos de aviso o cliente tem,
 * quem entra neles (o responsável, que vira administrador, e quem acompanha) e os modelos padrão
 * para criar com um clique. Ver lib/grupos-cliente.ts.
 */
export async function GerenciarGrupos({ id }: { id: string }) {
  const c = await clinicaDaRota(id);
  const banco = await db();
  const [equipe, grupos, padraoSyn] = await Promise.all([lerEquipe(banco, id), gruposDeAviso(banco, id), numeroPadraoSyn(banco)]);
  const modelos = Object.entries(MODELOS_GRUPO) as [ModeloGrupo, (typeof MODELOS_GRUPO)[ModeloGrupo]][];
  const totalAvisos = grupos.reduce((s, g) => s + g.enviados, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="cartao p-4">
          <p className="text-xs font-bold uppercase text-tinta-suave">Grupos de aviso</p>
          <p className="text-3xl font-extrabold">{grupos.length}</p>
        </div>
        <div className="cartao p-4">
          <p className="text-xs font-bold uppercase text-tinta-suave">Pessoas nos grupos</p>
          <p className="text-3xl font-extrabold">{(equipe.responsavel ? 1 : 0) + equipe.observadores.length + equipe.vendedores.length}</p>
        </div>
        <div className="cartao p-4">
          <p className="text-xs font-bold uppercase text-tinta-suave">Avisos enviados</p>
          <p className="text-3xl font-extrabold">{totalAvisos}</p>
          {grupos.length > 0 && (
            <Link href={`/clinicas/${id}/conversas?visao=grupos`} className="text-sm font-bold underline">
              Ver a conversa dos grupos →
            </Link>
          )}
        </div>
      </div>

      <Painel titulo="Quem entra nos grupos" faixa="amarelo" descricao={`Todo grupo de ${c.nome} criado aqui já nasce com estas pessoas. O responsável entra em todos e vira administrador.`}>
        <div className="grid gap-4 p-4 lg:grid-cols-3">
          <div>
            <h3 className="mb-2 font-extrabold">👑 Responsável do cliente</h3>
            {equipe.responsavel ? (
              <p className="mb-3 rounded-lg border-2 border-contorno bg-superficie-2 px-3 py-2 text-sm">
                <b>{equipe.responsavel.nome || "Responsável"}</b> · {telefone(equipe.responsavel.numero)}
              </p>
            ) : (
              <p className="mb-3 text-sm font-semibold text-falha">Falta o número do responsável. Sem ele não dá para criar grupo.</p>
            )}
            <Formulario acao={acaoResponsavel.bind(null, id)} textoBotao={equipe.responsavel ? "Trocar responsável" : "Salvar responsável"} variante="secundario">
              <div className="grid gap-2 sm:grid-cols-2">
                <Campo rotulo="Nome" name="nome" defaultValue={equipe.responsavel?.nome ?? ""} placeholder="Ex.: Dra. Ana" />
                <Campo rotulo="WhatsApp (com DDD)" name="numero" defaultValue={equipe.responsavel ? telefone(equipe.responsavel.numero) : ""} placeholder="(11) 99999-0000" required />
              </div>
            </Formulario>
          </div>
          <ListaPessoas
            clinicaId={id}
            lista="observadores"
            titulo={`👀 Quem acompanha os avisos (${equipe.observadores.length})`}
            vazio="Ninguém ainda. Coloque quantas pessoas quiser (recepção, sócios). Entram nos grupos de agenda e de alertas."
            pessoas={equipe.observadores}
            exemplo="Ex.: Recepção"
          />
          <ListaPessoas
            clinicaId={id}
            lista="vendedores"
            titulo={`🧑‍💼 Vendedores da SYN neste cliente (${equipe.vendedores.length})`}
            vazio="Ninguém ainda. Os vendedores escolhidos entram no grupo Fale com a IA. Quando eles escrevem lá, a IA fica quieta."
            pessoas={equipe.vendedores}
            exemplo="Ex.: Breno (SYN)"
          />
        </div>
        <p className="border-t-2 border-dashed border-linha px-4 py-2 text-xs text-tinta-suave">
          Mudar esta lista vale para os próximos grupos. Em grupo que já existe, adicione ou tire a pessoa pelo celular.
        </p>
      </Painel>

      <Painel titulo="Criar grupo (modelos padrão)" faixa="verde" descricao="Cada modelo cria o grupo sempre do mesmo jeito: mesmo nome, mesma descrição e só o que é dele. Criado pelo número da SYN.">
        <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
          {modelos.map(([chave, m]) => {
            const existe = grupos.find((g) => g.modelo === chave);
            return (
              <div key={chave} className="rounded-xl border-2 border-contorno p-4">
                <p className="text-lg font-extrabold">
                  {m.emoji} {m.titulo}
                </p>
                <p className="mt-1 text-sm text-tinta-suave">{m.explica}</p>
                <p className="mt-2 text-xs">
                  Nome do grupo: <b>{m.nome(c.nome)}</b>
                </p>
                <p className="text-xs">
                  Entram: o responsável{m.quem === "vendedores" ? ` + ${equipe.vendedores.length} vendedor(es) + ${padraoSyn ? `${padraoSyn.nome} (número padrão da SYN, cria o grupo)` : "o número padrão da SYN (nenhum conectado!)"}` : ` + ${equipe.observadores.length} pessoa(s) que acompanham + o número da SYN (cria o grupo)`}
                </p>
                <div className="mt-3">
                  {existe ? (
                    <p className="text-sm font-bold text-ok">✅ Já criado ({existe.enviados} avisos enviados)</p>
                  ) : (
                    <Formulario
                      acao={acaoCriarGrupoModelo.bind(null, id, chave)}
                      textoBotao={`Criar grupo "${m.titulo}"`}
                      textoEnviando="Criando no WhatsApp…"
                      confirmar={`Criar o grupo "${m.nome(c.nome)}" no WhatsApp com ${(equipe.responsavel ? 1 : 0) + equipe[m.quem].length} pessoa(s)?`}
                      semRascunho
                    />
                  )}
                </div>
              </div>
            );
          })}
          <div className="rounded-xl border-2 border-dashed border-contorno p-4 text-sm text-tinta-suave">Outros modelos de grupo entram aqui depois.</div>
        </div>
      </Painel>

      <Painel titulo={`Grupos de ${c.nome} (${grupos.length})`} descricao="Todos os grupos de aviso deste cliente, os criados aqui e os ligados em Operação → Controle.">
        {grupos.length === 0 ? (
          <p className="p-4 text-sm text-tinta-suave">Nenhum grupo ainda. Crie o primeiro acima.</p>
        ) : (
          <ul className="divide-y-2 divide-dashed divide-linha">
            {grupos.map((g) => (
              <li key={g.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-extrabold">
                    {g.nome} {g.modelo && <span className="pilula ml-1 text-xs">{MODELOS_GRUPO[g.modelo].titulo}</span>}
                  </p>
                  <p className="text-sm text-tinta-suave">Recebe: {g.avisos.length ? g.avisos.join(", ") : "nenhum aviso ligado"}</p>
                  <p className="text-xs text-tinta-suave">
                    {g.enviados} avisos enviados{g.ultimo ? ` · último em ${dataHora(g.ultimo)}` : ""} · criado em {dataHora(g.criadoEm)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/clinicas/${id}/conversas?visao=grupos&g=${g.id}`} className="botao botao-secundario text-sm">
                    Ver avisos
                  </Link>
                  <Link href="/controle/grupos" className="botao botao-discreto text-sm">
                    Ajustar avisos
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Painel>
    </div>
  );
}

function ListaPessoas({ clinicaId, lista, titulo, vazio, pessoas, exemplo }: { clinicaId: string; lista: "observadores" | "vendedores"; titulo: string; vazio: string; pessoas: Pessoa[]; exemplo: string }) {
  return (
    <div>
      <h3 className="mb-2 font-extrabold">{titulo}</h3>
      {pessoas.length === 0 ? (
        <p className="mb-3 text-sm text-tinta-suave">{vazio}</p>
      ) : (
        <ul className="mb-3 space-y-1.5">
          {pessoas.map((o) => (
            <li key={o.numero} className="flex items-center justify-between gap-2 rounded-lg border-2 border-contorno px-3 py-1.5 text-sm">
              <span>
                <b>{o.nome || "Sem nome"}</b> · {telefone(o.numero)}
              </span>
              <Formulario acao={acaoRemoverPessoa.bind(null, clinicaId, lista, o.numero)} textoBotao="Tirar" variante="discreto" semRascunho />
            </li>
          ))}
        </ul>
      )}
      <Formulario acao={acaoAdicionarPessoa.bind(null, clinicaId, lista)} textoBotao="Adicionar" variante="secundario">
        <div className="grid gap-2 sm:grid-cols-2">
          <Campo rotulo="Nome" name="nome" placeholder={exemplo} />
          <Campo rotulo="WhatsApp (com DDD)" name="numero" placeholder="(11) 99999-0000" required />
        </div>
      </Formulario>
    </div>
  );
}
