import { Suspense } from "react";
import { Formulario } from "@/components/formulario";
import { BotaoModal } from "@/components/modal";
import { Campo } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { dataHora, telefone } from "@/lib/formato";
import { gruposDeAviso, lerEquipe, MODELOS_GRUPO, type ModeloGrupo, type Pessoa } from "@/lib/grupos-cliente";
import { numeroPadraoSyn, numerosDaSyn } from "@/lib/ia-grupo-dono";
import { grupoLiberado, gruposDoCliente, lerGrupos, ondeResponde } from "@/lib/quem-responde";
import { QuemResponde } from "../ia/quem-responde";
import { inArray } from "drizzle-orm";
import { contatos } from "@/db/schema";
import { CriarGrupo, EscolherNumeroSyn } from "./criar";
import { acaoAdicionarPessoa, acaoApagarGrupo, acaoIaDoClienteNoGrupo, acaoNumeroPadraoSyn, acaoRemoverPessoa, acaoResponsavel, acaoTrocarNumeroIa } from "./acoes";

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
export async function PaginaGrupos({ id }: { id: string }) {
  const c = await clinicaDaRota(id);
  const banco = await db();
  const [equipe, grupos, padraoSyn, cfgIa, numerosSyn] = await Promise.all([lerEquipe(banco, id), gruposDeAviso(banco, id), numeroPadraoSyn(banco), lerGrupos(banco, id), numerosDaSyn(banco)]);
  const modelos = Object.entries(MODELOS_GRUPO) as [ModeloGrupo, (typeof MODELOS_GRUPO)[ModeloGrupo]][];
  const outros = grupos.filter((g) => !g.modelo);
  const criados = modelos.filter(([k]) => grupos.some((g) => g.modelo === k)).length;
  const onde = ondeResponde(cfgIa);
  // o contato de cada grupo (para abrir a conversa dele direto em Conversas)
  const contatoDoGrupo = new Map(
    grupos.length
      ? (await banco.select({ id: contatos.id, recursoId: contatos.recursoId }).from(contatos).where(inArray(contatos.recursoId, grupos.map((g) => g.id)))).map((x) => [x.recursoId!, x.id])
      : [],
  );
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
        <p className={onde === "so_grupos" ? "rounded-full bg-[#b4403a] px-3 py-0.5 font-bold text-white" : ""}>
          IA: <b>{textoIa}</b>
        </p>
        <nav className="flex flex-wrap gap-1.5 lg:ml-auto" aria-label="Partes da aba Grupos">
          {[
            ["#criar", "1. Grupos"],
            ["#quem", "2. Quem entra"],
            ["#ia", "3. IA nos grupos"],
          ].map(([h, t]) => (
            <a key={h} href={h} className="pilula px-3 text-sm">
              {t}
            </a>
          ))}
        </nav>
      </div>

      {/* 1. OS GRUPOS */}
      <section className="space-y-3">
        <Passo n={1} id="criar" titulo="Os grupos do cliente" sub="Clique num grupo para criar ou abrir." />
        {/* 10/12/2026: o número da SYN que responde como IA no grupo do dono, bem à vista */}
        <div className="cartao flex flex-wrap items-center gap-x-4 gap-y-2 border-[#6d5bd0] p-4 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-extrabold">🤖 Número da SYN que responde no grupo do dono</p>
            {numerosSyn.length ? (
              <p className="text-tinta-suave">
                É o contato da SYN que entra no grupo &quot;Fale com a IA&quot; e responde (com a IA da SYN ou com a IA deste cliente, no botão do grupo). Agora:{" "}
                <b className="text-tinta">{(numerosSyn.find((n) => n.instancia === grupos.find((g) => g.modelo === "ia")?.instancia) ?? padraoSyn)?.nome ?? "nenhum"}</b>.
              </p>
            ) : (
              <p className="font-bold text-falha">Nenhum número da SYN conectado ainda.</p>
            )}
          </div>
          {numerosSyn.length > 0 && !grupos.some((g) => g.modelo === "ia") && (
            <Formulario acao={acaoNumeroPadraoSyn.bind(null, id)} textoBotao="Usar este número" variante="secundario" semRascunho>
              <EscolherNumeroSyn numeros={numerosSyn} padrao={padraoSyn?.id ?? null} rotulo="Escolher o número" />
            </Formulario>
          )}
          <a href="/controle/numero" className="botao botao-secundario px-3 py-1.5 text-sm">
            {numerosSyn.length ? "Ver ou trocar o número (QR Code)" : "Conectar o número da SYN (QR Code)"}
          </a>
        </div>
        {!equipe.responsavel && <p className="rounded-xl bg-[#b4403a] px-3 py-2 text-sm font-bold text-white">Antes de criar: coloque o número do responsável no passo 2.</p>}
        <div className="grid gap-3 md:grid-cols-3">
          {modelos.map(([chave, m]) => {
            const existe = grupos.find((g) => g.modelo === chave);
            const pessoas = [...(equipe.responsavel ? [`👑 ${equipe.responsavel.nome || "Responsável"}`] : []), ...equipe[m.quem].map((p) => p.nome || telefone(p.numero))];
            return (
              <div key={chave} className={`cartao flex flex-col gap-3 p-4 ${existe ? "border-ok" : ""}`}>
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-contorno bg-superficie-2 text-2xl">{m.emoji}</span>
                  <div className="min-w-0">
                    <p className="font-extrabold leading-tight">{m.titulo}</p>
                    <p className="text-sm text-tinta-suave">{m.curto}</p>
                  </div>
                </div>
                <p className={`w-fit rounded-full px-2.5 py-0.5 text-xs font-bold ${existe ? "bg-ok text-white" : "bg-superficie-2 text-tinta-suave"}`}>
                  {existe ? `✓ Criado · ${existe.enviados} aviso(s)` : "Ainda não criado"}
                </p>
                <div className="mt-auto">
                  <BotaoModal
                    rotulo={existe ? "Abrir" : "Criar grupo"}
                    titulo={`${m.emoji} ${m.titulo}`}
                    className={`botao w-full ${existe ? "botao-secundario" : "botao-primario"}`}
                  >
                    <div className="space-y-4 text-sm">
                      <p className="text-tinta-suave">{m.explica}</p>
                      {existe ? (
                        <>
                          <div className="rounded-xl bg-ok/10 px-3 py-2">
                            <p className="font-bold">{existe.nome}</p>
                            <p className="text-xs text-tinta-suave">
                              {existe.enviados} aviso(s) do painel{existe.ultimo ? ` · último em ${dataHora(existe.ultimo)}` : ""} · criado em {dataHora(existe.criadoEm)}
                            </p>
                            <a href={contatoDoGrupo.get(existe.id) ? `/clinicas/${id}/conversas?lista=grupos&c=${contatoDoGrupo.get(existe.id)}` : `/clinicas/${id}/conversas?lista=grupos`} className="text-xs font-bold underline">
                              Ler a conversa do grupo (Conversas) →
                            </a>
                          </div>
                          {m.funcao === "ia_dono" && <NumeroDaIa clinicaId={id} grupoId={existe.id} atual={numerosSyn.find((n) => n.instancia === existe.instancia) ?? null} numeros={numerosSyn} iaCliente={existe.iaCliente} />}
                          <div className="border-t-2 border-dashed border-linha pt-3">
                            <p className="mb-2 text-xs text-tinta-suave">Apagar: o número da SYN tira todo mundo e sai do grupo, e ele some do painel. As mensagens antigas ficam guardadas. Depois dá para criar de novo.</p>
                            <Formulario
                              acao={acaoApagarGrupo.bind(null, id, existe.id)}
                              textoBotao="Apagar grupo"
                              textoEnviando="Apagando no WhatsApp…"
                              variante="perigo"
                              confirmar={`Apagar o grupo "${existe.nome}"? Todo mundo sai dele no WhatsApp.`}
                              semRascunho
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <CriarGrupo clinicaId={id} nomeCliente={c.nome} modelo={chave} pessoas={pessoas} numerosSyn={numerosSyn} padraoSyn={padraoSyn?.id ?? null} linkPessoas="#quem" />
                        </>
                      )}
                    </div>
                  </BotaoModal>
                </div>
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

      {/* as mensagens dos grupos ficam em Conversas, junto com as dos contatos (10/12/2026) */}
      <p id="mensagens" className="cartao scroll-mt-24 p-4 text-sm">
        💬 As mensagens dos grupos ficam em <b>Conversas → Grupos da SYN</b>, no mesmo jeito da conversa com os contatos, mostrando quem escreveu.{" "}
        <a href={`/clinicas/${id}/conversas?lista=grupos`} className="font-bold underline">
          Abrir Conversas →
        </a>
      </p>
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

/** No grupo "Fale com a IA" criado: qual número da SYN é a IA, quem responde agora e trocar o número. */
function NumeroDaIa({ clinicaId, grupoId, atual, numeros, iaCliente }: { clinicaId: string; grupoId: string; atual: { id: string; nome: string } | null; numeros: { id: string; nome: string; principal: boolean }[]; iaCliente: boolean }) {
  return (
    <div className="mt-2 space-y-2 rounded-xl border-2 border-contorno px-3 py-2 text-sm">
      <p>
        🤖 A IA responde pelo número: <b>{atual ? `${atual.nome} (SYN)` : "não achei (conecte em Operação → Controle)"}</b>
      </p>
      {/* 10/12/2026: botão próprio deste grupo, independente da IA do cliente no WhatsApp e do modo teste */}
      <div className={`rounded-xl px-3 py-2 ${iaCliente ? "bg-ok text-white" : "bg-superficie-2"}`}>
        <p className="font-bold">{iaCliente ? "✅ Respondendo com a IA DESTE CLIENTE" : "Respondendo com a IA da SYN"}</p>
        <p className={`text-xs ${iaCliente ? "" : "text-tinta-suave"}`}>
          {iaCliente
            ? "Usa o prompt e o comportamento da aba IA deste cliente (o que está escrito, mesmo sem publicar), mesmo com a IA dele desligada no WhatsApp. Agenda: só confere, não marca."
            : "Ligue para o dono testar aqui a IA dele, com o prompt e o comportamento da aba IA. Não muda nada no WhatsApp do cliente."}
        </p>
        <div className="mt-2">
          <Formulario
            acao={acaoIaDoClienteNoGrupo.bind(null, clinicaId, grupoId, !iaCliente)}
            textoBotao={iaCliente ? "Voltar para a IA da SYN" : "Responder com a IA deste cliente"}
            variante={iaCliente ? "secundario" : "primario"}
            semRascunho
          />
        </div>
      </div>
      {numeros.length > 1 && (
        <Formulario acao={acaoTrocarNumeroIa.bind(null, clinicaId, grupoId)} textoBotao="Trocar o número da IA" textoEnviando="Colocando no grupo…" variante="secundario" semRascunho>
          <EscolherNumeroSyn numeros={numeros.filter((n) => n.id !== atual?.id)} padrao={null} rotulo="Outro número da SYN (entra no grupo e passa a responder)" />
        </Formulario>
      )}
    </div>
  );
}
