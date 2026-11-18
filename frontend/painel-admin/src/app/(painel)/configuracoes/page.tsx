import Link from "next/link";
import { after } from "next/server";
import { asc } from "drizzle-orm";
import { Formulario } from "@/components/formulario";
import { ListaOnline } from "@/components/presenca";
import { BotaoTema } from "@/components/tema";
import { Avatar } from "@/components/avatar";
import { Cabecalho, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { admins } from "@/db/schema";
import { SENHA_MINIMA } from "@/lib/auth/admins";
import { exigirAdmin } from "@/lib/auth/sessao";
import { dataHora } from "@/lib/formato";
import { resumoChaves } from "@/lib/integracoes/chaves";
import { ultimasVerificacoes } from "@/lib/integracoes/verificar";
import { acaoSairOutros, acaoSalvarApi, acaoSalvarPerfil, acaoTrocarSenha, acaoVerificarGrupo } from "./acoes";
import { CampoFoto } from "./foto";
import { EditorCores } from "./cores";
import { lerCores, PADRAO, PALETAS } from "@/lib/tema";

const ABAS = [
  ["perfil", "Perfil e senha"],
  ["apis", "APIs"],
  ["acessos", "Acessos"],
  ["aparencia", "Aparência"],
] as const;
type Aba = (typeof ABAS)[number][0];

export default async function Configuracoes({ searchParams }: PageProps<"/configuracoes">) {
  const admin = await exigirAdmin();
  const { aba: abaUrl } = await searchParams;
  const aba: Aba = ABAS.some(([k]) => k === abaUrl) ? (abaUrl as Aba) : "perfil";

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
          <Painel titulo="Trocar senha" descricao="As outras sessões abertas são encerradas." faixa="verde">
            <Formulario acao={acaoTrocarSenha} textoBotao="Trocar senha" textoEnviando="Trocando…">
              <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Nova senha" name="nova" type="password" autoComplete="new-password" minLength={SENHA_MINIMA} required ajuda={`Mínimo ${SENHA_MINIMA} caracteres.`} />
                <Campo rotulo="Repita a nova senha" name="repetir" type="password" autoComplete="new-password" required />
              </div>
            </Formulario>
          </Painel>
        </div>
      )}

      {aba === "apis" && <AbaApis />}
      {aba === "acessos" && <AbaAcessos />}

      {aba === "aparencia" && <AbaAparencia />}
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

async function AbaAcessos() {
  const pessoas = await (await db())
    .select({ id: admins.id, nome: admins.nome, email: admins.email, fotoUrl: admins.fotoUrl, criadoEm: admins.criadoEm })
    .from(admins)
    .orderBy(asc(admins.nome));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Painel titulo="Online agora" descricao="Quem está com a SYN Central aberta neste momento. Atualiza sozinho." faixa="verde">
        <ListaOnline />
      </Painel>
      <div className="space-y-4">
        <Painel titulo="Quem tem acesso" faixa="amarelo">
          <ul className="space-y-2">
            {pessoas.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Avatar nome={p.nome} foto={p.fotoUrl} tamanho="size-9" />
                <div className="min-w-0">
                  <p className="truncate font-bold">{p.nome}</p>
                  <p className="truncate text-xs text-tinta-suave">{p.email}, desde {dataHora(p.criadoEm).slice(0, 10)}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-tinta-suave">Novos acessos são criados pelo terminal do servidor (veja infra/publicar-painel.md).</p>
        </Painel>
        <Painel titulo="Seus aparelhos" faixa="roxo">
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
  const cores = await lerCores(await db());
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Painel
        titulo="Cores do painel"
        descricao="Vale para os dois sócios e, no futuro, para o painel das clínicas. O texto se ajusta sozinho para continuar legível."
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
  );
}
