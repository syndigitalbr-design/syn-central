import { Formulario } from "@/components/formulario";
import { BotaoModal } from "@/components/modal";
import { Campo } from "@/components/ui";
import { db } from "@/db";
import type { ContatoDaLista } from "@/lib/conversas";
import { telefone } from "@/lib/formato";
import { gruposDeAviso, lerEquipe, MODELOS_GRUPO, type Pessoa } from "@/lib/grupos-cliente";
import { numeroPadraoSyn, numerosDaSyn } from "@/lib/ia-grupo-dono";
import { grupoLiberado, lerGrupos } from "@/lib/quem-responde";
import { EscolherNumeroSyn } from "../grupos/criar";
import {
  acaoAdicionarPessoa,
  acaoApagarGrupo,
  acaoDesligarSoGrupos,
  acaoIaDoGrupoSyn,
  acaoIaGrupoCliente,
  acaoNumeroPadraoSyn,
  acaoRemoverPessoa,
  acaoResponsavel,
  acaoTrocarNumeroIa,
} from "../grupos/acoes";

/**
 * Conversas → Grupos (10/12/2026, pedido do Matheus: "tudo num lugar só, eu controlo TUDO").
 * Cada grupo tem UM controle da IA, no topo da conversa dele, e só ele decide:
 *  - grupo "Fale com a IA" (da SYN): Desligada / IA da SYN / IA deste cliente;
 *  - grupo do WhatsApp do cliente: Ligada / Desligada, só neste grupo (o privado não muda);
 *  - grupos de aviso: a IA não conversa neles.
 * Grupo novo começa com a IA DESLIGADA.
 */
export async function ControleDoGrupo({ clinicaId, contato }: { clinicaId: string; contato: ContatoDaLista }) {
  const banco = await db();
  if (contato.recursoId) {
    const grupos = await gruposDeAviso(banco, clinicaId);
    const g = grupos.find((x) => x.id === contato.recursoId);
    if (!g) return null;
    const apagar = (
      <BotaoModal rotulo="Apagar grupo" titulo={`Apagar "${g.nome}"`} className="botao botao-secundario px-3 py-1 text-xs">
        <div className="space-y-3 text-sm">
          <p className="text-tinta-suave">O número que criou o grupo tira todo mundo e sai dele, e ele some do painel. As mensagens antigas ficam guardadas. Depois dá para criar de novo em + Adicionar grupo.</p>
          <Formulario acao={acaoApagarGrupo.bind(null, clinicaId, g.id)} textoBotao="Apagar grupo" textoEnviando="Apagando no WhatsApp…" variante="perigo" confirmar={`Apagar o grupo "${g.nome}"? Todo mundo sai dele no WhatsApp.`} semRascunho />
        </div>
      </BotaoModal>
    );
    if (g.ia === null) {
      return (
        <Faixa cor="neutra">
          <p className="min-w-0 flex-1 basis-60">
            📣 Grupo de avisos: o painel manda os avisos aqui. <b>A IA não conversa neste grupo.</b>
          </p>
          {apagar}
        </Faixa>
      );
    }
    const numeros = await numerosDaSyn(banco);
    const atual = numeros.find((n) => n.instancia === g.instancia) ?? null;
    const FRASES = {
      desligada: "🔕 IA DESLIGADA neste grupo: ninguém responde aqui.",
      syn: "🤖 Responde a IA da SYN (o prompt da SYN, de vendas).",
      cliente: "🧪 Responde a IA DESTE CLIENTE: o prompt e o comportamento da aba IA (mesmo sem publicar e mesmo com a IA dele desligada no WhatsApp). Agenda: só confere, não marca.",
    } as const;
    return (
      <Faixa cor={g.ia === "desligada" ? "neutra" : "ligada"}>
        <div className="min-w-0 flex-1 basis-72 space-y-1">
          <p className="font-bold">{FRASES[g.ia]}</p>
          <p className="text-xs opacity-80">
            Só este grupo. Os pacientes no privado do cliente nunca são respondidos por aqui. Número da SYN que responde: <b>{atual ? atual.nome : "não achei (conecte em Operação → Controle)"}</b>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quem responde neste grupo">
          {(
            [
              ["desligada", "Desligada"],
              ["syn", "IA da SYN"],
              ["cliente", "IA deste cliente"],
            ] as const
          ).map(([modo, rotulo]) =>
            g.ia === modo ? (
              <span key={modo} className="rounded-full border-2 border-contorno bg-acao px-3 py-1 text-xs font-extrabold text-[#211d3a]">
                ✓ {rotulo}
              </span>
            ) : (
              <Formulario key={modo} acao={acaoIaDoGrupoSyn.bind(null, clinicaId, g.id, modo)} textoBotao={rotulo} variante="secundario" semRascunho />
            ),
          )}
          {numeros.length > 1 && (
            <BotaoModal rotulo="Trocar número" titulo="Trocar o número da SYN neste grupo" className="botao botao-secundario px-3 py-1 text-xs">
              <Formulario acao={acaoTrocarNumeroIa.bind(null, clinicaId, g.id)} textoBotao="Trocar o número da IA" textoEnviando="Colocando no grupo…" semRascunho>
                <EscolherNumeroSyn numeros={numeros.filter((n) => n.id !== atual?.id)} padrao={null} rotulo="Outro número da SYN (entra no grupo e passa a responder)" />
              </Formulario>
            </BotaoModal>
          )}
          {apagar}
        </div>
      </Faixa>
    );
  }

  // grupo do WhatsApp do próprio cliente (o número dele está no grupo)
  if (!contato.telefone.endsWith("@g.us")) return null;
  const cfg = await lerGrupos(banco, clinicaId);
  const ligada = grupoLiberado(cfg, contato.telefone);
  return (
    <Faixa cor={ligada ? "ligada" : "neutra"}>
      <div className="min-w-0 flex-1 basis-72 space-y-1">
        <p className="font-bold">{ligada ? "✅ IA LIGADA neste grupo: a IA do cliente responde aqui." : "🔕 IA DESLIGADA neste grupo: ninguém responde aqui."}</p>
        <p className="text-xs opacity-80">Só este grupo, pelo número do cliente, com o prompt da aba IA. Ligar aqui não liga o privado nem outros grupos.</p>
      </div>
      <Formulario
        acao={acaoIaGrupoCliente.bind(null, clinicaId, contato.telefone, !ligada)}
        textoBotao={ligada ? "Desligar a IA neste grupo" : "Ligar a IA neste grupo"}
        variante={ligada ? "secundario" : "primario"}
        confirmar={ligada ? undefined : "Ligar a IA só neste grupo? Ela passa a responder aqui com o prompt do cliente. O privado não muda."}
        semRascunho
      />
    </Faixa>
  );
}

