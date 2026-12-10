import Link from "next/link";
import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import {
  adminDoPainel,
  listarTodosAcessosCliente,
} from "@/lib/cliente/admin-painel";
import { SENHA_MINIMA_ADMIN_PAINEL } from "@/lib/cliente/admin-painel";
import { suporteSyn } from "@/lib/cliente/recursos";
import { dataHora, telefone } from "@/lib/formato";
import { asc, eq, isNull, max } from "drizzle-orm";
import { clinicas, clinicaWhatsapp, sessoesCliente, usuariosCliente } from "@/db/schema";
import { BuscaInteligente } from "@/components/busca-inteligente";
import { NOME_PAINEL, nivelDoPlano } from "@/lib/cliente/planos";
import { nomeStatus } from "@/lib/rotulos";
import { DetalheAcessoCliente } from "../clinicas/[id]/acesso/detalhe";
import { ehTeste, lerDiasTestePadrao, lerTeste, nomeDoPlano, situacaoTeste } from "@/lib/teste-gratis";
import {
  acaoCriarAdminPainel,
  acaoLoginAdminPainel,
  acaoRemoverAdminPainel,
  acaoSenhaAdminPainel,
  acaoSuporteSyn,
} from "./acoes-painel-cliente";

const ENDERECO = "https://clientes.syngroup.online";
const DIA = 86_400_000;

function haQuanto(d: Date | null, agora: Date) {
  if (!d) return null;
  const dias = Math.floor((agora.getTime() - d.getTime()) / DIA);
  return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
}

/**
 * Configurações → Acessos → CLIENTES (09/12/2026, pedido do Matheus: "ver com mais detalhes,
 * clicar em gerenciar e ver como tá o acesso de cada cliente"). Sem cliente escolhido: os números
 * gerais e um cartão por cliente (logins, último acesso, plano, WhatsApp) com **Gerenciar**. Com
 * `?cliente=<id>`: o acesso completo daquele cliente (mesma tela da aba "Acesso do cliente").
 */
