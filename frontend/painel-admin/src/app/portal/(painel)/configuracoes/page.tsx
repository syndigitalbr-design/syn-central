import { LogOut } from "lucide-react";
import { CampoFoto } from "@/components/campo-foto";
import { Formulario } from "@/components/formulario";
import { BotaoTema } from "@/components/tema";
import { Campo } from "@/components/ui";
import { SENHA_MINIMA_CLIENTE } from "@/lib/cliente/auth";
import { exigirCliente } from "@/lib/cliente/sessao";
import { sairDoPainelCliente } from "../../entrar/acoes";
import { acaoPerfilCliente, acaoSenhaCliente } from "./acoes";

/** Configurações do cliente: perfil (nome e foto), senha, tema claro/escuro e sair. */
export default async function ConfiguracoesCliente() {
  const c = await exigirCliente();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="font-titulo text-2xl font-extrabold tracking-tight">Configurações</h1>
      <section className="cartao space-y-3 p-5">
        <h2 className="font-titulo text-lg font-extrabold">Perfil</h2>
        <Formulario acao={acaoPerfilCliente} textoBotao="Salvar perfil">
          <CampoFoto nome={c.nome} fotoAtual={c.fotoUrl} />
          <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required maxLength={60} />
          <p className="text-sm text-tinta-suave">
            E-mail de acesso: <b>{c.email}</b>. Para trocar, fale com a SYN.
          </p>
        </Formulario>
      </section>
      <section className="cartao space-y-3 p-5">
        <h2 className="font-titulo text-lg font-extrabold">Trocar senha</h2>
        <Formulario acao={acaoSenhaCliente} textoBotao="Trocar senha" textoEnviando="Trocando…">
          <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Nova senha" name="nova" type="password" autoComplete="new-password" minLength={SENHA_MINIMA_CLIENTE} required ajuda={`Mínimo ${SENHA_MINIMA_CLIENTE} caracteres.`} />
            <Campo rotulo="Repita a nova senha" name="repetir" type="password" autoComplete="new-password" required />
          </div>
        </Formulario>
      </section>
      <section className="cartao flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-titulo text-lg font-extrabold">Claro ou escuro</h2>
          <p className="text-sm text-tinta-suave">Esta escolha vale só neste aparelho.</p>
        </div>
        <div className="rounded-full border-2 border-linha bg-superficie-2">
          <BotaoTema />
        </div>
      </section>
      <form action={sairDoPainelCliente} className="cartao flex items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-titulo text-lg font-extrabold">Sair</h2>
          <p className="text-sm text-tinta-suave">Fecha o acesso neste aparelho.</p>
        </div>
        <button type="submit" className="botao botao-perigo">
          <LogOut aria-hidden className="size-4" /> Sair
        </button>
      </form>
    </div>
  );
}