function Faixa({ cor, children }: { cor: "ligada" | "neutra"; children: React.ReactNode }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-contorno px-3 py-2 text-sm ${cor === "ligada" ? "bg-ok text-white" : "bg-superficie-2"}`}>
      {children}
    </div>
  );
}

/**
 * Ao lado de "+ Adicionar grupo": quem entra nos grupos (responsável, quem acompanha, vendedores) e o
 * número da SYN dos próximos grupos "Fale com a IA". Mais o aviso do modo teste antigo, se estiver ligado.
 */
export async function AjustesDosGrupos({ clinicaId }: { clinicaId: string }) {
  const banco = await db();
  const [equipe, cfg, numeros, padrao] = await Promise.all([lerEquipe(banco, clinicaId), lerGrupos(banco, clinicaId), numerosDaSyn(banco), numeroPadraoSyn(banco)]);
  const pessoas = (equipe.responsavel ? 1 : 0) + equipe.observadores.length + equipe.vendedores.length;
  return (
    <>
      <BotaoModal rotulo={`👥 Quem entra (${pessoas})`} titulo="Quem entra nos grupos deste cliente" className="botao botao-secundario px-3.5 py-1.5 text-sm">
        <div className="space-y-5 text-sm">
          <p className="text-tinta-suave">Quem você coloca aqui entra na hora nos grupos que já existem e nos que forem criados. Tirar alguém daqui não tira do grupo no WhatsApp: para isso, tire pelo celular.</p>
          <div>
            <h3 className="mb-2 font-extrabold">👑 Responsável (entra em todos e vira administrador)</h3>
            {equipe.responsavel ? (
              <p className="mb-3 rounded-lg border-2 border-contorno bg-superficie-2 px-3 py-2">
                <b>{equipe.responsavel.nome || "Responsável"}</b> · {telefone(equipe.responsavel.numero)}
              </p>
            ) : (
              <p className="mb-3 font-semibold text-falha">Falta o número do responsável. Sem ele não dá para criar grupo.</p>
            )}
            <Formulario acao={acaoResponsavel.bind(null, clinicaId)} textoBotao={equipe.responsavel ? "Trocar responsável" : "Salvar responsável"} variante="secundario" semRascunho>
              <div className="grid gap-2 sm:grid-cols-2">
                <Campo rotulo="Nome" name="nome" defaultValue={equipe.responsavel?.nome ?? ""} placeholder="Ex.: Dra. Ana" />
                <Campo rotulo="WhatsApp (com DDD)" name="numero" defaultValue={equipe.responsavel ? telefone(equipe.responsavel.numero) : ""} placeholder="(11) 99999-0000" required />
              </div>
            </Formulario>
          </div>
          <ListaPessoas clinicaId={clinicaId} lista="observadores" titulo={`👀 Quem acompanha os avisos (${equipe.observadores.length})`} vazio="Ninguém ainda. Recepção, sócios… entram nos grupos de agenda e de alertas." pessoas={equipe.observadores} exemplo="Ex.: Recepção" />
          <ListaPessoas clinicaId={clinicaId} lista="vendedores" titulo={`🧑‍💼 Vendedores da SYN (${equipe.vendedores.length})`} vazio={`Ninguém ainda. Entram no grupo ${MODELOS_GRUPO.ia.titulo}; quando eles escrevem lá, a IA fica quieta.`} pessoas={equipe.vendedores} exemplo="Ex.: Breno (SYN)" />
          <div className="border-t-2 border-dashed border-linha pt-4">
            <h3 className="mb-1 font-extrabold">🤖 Número da SYN dos próximos grupos &quot;{MODELOS_GRUPO.ia.titulo}&quot;</h3>
            {numeros.length ? (
              <Formulario acao={acaoNumeroPadraoSyn.bind(null, clinicaId)} textoBotao="Usar este número" variante="secundario" semRascunho>
                <EscolherNumeroSyn numeros={numeros} padrao={padrao?.id ?? null} rotulo="Número" />
              </Formulario>
            ) : (
              <p className="font-bold text-falha">Nenhum número da SYN conectado ainda.</p>
            )}
            <a href="/controle/numero" className="mt-2 inline-block text-xs font-bold underline">
              {numeros.length ? "Ver ou conectar números da SYN (QR Code)" : "Conectar o número da SYN (QR Code)"}
            </a>
          </div>
        </div>
      </BotaoModal>
      {cfg.soGrupos && (
        <div className="flex w-full flex-wrap items-center gap-2 rounded-xl bg-[#b4403a] px-3 py-2 text-sm font-bold text-white">
          <p className="min-w-0 flex-1">⚠️ O modo teste antigo está ligado: o privado deste cliente NÃO é respondido pela IA. Hoje cada grupo tem o seu botão, então isso não é mais preciso.</p>
          <Formulario acao={acaoDesligarSoGrupos.bind(null, clinicaId)} textoBotao="Desligar o modo teste" variante="secundario" semRascunho />
        </div>
      )}
    </>
  );
}

function ListaPessoas({ clinicaId, lista, titulo, vazio, pessoas, exemplo }: { clinicaId: string; lista: "observadores" | "vendedores"; titulo: string; vazio: string; pessoas: Pessoa[]; exemplo: string }) {
  return (
    <div>
      <h3 className="mb-2 font-extrabold">{titulo}</h3>
      {pessoas.length === 0 ? (
        <p className="mb-3 text-tinta-suave">{vazio}</p>
      ) : (
        <ul className="mb-3 space-y-1.5">
          {pessoas.map((o) => (
            <li key={o.numero} className="flex items-center justify-between gap-2 rounded-lg border-2 border-contorno px-3 py-1.5">
              <span>
                <b>{o.nome || "Sem nome"}</b> · {telefone(o.numero)}
              </span>
              <Formulario acao={acaoRemoverPessoa.bind(null, clinicaId, lista, o.numero)} textoBotao="Tirar" variante="discreto" semRascunho />
            </li>
          ))}
        </ul>
      )}
      <Formulario acao={acaoAdicionarPessoa.bind(null, clinicaId, lista)} textoBotao="Adicionar" variante="secundario" semRascunho>
        <div className="grid gap-2 sm:grid-cols-2">
          <Campo rotulo="Nome" name="nome" placeholder={exemplo} />
          <Campo rotulo="WhatsApp (com DDD)" name="numero" placeholder="(11) 99999-0000" required />
        </div>
      </Formulario>
    </div>
  );
}
