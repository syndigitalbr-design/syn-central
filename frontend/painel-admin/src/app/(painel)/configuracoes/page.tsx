import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { after } from "next/server";
import { Formulario } from "@/components/formulario";
import { ListaOnline } from "@/components/presenca";
import { BotaoTema } from "@/components/tema";
import { Avatar } from "@/components/avatar";
import { Cabecalho, Campo, Painel, Selecao } from "@/components/ui";
import { db } from "@/db";
import { SENHA_MINIMA } from "@/lib/auth/admins";
import { exigirAdmin } from "@/lib/auth/sessao";
import { dataHora } from "@/lib/formato";
import { resumoChaves } from "@/lib/integracoes/chaves";
import { ultimasVerificacoes } from "@/lib/integracoes/verificar";
import {
  acaoAdicionarOpcao,
  acaoCriarAcesso,
  acaoMoverOpcao,
  acaoRemoverOpcao,
  acaoRenomearOpcao,
  acaoMudarPapel,
  acaoRemoverAcesso,
  acaoSairOutros,
  acaoSalvarApi,
  acaoSalvarPerfil,
  acaoSenhaDeOutro,
  acaoTrocarSenha,
  acaoVerificarGrupo,
} from "./acoes";
import { ehDono, listarAcessos, NOMES_PAPEL } from "@/lib/auth/acessos";
import { CampoFoto } from "@/components/campo-foto";
import { CartaoGoogle } from "./google";
import { EscolherEstilo } from "@/components/escolher-estilo";
import { estiloAdmin, estiloPadraoClientes } from "@/lib/estilo";
import { NOMES_LISTA, PROTEGIDAS, listarOpcoes, usoDaOpcao, type Lista } from "@/lib/opcoes";
import { EditorCores } from "./cores";
import { lerCores, PADRAO, PALETAS } from "@/lib/tema";
import { lerComportamento } from "@/lib/ia-contexto";
import { coresDaEquipe } from "@/lib/cursores";
import { AreaTexto } from "@/components/ui";
import { acaoAdicionarCategoria, acaoEstiloAdmin, acaoEstiloClientes, acaoRemoverCategoria, acaoSalvarCategoria, acaoSalvarCor } from "./acoes";

const ABAS = [
  ["perfil", "Perfil e senha"],
  ["apis", "APIs"],
  ["acessos", "Acessos"],
  ["aparencia", "Aparência"],
  ["listas", "Nichos e categorias"],
  ["comportamento", "Comportamento da IA"],
] as const;
type Aba = (typeof ABAS)[number][0];

