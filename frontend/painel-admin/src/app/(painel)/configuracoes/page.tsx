import { Formulario } from "@/components/formulario";
import { BotaoTema } from "@/components/tema";
import { Cabecalho, Campo, Painel } from "@/components/ui";
import { SENHA_MINIMA } from "@/lib/auth/admins";
import { exigirAdmin } from "@/lib/auth/sessao";
import { acaoSalvarPerfil, acaoTrocarSenha } from "./acoes";
import { CampoFoto } from "./foto";

export default async function Configuracoes() {
  const admin = await exigirAdmin();
  return (
    <>
      <Cabecalho titulo="Configurações" descricao="Sua foto, seu nome, sua senha e a aparência." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Painel titulo="Perfil" descricao="A foto e o nome aparecem no “Olá” do menu.">
          <Formulario acao={acaoSalvarPerfil} textoBotao="Salvar perfil">
            <CampoFoto nome={admin.nome} fotoAtual={admin.fotoUrl} />
            <Campo rotulo="Nome" name="nome" defaultValue={admin.nome} required />
            <p className="text-sm text-tinta-suave">E-mail de acesso: {admin.email}</p>
          </Formulario>
        </Painel>

        <div className="space-y-6">
          <Painel titulo="Trocar senha" descricao="Depois de trocar, as outras sessões abertas são encerradas.">
            <Formulario acao={acaoTrocarSenha} textoBotao="Trocar senha" textoEnviando="Trocando…">
              <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
              <Campo
                rotulo="Nova senha"
                name="nova"
                type="password"
                autoComplete="new-password"
                minLength={SENHA_MINIMA}
                required
                ajuda={`Pelo menos ${SENHA_MINIMA} caracteres.`}
              />
              <Campo rotulo="Repita a nova senha" name="repetir" type="password" autoComplete="new-password" required />
            </Formulario>
          </Painel>

          <Painel titulo="Aparência">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-tinta-suave">Escuro é o padrão. A escolha fica salva neste navegador.</p>
              <div className="rounded-full border-2 border-contorno bg-superficie-2">
                <BotaoTema />
              </div>
            </div>
          </Painel>
        </div>
      </div>
    </>
  );
}
