import Link from "next/link";
import { ExternalLink, ShieldCheck } from "lucide-react";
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
import { asc, isNull } from "drizzle-orm";
import { clinicas } from "@/db/schema";
import { BuscaInteligente } from "@/components/busca-inteligente";
import { NOME_PAINEL, nivelDoPlano, PLANOS_PAINEL } from "@/lib/cliente/planos";
import { nomeStatus } from "@/lib/rotulos";
import { acaoPlanoDoCliente, acaoRemoverAcessoCliente } from "../clinicas/[id]/acesso/acoes";
import {
  acaoCriarAdminPainel,
  acaoLoginAdminPainel,
  acaoRemoverAdminPainel,
  acaoSenhaAdminPainel,
  acaoSuporteSyn,
} from "./acoes-painel-cliente";

const ENDERECO = "https://clientes.syngroup.online";

/**
 * Configurações → Painel do cliente (26/11/2026): o WhatsApp de suporte da SYN e a lista de quem
 * tem login. Login de cliente se cria SÓ dentro do cliente (Clientes → cliente → Acesso do cliente).
 */
export async function AbaPainelCliente() {
  const banco = await db();
  const [logins, suporte, todos] = await Promise.all([
    listarTodosAcessosCliente(banco),
    suporteSyn(banco),
    banco
      .select({
        id: clinicas.id,
        nome: clinicas.nome,
        nicho: clinicas.nicho,
        status: clinicas.status,
        plano: clinicas.plano,
        mensalidade: clinicas.mensalidadeCentavos,
      })
      .from(clinicas)
      // 03/12/2026: os da lixeira (excluídos) não aparecem
      .where(isNull(clinicas.excluidaEm))
      .orderBy(asc(clinicas.nome)),
  ]);
  const comLogin = new Set(logins.map((l) => l.clinicaId));
  const reais = (c: number) =>
    (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return (
    <div className="space-y-4">
      {/* 03/12/2026: o painel de cada cliente editável daqui (plano = o que ele libera), com busca */}
      <Painel
        titulo={`Painel de cada cliente (${todos.length})`}
        faixa="amarelo"
        descricao="Troque o plano de qualquer cliente aqui mesmo (o plano define o que o painel dele libera). Para login e senha, use Gerenciar. A mesma troca também existe dentro do cliente, na aba Acesso do cliente."
      >
        <div id="painel-clientes" className="space-y-3">
          <BuscaInteligente
            placeholder="Buscar cliente por nome, nicho, plano, situação ou valor…"
            area="#painel-clientes"
          />
          <ul className="divide-y-2 divide-dashed divide-linha">
            {todos.map((c) => (
              <li
                key={c.id}
                data-busca={`${c.nome} ${c.nicho} ${c.plano ?? "sem plano"} ${nomeStatus(c.status)} ${reais(c.mensalidade)} ${c.mensalidade / 100} ${comLogin.has(c.id) ? "com login" : "sem login"}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5"
              >
                <div className="min-w-0 flex-1 basis-56">
                  <Link
                    href={`/clinicas/${c.id}`}
                    className="font-bold hover:underline"
                  >
                    {c.nome}
                  </Link>
                  <p className="text-xs text-tinta-suave">
                    {c.nicho} · {nomeStatus(c.status)}
                    {c.mensalidade > 0 ? ` · ${reais(c.mensalidade)}/mês` : ""}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${comLogin.has(c.id) ? "bg-ok/15 text-ok" : "bg-atencao/15 text-atencao"}`}
                >
                  {comLogin.has(c.id) ? "Tem login" : "Sem login"}
                </span>
                <Formulario
                  acao={acaoPlanoDoCliente.bind(null, c.id)}
                  textoBotao="Salvar"
                  textoEnviando="…"
                  variante="secundario"
                  className="flex items-center gap-2 [&_button]:px-3 [&_button]:py-1 [&_button]:text-xs"
                >
                  <select
                    name="plano"
                    defaultValue={c.plano ?? ""}
                    aria-label={`Plano de ${c.nome}`}
                    className="rounded-full border-2 border-contorno bg-superficie px-2 py-1 text-xs font-bold"
                  >
                    <option value="">Sem plano (tudo liberado)</option>
                    {PLANOS_PAINEL.map((p) => (
                      <option key={p} value={p}>
                        {p} · {NOME_PAINEL[nivelDoPlano(p)].toLowerCase()}
                      </option>
                    ))}
                    {c.plano &&
                      !(PLANOS_PAINEL as readonly string[]).includes(
                        c.plano,
                      ) && (
                        <option value={c.plano}>{c.plano} (nome antigo)</option>
                      )}
                  </select>
                </Formulario>
                <Link
                  href={`/clinicas/${c.id}/acesso`}
                  className="botao botao-secundario px-3 py-1 text-xs"
                >
                  Gerenciar
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Painel>
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Painel
          titulo="Quem tem login no painel do cliente"
          faixa="verde"
          descricao="Para criar, trocar a senha ou remover um login, abra o cliente em Clientes → aba “Acesso do cliente”. Cada login vê só o próprio cliente."
          acoes={
            <a
              href={ENDERECO}
              target="_blank"
              rel="noreferrer"
              className="botao botao-secundario px-3 py-1.5 text-sm"
            >
              <ExternalLink aria-hidden className="size-4" /> Abrir
            </a>
          }
        >
          {logins.length === 0 ? (
            <p className="text-sm text-tinta-suave">
              Nenhum login ainda. Crie dentro do cliente, em{" "}
              <Link href="/clinicas" className="font-bold underline">
                Clientes
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y-2 divide-dashed divide-linha">
              {logins.map((l) => (
                <li
                  key={l.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-bold">
                      {l.nome}{" "}
                      <span className="ml-1 rounded-full border-2 border-linha px-2 py-0.5 text-xs font-bold">
                        {l.clinicaNome}
                      </span>
                    </p>
                    <p className="text-sm break-all text-tinta-suave">
                      {l.email}
                    </p>
                    <p className="text-xs text-tinta-suave">
                      {l.ultimoLoginEm
                        ? `Último acesso: ${dataHora(l.ultimoLoginEm)}`
                        : "Ainda não entrou"}
                    </p>
                  </div>
                  <Link
                    href={`/clinicas/${l.clinicaId}/acesso`}
                    className="botao botao-secundario px-3 py-1.5 text-sm"
                  >
                    Gerenciar
                  </Link>
                  {/* 03/12/2026: remover o login direto daqui */}
                  <Formulario
                    acao={acaoRemoverAcessoCliente.bind(null, l.clinicaId, l.id)}
                    textoBotao="Remover login"
                    textoEnviando="Removendo…"
                    variante="discreto"
                    className="[&_button]:px-3 [&_button]:py-1.5 [&_button]:text-sm"
                    confirmar={`Remover o login de ${l.nome} (${l.email})? A pessoa não consegue mais entrar no painel do cliente.`}
                  />
                </li>
              ))}
            </ul>
          )}
        </Painel>

        <Painel
          titulo="WhatsApp de suporte da SYN"
          faixa="amarelo"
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
