import { asc, isNull } from "drizzle-orm";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { clinicas } from "@/db/schema";
import { FUNCOES_GRUPO, listarGruposDoPainel, origensDeGrupo } from "@/lib/controle-whatsapp";
import { configAvisos, TIPOS_AVISO, ultimosAvisos } from "@/lib/avisos-grupo";
import { dataHora, telefone } from "@/lib/formato";
import { acaoConfigAvisos, acaoCriarGrupo, acaoDesligarGrupo, acaoEditarGrupo, acaoLigarGrupo, acaoListarGruposDoNumero, acaoMontarN8n, acaoTestarAvisos } from "../whatsapp-acoes";
import { LigarGrupo } from "./ligar";

const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-2";

/**
 * Controle → Grupos (24/11/2026): grupos do WhatsApp ligados ao painel. Criar (pelo número da SYN
 * ou de um cliente), ligar um que já existe, escolher a função e o cliente de cada um.
 */
export default async function GruposControle({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const { cliente } = await searchParams;
  const banco = await db();
  const [grupos, origens, clientes] = await Promise.all([
    listarGruposDoPainel(banco),
    origensDeGrupo(banco),
    banco.select({ id: clinicas.id, nome: clinicas.nome }).from(clinicas).where(isNull(clinicas.excluidaEm)).orderBy(asc(clinicas.nome)),
  ]);
  const historico = new Map(await Promise.all(grupos.filter((g) => g.funcao === "avisos" || g.funcao === "limites_syn" || g.funcao === "leads_site").map(async (g) => [g.id, await ultimosAvisos(banco, g.id)] as const)));
  const nomeCliente = new Map(clientes.map((c) => [c.id, c.nome]));
  const funcoes = Object.entries(FUNCOES_GRUPO).map(([valor, f]) => ({ valor, nome: f.nome }));
  const opcoesClientes = clientes.map((c) => ({ valor: c.id, nome: c.nome }));

  const selecaoFuncao = (padrao?: string) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">Função</span>
      <select name="funcao" defaultValue={padrao ?? "avisos"} className={campo}>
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
        <option value="">Nenhum</option>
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
                {g.funcao === "avisos" && (
                  <AvisosDoGrupo grupo={g} historico={historico.get(g.id) ?? []} />
                )}
                {(g.funcao === "limites_syn" || g.funcao === "leads_site") && (
                  <div className="mt-2 rounded-xl bg-superficie-2 p-3 text-sm">
                    {g.funcao === "leads_site" ? (
                      <p>
                        Recebe na hora cada pedido de contato feito pelo site, com o link para chamar no WhatsApp, e um lembrete se ninguém chamar em 30 minutos. Para testar, preencha o formulário em{" "}
                        <a href="https://syngroup.online/#contato" target="_blank" rel="noreferrer" className="font-bold underline">
                          syngroup.online
                        </a>
                        .
                      </p>
                    ) : (
                      <p>
                        Recebe de todos os clientes os avisos de limite do plano (quase no fim e atingido). Números, recado e textos em{" "}
                        <Link href="/configuracoes?aba=planos" className="font-bold underline">
                          Configurações → Planos e limites
                        </Link>
                        .
                      </p>
                    )}
                    {(historico.get(g.id) ?? []).length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-tinta-suave">
                        {(historico.get(g.id) ?? []).map((a) => (
                          <li key={a.id}>
                            {dataHora(a.criadoEm)} · {a.status === "enviado" ? "enviado" : a.status} · {a.texto.split("\n")[0].replace(/[*]/g, "")}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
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
        <Painel titulo="Criar grupo" descricao="O painel cria o grupo no WhatsApp, liga aqui e, se for de avisos, já cria a pasta e o fluxo no n8n. Escolha o cliente: o grupo só recebe o que é dele.">
          {origens.length === 0 ? (
            <p className="text-sm text-tinta-suave">Conecte o número da SYN (aba Número da SYN) ou o WhatsApp de um cliente primeiro.</p>
          ) : (
            <Formulario acao={acaoCriarGrupo} textoBotao="Criar grupo" textoEnviando="Criando no WhatsApp…" className="space-y-3">
              <Campo rotulo="Nome do grupo" name="nome" required maxLength={100} placeholder="ex.: Avisos | Clínica Sorriso" defaultValue={cliente && nomeCliente.has(cliente) ? `Avisos | ${nomeCliente.get(cliente)}` : ""} />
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
                ajuda="Um por linha, com DDD. Não coloque o número que cria: ele já entra sozinho, como administrador. Cada participante precisa ter esse número salvo nos contatos dele, senão a privacidade do WhatsApp pode impedir a entrada."
              />
              <div className="flex flex-wrap gap-2">
                {selecaoFuncao()}
                {selecaoCliente(cliente)}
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

/** O que este grupo recebe, o fluxo dele no n8n, um teste e os últimos avisos. */
function AvisosDoGrupo({ grupo, historico }: { grupo: Awaited<ReturnType<typeof listarGruposDoPainel>>[number]; historico: Awaited<ReturnType<typeof ultimosAvisos>> }) {
  const cfg = configAvisos(grupo);
  const pronto = !!grupo.n8nFluxoId && !!cfg.webhook;
  const situacao = { enviado: "Enviado", silenciado: "Barrado pelo n8n", erro: "Não enviado", enviando: "Enviando" } as const;
  if (!grupo.clinicaId || !cfg.desde) {
    return <p className="mt-3 rounded-xl bg-superficie-2 p-3 text-sm">Para começar a avisar, escolha o cliente deste grupo e clique em Salvar.</p>;
  }
  return (
    <div className="mt-3 grid gap-4 rounded-xl bg-superficie-2 p-3 lg:grid-cols-2">
      <Formulario key={JSON.stringify(cfg)} acao={acaoConfigAvisos.bind(null, grupo.id)} textoBotao="Salvar avisos" variante="secundario" className="space-y-3">
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-bold">O que este grupo recebe</legend>
          {Object.entries(TIPOS_AVISO).map(([tipo, t]) => (
            <label key={tipo} className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="tipo" value={tipo} defaultChecked={cfg.tipos[tipo as keyof typeof TIPOS_AVISO]} className="mt-0.5 size-4" />
              <span>
                <b>{t.nome}</b>
                <span className="block text-xs text-tinta-suave">{t.explica}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Esperando há (min)" name="minutosEspera" type="number" min={5} max={1440} defaultValue={cfg.minutosEspera} />
          <Campo rotulo="Hora do resumo" name="horaResumo" type="number" min={0} max={23} defaultValue={cfg.horaResumo} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="mostrarMensagem" defaultChecked={cfg.mostrarMensagem} className="size-4" /> Mostrar o que o contato escreveu
        </label>
        <AreaTexto
          rotulo="Marcar com @ quando for urgente"
          name="marcar"
          rows={3}
          defaultValue={cfg.marcar.map((m) => `${m.nome}, ${telefone(m.numero)}`).join("\n")}
          placeholder={"Ana, (15) 99999-0000\nCarlos, (11) 98888-7777"}
          ajuda="Um por linha: nome, vírgula e número com DDD. A pessoa precisa estar no grupo. É marcada quando o cliente cancela ou muda uma reserva, pede mesa grande ou mais lugares do que restam, precisa da equipe, espera resposta ou a IA dá erro. Reserva nova não marca ninguém."
        />
        <p className="text-xs text-tinta-suave">
          Quando pedirem uma pessoa, a IA avisa que a equipe vai entrar em contato e continua tirando dúvidas. Ela para naquela conversa quando alguém de vocês responder pelo WhatsApp da empresa.
        </p>
      </Formulario>
      <div className="space-y-4">
        <div>
          <p className="text-sm font-bold">Fluxo no n8n</p>
          <p className="mb-2 text-sm text-tinta-suave">
            {pronto ? "Pronto. Cada aviso passa pelo fluxo “Avisos” deste grupo, onde dá para mudar a mensagem." : "Ainda não criado. Os avisos saem direto pelo painel."}
          </p>
          <Formulario acao={acaoMontarN8n.bind(null, grupo.id)} textoBotao={pronto ? "Conferir no n8n" : "Montar no n8n"} textoEnviando="Montando…" variante="secundario" />
        </div>
        <div>
          <p className="mb-2 text-sm font-bold">Testar</p>
          <Formulario acao={acaoTestarAvisos.bind(null, grupo.id)} textoBotao="Mandar aviso de teste" textoEnviando="Mandando…" variante="secundario" />
        </div>
        <div>
          <p className="text-sm font-bold">Últimos avisos</p>
          {historico.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhum ainda.</p>
          ) : (
            <ul className="mt-1 space-y-1 text-sm">
              {historico.map((h) => (
                <li key={h.id}>
                  <b>{h.chave.startsWith("teste:") ? "Teste" : (TIPOS_AVISO[h.tipo as keyof typeof TIPOS_AVISO]?.nome ?? h.tipo)}</b>{" "}
                  <span className="text-tinta-suave">
                    {dataHora(h.criadoEm)}, {situacao[h.status].toLowerCase()}
                    {h.detalhe ? ` (${h.detalhe})` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
