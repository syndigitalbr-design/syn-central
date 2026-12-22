import { Formulario } from "@/components/formulario";
import { BotaoModal } from "@/components/modal";
import { db } from "@/db";
import { temExclusiva } from "@/lib/exclusivos";
import { telefone } from "@/lib/formato";
import { criadoPeloCliente, gruposDeAviso, lerEquipe, MODELOS_GRUPO, SOCIOS_SYN, type ModeloGrupo } from "@/lib/grupos-cliente";
import { numeroPadraoSyn, numerosDaSyn } from "@/lib/ia-grupo-dono";
import { acaoCriarGrupoModelo } from "./acoes";

type NumeroSyn = { id: string; nome: string; principal: boolean };

export function EscolherNumeroSyn({ numeros, padrao, rotulo }: { numeros: { id: string; nome: string; principal: boolean }[]; padrao: string | null; rotulo: string }) {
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

/**
 * O "criar grupo" de um modelo (10/12/2026): nome no WhatsApp, quem entra, o número da SYN (Fale com a
 * IA) e o botão. Usado no "+ Adicionar grupo" de Conversas → Grupos.
 */
export function CriarGrupo({ clinicaId, nomeCliente, modelo, pessoas, numerosSyn, padraoSyn, linkPessoas, textoBotao = "Criar no WhatsApp" }: { clinicaId: string; nomeCliente: string; modelo: ModeloGrupo; pessoas: string[]; numerosSyn: NumeroSyn[]; padraoSyn: string | null; linkPessoas: string | null; textoBotao?: string }) {
  const m = MODELOS_GRUPO[modelo];
  // grupo de reservas (21/12/2026): criado pelo número do cliente, com Breno e Matheus de administradores
  const doCliente = criadoPeloCliente(modelo);
  const quem = doCliente ? SOCIOS_SYN.map((p) => `👑 ${p.nome} ${telefone(p.numero)}`) : pessoas;
  return (
    <>
      <div>
        <p className="font-bold">Nome no WhatsApp</p>
        <p>{m.nome(nomeCliente)}</p>
      </div>
      <div>
        <p className="font-bold">Quem entra ({quem.length + 1})</p>
        <p>{[doCliente ? `📱 o WhatsApp de ${nomeCliente} (cria o grupo e manda os avisos)` : m.funcao === "ia_dono" ? "🤖 o número da SYN escolhido abaixo" : "o número da SYN", ...quem].join(" · ")}</p>
        {doCliente ? (
          <p className="text-xs text-tinta-suave">Só vocês dois entram, como administradores. Os garçons vocês colocam pelo celular.</p>
        ) : linkPessoas ? (
          <a href={linkPessoas} className="text-xs font-bold underline">
            Mudar quem entra
          </a>
        ) : (
          <p className="text-xs text-tinta-suave">Para mudar: botão 👥 Quem entra.</p>
        )}
      </div>
      <Formulario acao={acaoCriarGrupoModelo.bind(null, clinicaId, modelo)} textoBotao={textoBotao} textoEnviando="Criando no WhatsApp…" semRascunho>
        {m.funcao === "ia_dono" &&
          (numerosSyn.length > 0 ? (
            <EscolherNumeroSyn numeros={numerosSyn} padrao={padraoSyn} rotulo="🤖 Número da SYN que vai ser a IA" />
          ) : (
            <p className="rounded-xl bg-[#b4403a] px-3 py-2 font-bold text-white">Nenhum número da SYN conectado. Conecte em Operação → Controle.</p>
          ))}
      </Formulario>
      <p className="text-xs text-tinta-suave">5 segundos depois de criar, chega &quot;✅ Grupo criado!&quot; lá dentro.</p>
    </>
  );
}

/**
 * Conversas → Grupos da SYN → "+ Adicionar grupo" (10/12/2026): os modelos que o cliente ainda não tem,
 * cada um com o seu "Criar". Novos tipos de grupo entram em MODELOS_GRUPO (lib/grupos-cliente.ts).
 */
export async function AdicionarGrupo({ clinicaId, nomeCliente }: { clinicaId: string; nomeCliente: string }) {
  const banco = await db();
  const [equipe, grupos, padraoSyn, numerosSyn] = await Promise.all([lerEquipe(banco, clinicaId), gruposDeAviso(banco, clinicaId), numeroPadraoSyn(banco), numerosDaSyn(banco)]);
  const faltam = (Object.keys(MODELOS_GRUPO) as ModeloGrupo[]).filter((k) => !grupos.some((g) => g.modelo === k) && ((k !== "reservas" && k !== "anotar") || temExclusiva(nomeCliente, "reservas")));
  return (
    <BotaoModal rotulo="+ Adicionar grupo" titulo="Adicionar grupo" className="botao botao-primario px-3.5 py-1.5 text-sm">
      <div className="space-y-4 text-sm">
        {!equipe.responsavel && (
          <p className="rounded-xl bg-[#b4403a] px-3 py-2 font-bold text-white">
            Antes: coloque o número do responsável em <b>👥 Quem entra</b>, ao lado deste botão.
          </p>
        )}
        {faltam.length === 0 ? (
          <p className="text-tinta-suave">Este cliente já tem todos os tipos de grupo. Para um tipo novo, é só pedir.</p>
        ) : (
          faltam.map((k) => {
            const m = MODELOS_GRUPO[k];
            const pessoas = [...(equipe.responsavel ? [`👑 ${equipe.responsavel.nome || "Responsável"}`] : []), ...equipe[m.quem].map((p) => p.nome || telefone(p.numero))];
            return (
              <details key={k} className="rounded-xl border-2 border-contorno p-3 open:bg-superficie-2/40">
                <summary className="cursor-pointer list-none">
                  <span className="text-lg">{m.emoji}</span> <b>{m.titulo}</b>
                  <span className="block text-tinta-suave">{m.curto}</span>
                </summary>
                <div className="mt-3 space-y-3">
                  <p className="text-tinta-suave">{m.explica}</p>
                  <CriarGrupo clinicaId={clinicaId} nomeCliente={nomeCliente} modelo={k} pessoas={pessoas} numerosSyn={numerosSyn} padraoSyn={padraoSyn?.id ?? null} linkPessoas={null} />
                </div>
              </details>
            );
          })
        )}
      </div>
    </BotaoModal>
  );
}
