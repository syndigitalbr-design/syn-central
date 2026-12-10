import { Suspense } from "react";
import { Formulario } from "@/components/formulario";
import { Campo } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { dataHora, telefone } from "@/lib/formato";
import { gruposDeAviso, lerEquipe, MODELOS_GRUPO, type ModeloGrupo, type Pessoa } from "@/lib/grupos-cliente";
import { numeroPadraoSyn, numerosDaSyn } from "@/lib/ia-grupo-dono";
import { grupoLiberado, gruposDoCliente, lerGrupos, ondeResponde } from "@/lib/quem-responde";
import { QuemResponde } from "../ia/quem-responde";
import { ConversaDosGrupos } from "./mensagens";
import { acaoAdicionarPessoa, acaoCriarGrupoModelo, acaoRemoverPessoa, acaoResponsavel, acaoTrocarNumeroIa } from "./acoes";

const Passo = ({ n, titulo, sub, id }: { n: number; titulo: string; sub: string; id: string }) => (
  <div id={id} className="flex scroll-mt-24 items-start gap-3">
    <span className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno bg-acao font-titulo text-lg font-extrabold text-[#211d3a]">{n}</span>
    <div>
      <h2 className="font-titulo text-xl font-extrabold">{titulo}</h2>
      <p className="text-sm text-tinta-suave">{sub}</p>
    </div>
  </div>
);

/**
 * Cliente → GRUPOS (10/12/2026, tudo num lugar só). Ver lib/grupos-cliente.ts e lib/quem-responde.ts.
 */
export async function PaginaGrupos({ id, grupoId }: { id: string; grupoId?: string }) {
  const c = await clinicaDaRota(id);
  const banco = await db();
  const [equipe, grupos, padraoSyn, cfgIa, numerosSyn] = await Promise.all([lerEquipe(banco, id), gruposDeAviso(banco, id), numeroPadraoSyn(banco), lerGrupos(banco, id), numerosDaSyn(banco)]);
  const modelos = Object.entries(MODELOS_GRUPO) as [ModeloGrupo, (typeof MODELOS_GRUPO)[ModeloGrupo]][];
  const outros = grupos.filter((g) => !g.modelo);
  const criados = modelos.filter(([k]) => grupos.some((g) => g.modelo === k)).length;
  const onde = ondeResponde(cfgIa);
  const textoIa = onde === "privado" ? "não responde em grupo" : onde === "privado_grupos" ? "responde no privado e nos grupos marcados" : "MODO TESTE: responde só nos grupos marcados";

  return (
    <div className="space-y-8">
      {/* resumo e atalhos (mesma página, só rola até a parte) */}
      <div className="cartao flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm">
        <p>
          <b>{criados}</b> de {modelos.length} grupos padrão criados
        </p>
        <p>
          <b>{(equipe.responsavel ? 1 : 0) + equipe.observadores.length + equipe.vendedores.length}</b> pessoas cadastradas
        </p>
        <p className={onde === "so_grupos" ? "font-bold text-[#b4403a]" : ""}>
          IA: <b>{textoIa}</b>
        </p>
        <nav className="flex flex-wrap gap-1.5 lg:ml-auto" aria-label="Partes da aba Grupos">
          {[
            ["#criar", "1. Grupos"],
            ["#quem", "2. Quem entra"],
            ["#ia", "3. IA nos grupos"],
            ["#mensagens", "4. Mensagens"],
          ].map(([h, t]) => (
            <a key={h} href={h} className="pilula px-3 text-sm">
              {t}
            </a>
          ))}
        </nav>
      </div>

      {/* 1. OS GRUPOS */}
      <section className="space-y-3">
        <Passo n={1} id="criar" titulo="Os grupos do cliente" sub={`Cada grupo nasce sempre igual (nome, descrição e o que recebe), já com as pessoas do passo 2. 5 segundos depois de criar, chega "Grupo criado!" lá dentro.`} />
        {!equipe.responsavel && <p className="rounded-xl border-2 border-[#b4403a] bg-[#b4403a]/10 px-3 py-2 text-sm font-bold text-[#8f2f2a]">Antes de criar: coloque o número do responsável no passo 2.</p>}
        <div className="grid gap-3 md:grid-cols-3">
          {modelos.map(([chave, m]) => {
            const existe = grupos.find((g) => g.modelo === chave);
            const entram = (equipe.responsavel ? 1 : 0) + equipe[m.quem].length;
            return (
              <div key={chave} className={`cartao flex flex-col p-4 ${existe ? "border-ok" : ""}`}>
                <p className="text-lg font-extrabold">
                  {m.emoji} {m.titulo}
                </p>
                <p className="mt-1 flex-1 text-sm text-tinta-suave">{m.explica}</p>
                {existe ? (
                  <div className="mt-3 rounded-xl bg-ok/10 px-3 py-2 text-sm">
                    <p className="font-bold text-ok">✅ Criado: {existe.nome}</p>
                    <p className="text-xs text-tinta-suave">
                      {existe.enviados} mensagens{existe.ultimo ? ` · última em ${dataHora(existe.ultimo)}` : ""}
                    </p>
                    <a href={`/clinicas/${id}/grupos?g=${existe.id}#mensagens`} className="text-xs font-bold underline">
                      Ver mensagens ↓
                    </a>
                  </div>
                ) : null}
                {existe && m.funcao === "ia_dono" && (
                  <NumeroDaIa clinicaId={id} grupoId={existe.id} atual={numerosSyn.find((n) => n.instancia === existe.instancia) ?? null} numeros={numerosSyn} teste={onde === "so_grupos"} />
                )}
                {!existe && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs">
                      Vai entrar: o responsável
                      {m.quem === "vendedores"
                        ? ` + ${equipe.vendedores.length} vendedor(es) + ${numerosSyn.length ? "o número da SYN escolhido abaixo (é a IA)" : "o número da SYN (nenhum conectado!)"}`
                        : ` + ${equipe.observadores.length} pessoa(s) que acompanham + o número da SYN`}
                    </p>
                    <Formulario
                      acao={acaoCriarGrupoModelo.bind(null, id, chave)}
                      textoBotao={`Criar "${m.titulo}"`}
                      textoEnviando="Criando no WhatsApp…"
                      confirmar={`Criar o grupo "${m.nome(c.nome)}" no WhatsApp com ${entram} pessoa(s)?`}
                      semRascunho
                    >
                      {m.funcao === "ia_dono" && numerosSyn.length > 0 && <EscolherNumeroSyn numeros={numerosSyn} padrao={padraoSyn?.id ?? null} rotulo="🤖 Número da SYN que vai ser a IA (cria o grupo e responde)" />}
                    </Formulario>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {outros.length > 0 && (
          <p className="text-sm text-tinta-suave">
            Outros grupos deste cliente (ligados pelo Controle): {outros.map((g) => g.nome).join(", ")}.
          </p>
        )}
      </section>

      {/* 2. QUEM ENTRA */}
      <section className="space-y-3">
        <Passo n={2} id="quem" titulo="Quem entra nos grupos" sub="Quem você coloca aqui entra na hora nos grupos que já existem e nos que forem criados." />
        <div className="cartao grid gap-4 p-4 lg:grid-cols-3">
          <div>
            <h3 className="mb-2 font-extrabold">👑 Responsável (entra em todos e vira administrador)</h3>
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
            vazio="Ninguém ainda. Recepção, sócios… entram nos grupos de agenda e de alertas."
            pessoas={equipe.observadores}
            exemplo="Ex.: Recepção"
          />
          <ListaPessoas
            clinicaId={id}
            lista="vendedores"
            titulo={`🧑‍💼 Vendedores da SYN (${equipe.vendedores.length})`}
            vazio="Ninguém ainda. Entram no grupo Fale com a IA; quando eles escrevem lá, a IA fica quieta."
            pessoas={equipe.vendedores}
            exemplo="Ex.: Breno (SYN)"
          />
        </div>
        <p className="text-xs text-tinta-suave">Tirar alguém daqui não tira do grupo no WhatsApp: para isso, tire pelo celular.</p>
      </section>

      {/* 3. A IA NOS GRUPOS */}
      <section className="space-y-3">
        <Passo n={3} id="ia" titulo="A IA responde nos grupos?" sub={`O padrão é não responder em grupo. Para testar a IA só num grupo, escolha "Só em grupos (teste)" e ligue o grupo.`} />
        <Suspense fallback={<p className="animate-pulse text-sm text-tinta-suave">Buscando os grupos do WhatsApp…</p>}>
          <IaNosGrupos clinicaId={id} />
        </Suspense>
      </section>

      {/* 4. MENSAGENS */}
      <section className="space-y-3">
        <Passo n={4} id="mensagens" titulo="Mensagens dos grupos" sub="A conversa de cada grupo: o que as pessoas escrevem, o que a IA responde e os avisos do painel." />
        <div className="lg:h-[34rem]">
          <ConversaDosGrupos clinicaId={id} grupoId={grupoId} />
        </div>
      </section>
    </div>
  );
}

/** Passo 3: onde a IA responde e em quais grupos (os grupos vêm do WhatsApp, por isso carrega à parte). */
async function IaNosGrupos({ clinicaId }: { clinicaId: string }) {
  const banco = await db();
  const [cfg, grupos] = await Promise.all([lerGrupos(banco, clinicaId), gruposDoCliente(banco, clinicaId)]);
  return (
    <QuemResponde
      clinicaId={clinicaId}
      parte="grupos"
      onde={ondeResponde(cfg)}
      grupos={grupos.map((g) => ({ ...g, ligado: grupoLiberado(cfg, g.id) }))}
      pessoais={[]}
      contatos={[]}
    />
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

function EscolherNumeroSyn({ numeros, padrao, rotulo }: { numeros: { id: string; nome: string; principal: boolean }[]; padrao: string | null; rotulo: string }) {
  return (
    <label className="block text-sm font-bold">
      {rotulo}
      <select name="numeroSyn" defaultValue={padrao ?? numeros[0]?.id} className="mt-1 w-full rounded-lg border-2 border-contorno bg-superficie px-2 py-1.5 font-normal">
        {numeros.map((n) => (
          <option key={n.id} value={n.id}>
            {n.nome}
            {n.principal ? " (principal)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

/** No grupo "Fale com a IA" criado: qual número da SYN é a IA, quem responde agora e trocar o número. */
function NumeroDaIa({ clinicaId, grupoId, atual, numeros, teste }: { clinicaId: string; grupoId: string; atual: { id: string; nome: string } | null; numeros: { id: string; nome: string; principal: boolean }[]; teste: boolean }) {
  return (
    <div className="mt-2 space-y-2 rounded-xl border-2 border-contorno px-3 py-2 text-sm">
      <p>
        🤖 A IA responde pelo número: <b>{atual ? `${atual.nome} (SYN)` : "não achei (conecte em Operação → Controle)"}</b>
      </p>
      <p className={`text-xs ${teste ? "font-bold text-[#b4403a]" : "text-tinta-suave"}`}>
        {teste ? "🧪 Modo teste ligado: aqui responde a IA DO CLIENTE, com o prompt publicado dele." : "Agora responde a IA da SYN. Para o dono testar a IA dele aqui, escolha \"Só em grupos (teste)\" no passo 3."}
      </p>
      {numeros.length > 1 && (
        <Formulario acao={acaoTrocarNumeroIa.bind(null, clinicaId, grupoId)} textoBotao="Trocar o número da IA" textoEnviando="Colocando no grupo…" variante="secundario" semRascunho>
          <EscolherNumeroSyn numeros={numeros.filter((n) => n.id !== atual?.id)} padrao={null} rotulo="Outro número da SYN (entra no grupo e passa a responder)" />
        </Formulario>
      )}
    </div>
  );
}