export default async function Configuracoes({ searchParams }: PageProps<"/configuracoes">) {
  const admin = await exigirAdmin();
  const sp = await searchParams;
  const abaUrl = sp.aba;
  const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  // volta da conexão com o Google (?google=ok|erro&email=…&motivo=…&foto=1)
  const retornoGoogle = { google: texto(sp.google), motivo: texto(sp.motivo), email: texto(sp.email), foto: texto(sp.foto) };
  const aba: Aba = ABAS.some(([k]) => k === abaUrl) ? (abaUrl as Aba) : "perfil";
  const minhaCor = aba === "perfil" ? ((await coresDaEquipe(await db())).get(admin.id) ?? "#3b82f6") : "#3b82f6";

  return (
    <>
      <Cabecalho titulo="Configurações" descricao="Sua conta, as chaves das integrações e quem tem acesso." />
      <nav aria-label="Partes das configurações" className="mb-3 flex flex-wrap gap-1.5">
        {ABAS.map(([k, nome]) => (
          <Link key={k} href={`?aba=${k}`} aria-current={aba === k ? "page" : undefined} className="pilula">
            {nome}
          </Link>
        ))}
      </nav>

      {aba === "perfil" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Painel titulo="Perfil" descricao="A foto e o nome aparecem no “Olá” do menu." faixa="amarelo">
            <Formulario acao={acaoSalvarPerfil} textoBotao="Salvar perfil">
              <CampoFoto nome={admin.nome} fotoAtual={admin.fotoUrl} />
              <Campo rotulo="Nome" name="nome" defaultValue={admin.nome} required />
              <p className="text-sm text-tinta-suave">E-mail de acesso: {admin.email}</p>
            </Formulario>
          </Painel>
          <CartaoGoogle para="pessoa" adminId={admin.id} retorno={aba === "perfil" ? retornoGoogle : undefined} />
          <Painel
            titulo="Sua cor ao vivo"
            descricao="Quando você está no painel, os outros veem a sua seta do mouse e uma borda no item do menu onde você está, nesta cor."
            faixa="roxo"
          >
            <Formulario acao={acaoSalvarCor} textoBotao="Salvar cor" variante="secundario" className="flex flex-wrap items-end gap-3">
              <label className="flex items-center gap-3">
                <input
                  type="color"
                  name="cor"
                  defaultValue={minhaCor}
                  className="h-11 w-16 cursor-pointer rounded-lg border-2 border-contorno bg-superficie"
                  aria-label="Sua cor"
                />
                <span className="text-sm text-tinta-suave">Padrão: azul para o dono, verde para o sócio.</span>
              </label>
            </Formulario>
          </Painel>
          {ehDono(admin.email) ? (
            <Painel titulo="Senha do dono" faixa="verde">
              <p className="text-sm text-tinta-suave">
                Por segurança, a senha do dono (syndigital.br@gmail.com) não muda pelo site, nem por você. Ela é a chave
                reserva: só pode ser trocada pelo terminal do servidor, se algum dia der problema.
              </p>
            </Painel>
          ) : (
          <Painel titulo="Trocar senha" descricao="As outras sessões abertas são encerradas." faixa="verde">
            <Formulario acao={acaoTrocarSenha} textoBotao="Trocar senha" textoEnviando="Trocando…">
              <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Nova senha" name="nova" type="password" autoComplete="new-password" minLength={SENHA_MINIMA} required ajuda={`Mínimo ${SENHA_MINIMA} caracteres.`} />
                <Campo rotulo="Repita a nova senha" name="repetir" type="password" autoComplete="new-password" required />
              </div>
            </Formulario>
          </Painel>
          )}
        </div>
      )}

      {aba === "apis" && (
        <>
          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <CartaoGoogle para="syn" adminId={admin.id} retorno={retornoGoogle} />
            <CartaoGoogle para="pessoa" adminId={admin.id} />
          </div>
          <AbaApis />
        </>
      )}
      {aba === "acessos" && <AbaAcessos eu={admin} />}

      {aba === "aparencia" && <AbaAparencia />}
      {aba === "listas" && <AbaListas />}
      {aba === "comportamento" && <AbaComportamento />}
    </>
  );
}

