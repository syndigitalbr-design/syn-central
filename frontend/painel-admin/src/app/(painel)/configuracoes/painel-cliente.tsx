import { ExternalLink, ShieldCheck } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel, Selecao } from "@/components/ui";
import { db } from "@/db";
import {
  clinicasParaAdminPainel,
  listarAdminsPainel,
  listarTodosAcessosCliente,
} from "@/lib/cliente/admin-painel";
import { SENHA_MINIMA_CLIENTE } from "@/lib/cliente/auth";
import { dataHora } from "@/lib/formato";
import {
  acaoCriarAdminPainel,
  acaoCriarLoginCliente,
  acaoRemoverAdminPainel,
  acaoRemoverLoginCliente,
  acaoSenhaAdminPainel,
  acaoSenhaLoginCliente,
  acaoSuporteSyn,
} from "./acoes-painel-cliente";
import { suporteSyn } from "@/lib/cliente/recursos";
import { telefone } from "@/lib/formato";

const ENDERECO = "https://clientes.syngroup.online";

/**
 * Configurações → Painel do cliente (26/11/2026). Em cima: os logins dos clientes (cada um só vê o
 * próprio cliente). Num cantinho separado: os administradores do painel do cliente (login livre,
 * escolhem qual cliente ver).
 */
export async function AbaPainelCliente() {
  const banco = await db();
  const [logins, admins, clinicas, suporte] = await Promise.all([
    listarTodosAcessosCliente(banco),
    listarAdminsPainel(banco),
    clinicasParaAdminPainel(banco),
    suporteSyn(banco),
  ]);
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Painel
          titulo="Logins dos clientes"
          faixa="verde"
          descricao="Cada login entra em clientes.syngroup.online com e-mail e senha e vê SÓ o próprio cliente. Também dá para cuidar disso na aba “Acesso do cliente” de cada cliente."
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
              Nenhum login ainda. Crie embaixo.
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
                  <details className="text-sm">
                    <summary className="cursor-pointer font-bold underline">
                      Trocar a senha
                    </summary>
                    <Formulario
                      acao={acaoSenhaLoginCliente.bind(null, l.clinicaId, l.id)}
                      textoBotao="Salvar senha"
                      variante="secundario"
                      className="mt-2 flex flex-wrap items-end gap-2"
                    >
                      <Campo
                        rotulo="Nova senha"
                        name="senha"
                        type="text"
                        minLength={SENHA_MINIMA_CLIENTE}
                        required
                        autoComplete="off"
                      />
                    </Formulario>
                  </details>
                  <Formulario
                    acao={acaoRemoverLoginCliente.bind(null, l.clinicaId, l.id)}
                    textoBotao="Remover"
                    textoEnviando="Removendo…"
                    variante="discreto"
                    className=""
                    confirmar={`Remover o login de ${l.nome} (${l.email}) do painel de ${l.clinicaNome}?`}
                  />
                </li>
              ))}
            </ul>
          )}
        </Painel>

        <Painel
          titulo="Novo login de cliente"
          descricao={`Escolha o cliente, o e-mail e a senha (mínimo ${SENHA_MINIMA_CLIENTE} caracteres). Mande para a pessoa por um canal seguro.`}
        >
          <Formulario
            acao={acaoCriarLoginCliente}
            textoBotao="Criar login"
            className="grid gap-3 sm:grid-cols-2"
          >
            <Selecao
              rotulo="Cliente"
              name="clinica"
              required
              defaultValue=""
              opcoes={[
                ["", "Escolha…"],
                ...clinicas.map((c): [string, string] => [c.id, c.nome]),
              ]}
            />
            <Campo
              rotulo="Nome da pessoa"
              name="nome"
              required
              maxLength={80}
              placeholder="ex.: Dra. Ana"
            />
            <Campo
              rotulo="E-mail"
              name="email"
              type="email"
              required
              autoComplete="off"
            />
            <Campo
              rotulo="Senha"
              name="senha"
              type="text"
              minLength={SENHA_MINIMA_CLIENTE}
              required
              autoComplete="off"
            />
          </Formulario>
        </Painel>
      </div>

      <div className="space-y-4 self-start">
        <Painel
          titulo="WhatsApp de suporte da SYN"
          faixa="amarelo"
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

        {/* o cantinho separado */}
        <Painel
          titulo="Administradores do painel do cliente"
          faixa="roxo"
          descricao="Entram em clientes.syngroup.online, escolhem QUALQUER cliente e veem o painel como ele vê (dá para trocar de cliente). O login é livre: pode ser qualquer coisa, até um ponto."
        >
          {admins.length > 0 && (
            <ul className="mb-4 divide-y-2 divide-dashed divide-linha">
              {admins.map((a) => (
                <li key={a.id} className="space-y-2 py-3">
                  <p className="flex items-center gap-2 font-bold">
                    <ShieldCheck aria-hidden className="size-4 shrink-0" />{" "}
                    {a.nome}
                  </p>
                  <p className="text-sm text-tinta-suave">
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
                  <div className="flex flex-wrap items-center gap-3">
                    <details className="text-sm">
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
                          minLength={SENHA_MINIMA_CLIENTE}
                          required
                          autoComplete="off"
                        />
                      </Formulario>
                    </details>
                    <Formulario
                      acao={acaoRemoverAdminPainel.bind(null, a.id)}
                      textoBotao="Remover"
                      textoEnviando="Removendo…"
                      variante="discreto"
                      className=""
                      confirmar={`Remover o administrador "${a.login}" do painel do cliente?`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Formulario
            acao={acaoCriarAdminPainel}
            textoBotao="Criar administrador"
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
              minLength={SENHA_MINIMA_CLIENTE}
              required
              autoComplete="off"
              ajuda={`Mínimo ${SENHA_MINIMA_CLIENTE} caracteres: ele vê todos os clientes.`}
            />
            <Campo
              rotulo="Nome (opcional)"
              name="nome"
              maxLength={60}
              placeholder="ex.: Matheus"
            />
          </Formulario>
        </Painel>
      </div>
    </div>
  );
}