export async function AbaAcessosClientes({
  clienteId,
  souDono,
}: {
  clienteId?: string;
  souDono: boolean;
}) {
  if (clienteId) {
    const banco = await db();
    const [c] = await banco
      .select({ nome: clinicas.nome })
      .from(clinicas)
      .where(eq(clinicas.id, clienteId));
    if (c) {
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/configuracoes?aba=acessos&lado=clientes"
              className="botao botao-secundario px-3 py-1.5 text-sm"
            >
              <ArrowLeft aria-hidden className="size-4" /> Todos os clientes
            </Link>
            <h2 className="font-titulo text-2xl font-extrabold">{c.nome}</h2>
            <Link
              href={`/clinicas/${clienteId}`}
              className="ml-auto text-sm font-bold underline"
            >
              Abrir o cadastro do cliente
            </Link>
          </div>
          <DetalheAcessoCliente id={clienteId} />
        </div>
      );
    }
  }

  const banco = await db();
  const agora = new Date();
  const [logins, suporte, todos, whats, usos] = await Promise.all([
    listarTodosAcessosCliente(banco),
    suporteSyn(banco),
    banco
      .select({
        id: clinicas.id,
        nome: clinicas.nome,
        nicho: clinicas.nicho,
        status: clinicas.status,
        plano: clinicas.plano,
      })
      .from(clinicas)
      .where(isNull(clinicas.excluidaEm))
      .orderBy(asc(clinicas.nome)),
    banco
      .select({ id: clinicaWhatsapp.clinicaId, status: clinicaWhatsapp.status })
      .from(clinicaWhatsapp),
    banco
      .select({
        id: usuariosCliente.clinicaId,
        ultimoUso: max(sessoesCliente.ultimoUso),
      })
      .from(sessoesCliente)
      .innerJoin(usuariosCliente, eq(usuariosCliente.id, sessoesCliente.usuarioId))
      .groupBy(usuariosCliente.clinicaId),
  ]);
  const testes = new Map(
    await Promise.all(
      todos.filter((c) => ehTeste(c.plano)).map(async (c) => [c.id, await lerTeste(banco, c.id)] as const),
    ),
  );
  const diasPadrao = await lerDiasTestePadrao(banco);
  const cartoes = todos.map((c) => {
    const meus = logins.filter((l) => l.clinicaId === c.id);
    const ultimoLogin = meus.reduce<Date | null>(
      (m, l) => (l.ultimoLoginEm && (!m || l.ultimoLoginEm > m) ? l.ultimoLoginEm : m),
      null,
    );
    const uso = usos.find((u) => u.id === c.id)?.ultimoUso ?? null;
    const ultimo = uso && (!ultimoLogin || uso > ultimoLogin) ? uso : ultimoLogin;
    return {
      ...c,
      logins: meus,
      ultimo,
      whats: whats.find((w) => w.id === c.id)?.status ?? "sem_instancia",
    };
  });
  const semana = agora.getTime() - 7 * DIA;
  const numeros: [string, number, string][] = [
    ["Clientes", cartoes.length, "ativos no painel"],
    ["Com login", cartoes.filter((c) => c.logins.length).length, "podem entrar"],
    ["Entraram na semana", cartoes.filter((c) => c.ultimo && c.ultimo.getTime() >= semana).length, "últimos 7 dias"],
    ["Nunca entraram", cartoes.filter((c) => c.logins.length && !c.ultimo).length, "têm login, nunca usaram"],
    ["Sem login", cartoes.filter((c) => !c.logins.length).length, "crie em Gerenciar"],
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {numeros.map(([nome, n, sub]) => (
          <div key={nome} className="cartao p-3">
            <p className="text-xs font-bold text-tinta-suave uppercase">{nome}</p>
            <p className="font-titulo text-3xl font-extrabold tabular-nums">{n}</p>
            <p className="text-xs text-tinta-suave">{sub}</p>
          </div>
        ))}
      </div>

      <Painel
        titulo="Cada cliente"
        faixa="amarelo"
        descricao="Como está o acesso de cada cliente ao painel dele. Clique em Gerenciar para ver tudo: logins, aparelhos, plano, o que o painel mostra e o limite da IA."
        acoes={
          <a
            href={ENDERECO}
            target="_blank"
            rel="noreferrer"
            className="botao botao-secundario px-3 py-1.5 text-sm"
          >
            <ExternalLink aria-hidden className="size-4" /> Abrir clientes.syngroup.online
          </a>
        }
      >
        <div id="acesso-clientes" className="space-y-3">
          <BuscaInteligente
            placeholder="Buscar cliente por nome, nicho, plano, e-mail ou situação…"
            area="#acesso-clientes"
          />
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {cartoes.map((c) => {
              const quando = haQuanto(c.ultimo, agora);
              const [cor, situacao] = !c.logins.length
                ? ["bg-atencao/15 text-atencao", "Sem login"]
                : !c.ultimo
                  ? ["bg-falha/15 text-falha", "Nunca entrou"]
                  : c.ultimo.getTime() >= semana
                    ? ["bg-ok/15 text-ok", `Entrou ${quando}`]
                    : ["bg-atencao/15 text-atencao", `Entrou ${quando}`];
              return (
                <li
                  key={c.id}
                  data-busca={`${c.nome} ${c.nicho} ${c.plano ?? "sem plano"} ${nomeStatus(c.status)} ${situacao} ${c.logins.map((l) => `${l.nome} ${l.email}`).join(" ")}`}
                  className="flex flex-col gap-2 rounded-2xl border-2 border-contorno bg-superficie p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{c.nome}</p>
                      <p className="truncate text-xs text-tinta-suave">
                        {c.nicho} · {nomeStatus(c.status)}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${cor}`}>
                      {situacao}
                    </span>
                  </div>
                  <ul className="space-y-0.5 text-xs text-tinta-suave">
                    <li>
                      <b className="text-tinta">Plano:</b>{" "}
                      {c.plano ? `${nomeDoPlano(c.plano, testes.get(c.id)?.dias ?? diasPadrao)} (${NOME_PAINEL[nivelDoPlano(c.plano)].toLowerCase()})` : "sem plano (tudo liberado)"}
                      {ehTeste(c.plano) && (() => {
                        const t = testes.get(c.id);
                        const s = t ? situacaoTeste(t, agora) : null;
                        return (
                          <b className={`ml-1 ${s?.terminou ? "text-falha" : "text-ok"}`}>
                            · {s ? s.texto : "sem data"}
                          </b>
                        );
                      })()}
                    </li>
                    <li>
                      <b className="text-tinta">Logins:</b>{" "}
                      {c.logins.length ? c.logins.map((l) => l.email).join(", ") : "nenhum"}
                    </li>
                    <li>
                      <b className="text-tinta">WhatsApp:</b>{" "}
                      <span className={c.whats === "conectado" ? "font-bold text-ok" : "font-bold text-falha"}>
                        {c.whats === "conectado" ? "conectado" : c.whats === "conectando" ? "conectando" : c.whats === "desconectado" ? "desconectado" : "não criado"}
                      </span>
                    </li>
                  </ul>
                  <Link
                    href={`/configuracoes?aba=acessos&lado=clientes&cliente=${c.id}`}
                    className="botao botao-primario mt-auto justify-center px-3 py-1.5 text-sm"
                  >
                    Gerenciar
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </Painel>

      <div className="grid gap-4 xl:grid-cols-2">
        <CartaoAdminPainelCliente souDono={souDono} />
        <Painel
          titulo="WhatsApp de suporte da SYN"
          faixa="verde"
          className="self-start"
          descricao="Os botões “Falar com a SYN” e “Esqueci minha senha” do painel do cliente abrem este WhatsApp, com a mensagem já escrita. Vazio = só mostra o texto."
        >
          <Formulario
            acao={acaoSuporteSyn}
            textoBotao="Salvar número"
            variante="secundario"
            className="flex flex-wrap items-end gap-2"
          >
            <Campo
              rotulo="Número (com DDD)"
              name="numero"
              defaultValue={suporte ? telefone(suporte) : ""}
              placeholder="(15) 99999-9999"
              inputMode="tel"
              className="min-w-0 flex-1"
            />
          </Formulario>
        </Painel>
      </div>
    </div>
  );
}

/**
 * Configurações → Acessos: o ADMINISTRADOR DO PAINEL DO CLIENTE. Só existe um: os sócios entram com
 * o mesmo login (ao mesmo tempo, se quiserem). Login livre (até "."). Só o dono cria e muda.
 */
export async function CartaoAdminPainelCliente({
  souDono,
}: {
  souDono: boolean;
}) {
  const a = await adminDoPainel(await db());
  return (
    <Painel
      titulo="Administrador do painel do cliente"
      faixa="roxo"
      descricao="Um login só, para vocês dois: entra em clientes.syngroup.online, escolhe QUALQUER cliente e vê o painel como ele vê. O login é livre (pode ser até um ponto)."
    >
      {a ? (
        <div className="space-y-3">
          <div className="rounded-campo border-2 border-linha p-3">
            <p className="flex items-center gap-2 font-bold">
              <ShieldCheck aria-hidden className="size-4 shrink-0" /> {a.nome}
            </p>
            <p className="mt-1 text-sm text-tinta-suave">
              Login:{" "}
              <code className="rounded bg-superficie-2 px-1.5 py-0.5 font-bold text-tinta">
                {a.login}
              </code>
            </p>
            <p className="text-xs text-tinta-suave">
              {a.ultimoLoginEm
                ? `Último acesso: ${dataHora(a.ultimoLoginEm)}`
                : "Ainda não entrou"}
            </p>
          </div>
          {souDono ? (
            <div className="space-y-2 text-sm">
              <details>
                <summary className="cursor-pointer font-bold underline">
                  Trocar o login
                </summary>
                <Formulario
                  acao={acaoLoginAdminPainel.bind(null, a.id)}
                  textoBotao="Salvar login"
                  variante="secundario"
                  className="mt-2 grid gap-2 sm:grid-cols-2"
                >
                  <Campo
                    rotulo="Login"
                    name="login"
                    required
                    maxLength={60}
                    defaultValue={a.login}
                    autoComplete="off"
                  />
                  <Campo
                    rotulo="Nome"
                    name="nome"
                    maxLength={60}
                    defaultValue={a.nome}
                  />
                </Formulario>
              </details>
              <details>
                <summary className="cursor-pointer font-bold underline">
                  Trocar a senha
                </summary>
                <Formulario
                  acao={acaoSenhaAdminPainel.bind(null, a.id)}
                  textoBotao="Salvar senha"
                  variante="secundario"
                  className="mt-2 flex flex-wrap items-end gap-2"
                >
                  <Campo
                    rotulo="Nova senha"
                    name="senha"
                    type="text"
                    minLength={SENHA_MINIMA_ADMIN_PAINEL}
                    required
                    autoComplete="off"
                  />
                </Formulario>
              </details>
              <Formulario
                acao={acaoRemoverAdminPainel.bind(null, a.id)}
                textoBotao="Remover o administrador"
                textoEnviando="Removendo…"
                variante="discreto"
                className=""
                confirmar={`Remover o administrador "${a.login}"? Ninguém mais entra com esse login no painel do cliente.`}
              />
            </div>
          ) : (
            <p className="text-xs text-tinta-suave">
              Só o dono troca o login, a senha ou remove.
            </p>
          )}
        </div>
      ) : souDono ? (
        <Formulario
          acao={acaoCriarAdminPainel}
          textoBotao="Criar o administrador"
          className="space-y-3"
        >
          <Campo
            rotulo="Login"
            name="login"
            required
            maxLength={60}
            autoComplete="off"
            placeholder="qualquer coisa, até ."
          />
          <Campo
            rotulo="Senha"
            name="senha"
            type="text"
            minLength={SENHA_MINIMA_ADMIN_PAINEL}
            required
            autoComplete="off"
            ajuda={`Mínimo ${SENHA_MINIMA_ADMIN_PAINEL} caracteres: ele vê todos os clientes.`}
          />
          <Campo
            rotulo="Nome (opcional)"
            name="nome"
            maxLength={60}
            placeholder="ex.: SYN"
          />
        </Formulario>
      ) : (
        <p className="text-sm text-tinta-suave">
          Ainda não foi criado. Só o dono cria.
        </p>
      )}
    </Painel>
  );
}