async function AbaApis() {
  const banco = await db();
  const [chaves, verificadas] = await Promise.all([resumoChaves(banco), ultimasVerificacoes(banco)]);
  const grupos = [...new Set(chaves.map((c) => c.grupo))];
  // chave preenchida que nunca foi conferida (ex.: veio do servidor): confere por trás
  const pendentes = grupos.filter((g) => chaves.some((c) => c.grupo === g && c.origem && !verificadas[c.nome]));
  if (pendentes.length) {
    after(async () => {
      const { verificarGrupo } = await import("@/lib/integracoes/verificar");
      for (const g of pendentes) await verificarGrupo(await db(), g).catch(() => undefined);
    });
  }
  const faixas = ["verde", "amarelo", "roxo", "verde"] as const;
  return (
    <>
      <p className="mb-3 max-w-3xl text-sm text-tinta-suave">
        As chaves ficam guardadas embaralhadas no banco e nunca voltam inteiras para a tela: aparece só o final. O que
        for salvo aqui vale mais que a configuração do servidor. Deixe em branco e clique em “Remover” para voltar ao
        padrão do servidor.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {grupos.map((g, gi) => (
          <Painel
            key={g}
            titulo={g}
            faixa={faixas[gi % faixas.length]}
            acoes={
              <Formulario
                acao={acaoVerificarGrupo.bind(null, g)}
                textoBotao="Verificar de novo"
                textoEnviando="Verificando…"
                variante="secundario"
                className="flex flex-col items-end gap-1 [&_button]:px-3 [&_button]:py-1 [&_button]:text-xs [&>p]:max-w-56 [&>p]:text-xs"
              />
            }
          >
            <ul className="space-y-3">
              {chaves
                .filter((c) => c.grupo === g)
                .map((c) => (
                  <li key={c.nome}>
                    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-bold">{c.rotulo}</span>
                      <span
                        className={`rounded-full px-2 text-xs font-bold ${
                          c.origem === "painel" ? "bg-secundaria/30" : c.origem === "servidor" ? "bg-acao/30" : "bg-falha/20 text-falha"
                        }`}
                      >
                        {c.origem === "painel"
                          ? `Salva aqui${c.atualizadoEm ? ` em ${dataHora(c.atualizadoEm)}` : ""}`
                          : c.origem === "servidor"
                            ? "Vem do servidor"
                            : "Não configurada"}
                      </span>
                    </div>
                    <Formulario acao={acaoSalvarApi.bind(null, c.nome)} textoBotao="Salvar" textoEnviando="…" variante="secundario" className="flex flex-wrap items-start gap-2 [&_button]:px-3 [&_button]:py-1.5 [&_button]:text-sm [&>p]:w-full">
                      <input
                        name="valor"
                        type={c.secreta ? "password" : "text"}
                        autoComplete="off"
                        placeholder={c.visivel || c.exemplo || "Cole aqui"}
                        aria-label={c.rotulo}
                        className="min-w-0 flex-1 rounded-campo border-2 border-contorno bg-superficie-2 px-3 py-1.5 text-sm"
                      />
                    </Formulario>
                    {"onde" in c && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <a
                          href={c.onde}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border-2 border-contorno bg-acao px-3 py-0.5 text-xs font-bold text-[#211d3a] shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5"
                        >
                          Pegar a chave <ExternalLink aria-hidden className="size-3" strokeWidth={2.5} />
                        </a>
                        <span className="text-xs text-tinta-suave">{c.passo}</span>
                      </div>
                    )}
                    {c.origem && <SeloVerificacao v={verificadas[c.nome]} />}
                    {c.origem === "painel" && (
                      <Formulario acao={acaoSalvarApi.bind(null, c.nome)} textoBotao="Remover" textoEnviando="…" variante="discreto" className="mt-1 [&_button]:px-2 [&_button]:py-0.5 [&_button]:text-xs" confirmar={`Remover ${c.rotulo}?`}>
                        <input type="hidden" name="remover" value="1" />
                      </Formulario>
                    )}
                  </li>
                ))}
            </ul>
          </Painel>
        ))}
      </div>
    </>
  );
}

