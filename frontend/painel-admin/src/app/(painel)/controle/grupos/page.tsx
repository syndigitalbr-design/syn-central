import { asc, isNull } from "drizzle-orm";
import { MessageCircle } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { clinicas } from "@/db/schema";
import { FUNCOES_GRUPO, listarGruposDoPainel, origensDeGrupo } from "@/lib/controle-whatsapp";
import { acaoCriarGrupo, acaoDesligarGrupo, acaoEditarGrupo, acaoLigarGrupo, acaoListarGruposDoNumero } from "../whatsapp-acoes";
import { LigarGrupo } from "./ligar";

const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-2";

/**
 * Controle → Grupos (24/11/2026): grupos do WhatsApp ligados ao painel. Criar (pelo número da SYN
 * ou de um cliente), ligar um que já existe, escolher a função e o cliente de cada um.
 */
export default async function GruposControle() {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const banco = await db();
  const [grupos, origens, clientes] = await Promise.all([
    listarGruposDoPainel(banco),
    origensDeGrupo(banco),
    banco.select({ id: clinicas.id, nome: clinicas.nome }).from(clinicas).where(isNull(clinicas.excluidaEm)).orderBy(asc(clinicas.nome)),
  ]);
  const nomeCliente = new Map(clientes.map((c) => [c.id, c.nome]));
  const funcoes = Object.entries(FUNCOES_GRUPO).map(([valor, f]) => ({ valor, nome: f.nome }));
  const opcoesClientes = clientes.map((c) => ({ valor: c.id, nome: c.nome }));

  const selecaoFuncao = (padrao?: string) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">Função</span>
      <select name="funcao" defaultValue={padrao ?? "alerta_humano"} className={campo}>
        {funcoes.map((f) => (
          <option key={f.valor} value={f.valor}>
            {f.nome}
          </option>
        ))}
      </select>
    </label>
  );
  const selecaoCliente = (padrao?: string | null) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">Cliente</span>
      <select name="clinicaId" defaultValue={padrao ?? ""} className={campo}>
        <option value="">Nenhum (vale para todos)</option>
        {clientes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-4 py-3">
      <Painel faixa="verde" titulo="Grupos do WhatsApp" descricao="Grupos ligados ao painel. A função diz o que o painel faz com cada um.">
        {grupos.length === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhum grupo ainda. Crie um abaixo ou ligue um que já existe.</p>
        ) : (
          <ul className="space-y-3">
            {grupos.map((g) => (
              <li key={g.id} className="rounded-xl border-2 border-linha p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <MessageCircle aria-hidden className="size-5 text-tinta-suave" />
                  <p className="font-extrabold">{g.nome}</p>
                  <span className="rounded-full bg-acao/25 px-2 text-xs font-bold">{FUNCOES_GRUPO[g.funcao]?.nome ?? g.funcao}</span>
                  {g.clinicaId && <span className="text-sm text-tinta-suave">· {nomeCliente.get(g.clinicaId) ?? "cliente removido"}</span>}
                  {g.instancia && <span className="text-xs text-tinta-suave">· fala pela conexão {g.instancia}</span>}
                </div>
                <Formulario
                  key={`${g.funcao}|${g.clinicaId}`}
                  acao={acaoEditarGrupo.bind(null, g.id)}
                  textoBotao="Salvar"
                  variante="secundario"
                  className="flex flex-wrap items-end gap-2"
                >
                  {selecaoFuncao(g.funcao)}
                  {selecaoCliente(g.clinicaId)}
                </Formulario>
                <div className="mt-2">
                  <Formulario
                    acao={acaoDesligarGrupo.bind(null, g.id)}
                    textoBotao="Tirar do painel"
                    textoEnviando="Tirando…"
                    variante="discreto"
                    confirmar={`Tirar “${g.nome}” do painel? O grupo continua no WhatsApp, só deixa de ser usado aqui.`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {funcoes.map((f) => (
            <div key={f.valor}>
              <dt className="font-bold">{f.nome}</dt>
              <dd className="text-tinta-suave">{FUNCOES_GRUPO[f.valor as keyof typeof FUNCOES_GRUPO].explica}</dd>
            </div>
          ))}
        </dl>
      </Painel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Painel titulo="Criar grupo" descricao="O painel cria o grupo no WhatsApp pelo número escolhido e já liga aqui.">
          {origens.length === 0 ? (
            <p className="text-sm text-tinta-suave">Conecte o número da SYN (aba Número da SYN) ou o WhatsApp de um cliente primeiro.</p>
          ) : (
            <Formulario acao={acaoCriarGrupo} textoBotao="Criar grupo" textoEnviando="Criando no WhatsApp…" className="space-y-3">
              <Campo rotulo="Nome do grupo" name="nome" required maxLength={100} placeholder="ex.: SYN | Alertas Clínica Sorriso" />
              <label className="block">
                <span className="mb-1 block text-sm font-bold">Criar pelo número</span>
                <select name="origem" className={`${campo} w-full`}>
                  {origens.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </label>
              <AreaTexto
                rotulo="Participantes"
                name="participantes"
                rows={3}
                required
                placeholder={"(11) 98888-7777\n(15) 99189-6694"}
                ajuda="Um por linha, com DDD. Quem cria já entra sozinho."
              />
              <div className="flex flex-wrap gap-2">
                {selecaoFuncao()}
                {selecaoCliente()}
              </div>
            </Formulario>
          )}
        </Painel>
        <Painel titulo="Ligar um grupo que já existe" descricao="Para um grupo que já existe no WhatsApp (o número escolhido precisa estar nele).">
          <LigarGrupo
            origens={origens.map((o) => ({ valor: o.valor, nome: o.nome }))}
            clientes={opcoesClientes}
            funcoes={funcoes}
            listar={acaoListarGruposDoNumero}
            ligar={acaoLigarGrupo}
          />
        </Painel>
      </div>
    </div>
  );
}