async function AbaAcessos({ eu }: { eu: { id: string; email: string } }) {
  const pessoas = await listarAcessos(await db());
  const souDono = ehDono(eu.email);
  const campo = "w-full rounded-campo border-2 border-contorno bg-superficie-2 px-3 py-1.5 text-sm";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        {souDono ? (
          <Painel
            titulo="Criar acesso"
            descricao="Só você, o dono, cria acessos. Digite o e-mail por extenso duas vezes: é a sua aprovação escrita."
            faixa="amarelo"
          >
            <Formulario acao={acaoCriarAcesso} textoBotao="Criar acesso" textoEnviando="Criando…" className="space-y-3">
              <Campo rotulo="Nome da pessoa" name="nome" required autoComplete="off" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="E-mail (Gmail)" name="email" type="email" required autoComplete="off" placeholder="nome@gmail.com" />
                <Campo rotulo="Repita o e-mail por extenso" name="emailConfirmacao" type="email" required autoComplete="off" />
                <Campo
                  rotulo="Senha que a pessoa vai usar"
                  name="senha"
                  type="password"
                  required
                  minLength={SENHA_MINIMA}
                  autoComplete="new-password"
                  ajuda={`Mínimo ${SENHA_MINIMA} caracteres.`}
                />
                <Campo rotulo="Repita a senha" name="senhaConfirmacao" type="password" required autoComplete="new-password" />
                <Selecao
                  rotulo="Tipo de acesso"
                  name="papel"
                  defaultValue="total"
                  opcoes={[
                    ["total", "Acesso total (muda tudo, menos os acessos)"],
                    ["leitura", "Só leitura (vê tudo, não muda nada)"],
                  ]}
                />
              </div>
              <p className="text-xs text-tinta-suave">
                A pessoa também precisa estar liberada na Cloudflare Access, a porta da frente do site.
              </p>
            </Formulario>
          </Painel>
        ) : (
          <Painel titulo="Criar acesso" faixa="amarelo">
            <p className="text-sm text-tinta-suave">
              Só o dono (syndigital.br@gmail.com) cria, remove ou troca a senha de acessos.
            </p>
          </Painel>
        )}
        <Painel titulo="Online agora" descricao="Quem está com a SYN Central aberta neste momento." faixa="verde">
          <ListaOnline />
        </Painel>
      </div>

      <div className="space-y-4">
        <Painel titulo="Quem tem acesso" faixa="roxo">
          <ul className="space-y-3">
            {pessoas.map((p) => (
              <li key={p.id} className="rounded-xl border-2 border-linha p-2.5">
                <div className="flex items-center gap-3">
                  <Avatar nome={p.nome} foto={p.fotoUrl} tamanho="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      <span className="truncate">{p.nome}</span>
                      {p.dono ? (
                        <span className="rounded-full border-2 border-contorno bg-acao px-2 text-xs text-[#211d3a]">
                          Dono, acesso total
                        </span>
                      ) : (
                        <span className="rounded-full border-2 border-contorno bg-superficie-2 px-2 text-xs">{NOMES_PAPEL[p.papel]}</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-tinta-suave">
                      {p.email}, desde {dataHora(p.criadoEm).slice(0, 10)}
                    </p>
                  </div>
                </div>
                {souDono && !p.dono && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer font-bold text-tinta-suave hover:text-tinta">Trocar tipo de acesso, senha ou remover</summary>
                    <div className="mt-2">
                      <Formulario
                        acao={acaoMudarPapel.bind(null, p.id, p.papel === "leitura" ? "total" : "leitura")}
                        textoBotao={p.papel === "leitura" ? "Dar acesso total" : "Deixar só leitura"}
                        textoEnviando="…"
                        variante="secundario"
                      />
                    </div>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      <Formulario
                        acao={acaoSenhaDeOutro.bind(null, p.id)}
                        textoBotao="Trocar senha"
                        textoEnviando="…"
                        variante="secundario"
                        className="space-y-2 [&_button]:px-3 [&_button]:py-1 [&_button]:text-xs"
                      >
                        <input name="senha" type="password" required minLength={SENHA_MINIMA} placeholder="Senha nova" autoComplete="new-password" className={campo} aria-label={`Senha nova de ${p.nome}`} />
                        <input name="senhaConfirmacao" type="password" required placeholder="Repita a senha" autoComplete="new-password" className={campo} aria-label="Repita a senha" />
                      </Formulario>
                      <Formulario
                        acao={acaoRemoverAcesso.bind(null, p.id)}
                        textoBotao="Remover acesso"
                        textoEnviando="…"
                        variante="perigo"
                        className="space-y-2 [&_button]:px-3 [&_button]:py-1 [&_button]:text-xs"
                        confirmar={`Remover o acesso de ${p.email}?`}
                      >
                        <input name="confirmacao" required placeholder={p.email} autoComplete="off" className={campo} aria-label={`Digite ${p.email} para remover`} />
                      </Formulario>
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </Painel>
        <Painel titulo="Seus aparelhos" faixa="verde">
          <Formulario acao={acaoSairOutros} textoBotao="Sair dos outros aparelhos" textoEnviando="Saindo…" variante="perigo" confirmar="Desconectar sua conta de todos os outros aparelhos?">
            <p className="text-sm text-tinta-suave">Use se esqueceu a conta aberta em outro computador ou celular.</p>
          </Formulario>
        </Painel>
      </div>
    </div>
  );
}

/** Selo com o resultado da última verificação da chave. */
function SeloVerificacao({ v }: { v?: { ok: boolean | null; detalhe: string; verificadaEm: Date } }) {
  if (!v) {
    return <p className="mt-1 text-xs font-bold text-tinta-suave">Verificando… recarregue em instantes.</p>;
  }
  const [cor, titulo] =
    v.ok === true
      ? ["bg-secundaria text-[#211d3a]", "✓ Válida"]
      : v.ok === false
        ? ["bg-falha text-white", "✗ Inválida"]
        : ["bg-acao text-[#211d3a]", "? Não deu para conferir"];
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
      <span className={`rounded-full border-2 border-contorno px-2 py-0.5 font-bold ${cor}`}>{titulo}</span>
      <span className="text-tinta-suave">
        {v.detalhe} (conferida em {dataHora(v.verificadaEm)})
      </span>
    </p>
  );
}

async function AbaAparencia() {
  const banco = await db();
  const [cores, doAdmin, dosClientes] = await Promise.all([lerCores(banco), estiloAdmin(banco), estiloPadraoClientes(banco)]);
  return (
    <div className="space-y-4">
      <Painel
        titulo="Estilo do admin"
        faixa="verde"
        descricao="O jeito das peças deste painel: contorno, sombra, cantos e fonte. As cores continuam as da paleta (embaixo). Vale para todos que usam o admin."
      >
        <EscolherEstilo acao={acaoEstiloAdmin} atual={doAdmin} />
      </Painel>
      <Painel
        titulo="Estilo do painel dos clientes"
        faixa="roxo"
        descricao="O padrão do painel do cliente (clientes.syngroup.online). Dá para escolher um diferente para um cliente na aba “Acesso do cliente” dele."
      >
        <EscolherEstilo acao={acaoEstiloClientes} atual={dosClientes} textoBotao="Salvar estilo dos clientes" />
      </Painel>
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Painel
        titulo="Cores do painel"
        descricao="Vale para os dois sócios e, no futuro, para o painel dos clientes. O texto se ajusta sozinho para continuar legível."
        faixa="amarelo"
      >
        <EditorCores salvas={cores ?? PADRAO} personalizado={!!cores} paletas={PALETAS} />
      </Painel>
      <Painel titulo="Claro ou escuro" faixa="roxo" className="self-start">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-tinta-suave">Escuro é o padrão. Esta escolha é só deste navegador.</p>
          <div className="rounded-full border-2 border-contorno bg-superficie-2">
            <BotaoTema />
          </div>
        </div>
      </Painel>
    </div>
    </div>
  );
}

/**
 * Nichos e categorias: áreas das clínicas e categorias de receita/despesa dos lançamentos.
 * Adicionar, mudar o nome, mudar a ordem e remover (só o que não está em uso).
 */
async function AbaListas() {
  const banco = await db();
  const todas = await listarOpcoes(banco);
  const usos = new Map(await Promise.all(todas.map(async (o) => [o.id, await usoDaOpcao(banco, o.lista, o.valor)] as const)));
  const listas: Lista[] = ["area", "receita", "despesa"];
  const faixas = ["amarelo", "verde", "roxo"] as const;
  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-tinta-suave">
        Mudar o nome vale na hora em todo o painel. Remover só é possível quando nada usa o item; se estiver em uso, troque
        antes nos clientes ou nos lançamentos, ou só mude o nome.
      </p>
      <div className="grid gap-4 xl:grid-cols-3">
        {listas.map((lista, i) => {
          const itens = todas.filter((o) => o.lista === lista);
          const info = NOMES_LISTA[lista];
          return (
            <Painel key={lista} titulo={info.titulo} descricao={info.explica} faixa={faixas[i]}>
              <ul className="space-y-2">
                {itens.map((o, k) => {
                  const uso = usos.get(o.id) ?? 0;
                  const protegida = PROTEGIDAS[`${o.lista}:${o.valor}`];
                  const ondeUsa = lista === "area" ? (uso === 1 ? "cliente" : "clientes") : uso === 1 ? "lançamento" : "lançamentos";
                  return (
                    <li key={o.id} className="rounded-xl border-2 border-linha p-2">
                      <Formulario acao={acaoRenomearOpcao.bind(null, o.id)} textoBotao="Salvar" variante="secundario" className="flex flex-wrap items-center gap-2">
                        <input
                          name="nome"
                          defaultValue={o.nome}
                          required
                          maxLength={40}
                          aria-label={`Nome de ${o.nome}`}
                          className="min-w-0 flex-1 rounded-lg border-2 border-contorno bg-superficie px-2 py-1 text-sm"
                        />
                      </Formulario>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tinta-suave">
                        <span>{uso === 0 ? "sem uso" : `em uso: ${uso} ${ondeUsa}`}</span>
                        {protegida && <span title={protegida}>🔒 não pode ser removida</span>}
                        <span className="ml-auto flex items-center gap-1">
                          {k > 0 && <Formulario acao={acaoMoverOpcao.bind(null, o.id, -1)} textoBotao="↑" variante="discreto" className="inline" />}
                          {k < itens.length - 1 && (
                            <Formulario acao={acaoMoverOpcao.bind(null, o.id, 1)} textoBotao="↓" variante="discreto" className="inline" />
                          )}
                          {!protegida && uso === 0 && itens.length > 1 && (
                            <Formulario
                              acao={acaoRemoverOpcao.bind(null, o.id)}
                              textoBotao="Remover"
                              variante="perigo"
                              confirmar={`Remover “${o.nome}”?`}
                              className="inline"
                            />
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Formulario acao={acaoAdicionarOpcao.bind(null, lista)} textoBotao="Adicionar" className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  name="nome"
                  required
                  maxLength={40}
                  placeholder={`Nova ${info.item}`}
                  aria-label={`Nova ${info.item}`}
                  className="min-w-0 flex-1 rounded-lg border-2 border-contorno bg-superficie px-2 py-1.5 text-sm"
                />
              </Formulario>
            </Painel>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Comportamento da IA (24/11/2026): categorias (tom de voz, humanização…) com um texto escrito
 * pelos sócios. Vale para a IA de TODOS os clientes; vai antes do prompt de cada um, que continua
 * exatamente como foi escrito.
 */
async function AbaComportamento() {
  const cats = await lerComportamento(await db());
  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-tinta-suave">
        Aqui ficam os comportamentos da IA (tom de voz, humanização…). Os marcados como <strong>Padrão</strong> valem para todo
        cliente que não escolheu os próprios. Na aba IA de cada cliente dá para escolher outros (por exemplo, “Tom formal” para um
        e “Tom descontraído” para outro). Vai para a IA antes do prompt, que continua exatamente como foi escrito. Campo vazio não vai.
      </p>
      <div className="grid gap-4 xl:grid-cols-2">
        {cats.map((c) => (
          <Painel key={c.id} titulo={c.nome} faixa={c.ativo && c.texto.trim() ? "verde" : undefined}>
            <Formulario key={`${c.nome}|${c.texto}|${c.ativo}`} acao={acaoSalvarCategoria.bind(null, c.id)} textoBotao="Salvar" className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  name="nome"
                  defaultValue={c.nome}
                  required
                  maxLength={60}
                  aria-label="Nome da categoria"
                  className="min-w-0 flex-1 rounded-lg border-2 border-contorno bg-superficie px-2 py-1 font-bold"
                />
                <label className="flex items-center gap-1.5 text-sm font-bold">
                  <input type="checkbox" name="ativo" defaultChecked={c.ativo} className="size-4 accent-[var(--acao)]" /> Padrão
                </label>
              </div>
              <AreaTexto
                rotulo="Como a IA deve se comportar"
                name="texto"
                rows={5}
                defaultValue={c.texto}
                placeholder="ex.: Fale como uma pessoa da recepção: frases curtas, sem parecer robô, sem listas longas."
              />
            </Formulario>
            <div className="mt-2">
              <Formulario
                acao={acaoRemoverCategoria.bind(null, c.id)}
                textoBotao="Remover categoria"
                textoEnviando="Removendo…"
                variante="discreto"
                confirmar={`Remover a categoria “${c.nome}”? O texto dela deixa de ir para a IA.`}
              />
            </div>
          </Painel>
        ))}
      </div>
      <Painel titulo="Nova categoria">
        <Formulario acao={acaoAdicionarCategoria} textoBotao="Adicionar" className="flex flex-wrap items-end gap-3">
          <Campo rotulo="Nome" name="nome" required maxLength={60} placeholder="ex.: Emojis" className="min-w-0 flex-1" />
        </Formulario>
      </Painel>
    </div>
  );
}
