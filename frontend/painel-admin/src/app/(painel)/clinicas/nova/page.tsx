import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Campo, Painel, Selecao } from "@/components/ui";
import { SENHA_MINIMA_CLIENTE } from "@/lib/cliente/auth";
import { exigirAdmin } from "@/lib/auth/sessao";
import { db } from "@/db";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { novaClinica } from "../acoes";

export default async function NovaClinica() {
  await exigirAdmin();
  const areas = (await nomesDasOpcoes(await db())).da("area");
  return (
    <>
      <Link href="/clinicas" className="pilula -ml-3 text-sm">
        Voltar para clientes
      </Link>
      <div className="mt-2">
        <Cabecalho titulo="Novo cliente" descricao="Ao salvar, o painel já cria o WhatsApp dele na Evolution e a pasta e o fluxo no n8n. Depois é só escanear o QR Code." />
      </div>
      <Painel className="max-w-xl">
        <Formulario acao={novaClinica} textoBotao="Cadastrar cliente" textoEnviando="Cadastrando…">
          <Campo rotulo="Nome da empresa" name="nome" required autoFocus placeholder="Ex.: Clínica Sorriso" />
          <Campo
            rotulo="WhatsApp da empresa (o número que vai atender)"
            name="numeroWhatsapp"
            required
            inputMode="tel"
            placeholder="11 99999-0000"
            ajuda="A Evolution confere se o número tem WhatsApp antes de criar. Depois é só conectar o celular desse número."
          />
          <Selecao rotulo="Área" name="nicho" opcoes={areas.map((o) => [o.valor, o.nome])} />
          <Campo rotulo="Responsável" name="responsavel" placeholder="Quem fala com a gente na empresa" />
          <Campo rotulo="Telefone do responsável" name="telefone" inputMode="tel" />
          <fieldset className="space-y-3 rounded-xl border-2 border-linha p-3">
            <legend className="px-1 text-sm font-bold">Login do painel do cliente (clientes.syngroup.online)</legend>
            <Campo rotulo="E-mail de login" name="loginEmail" type="email" required autoComplete="off" placeholder="dono@clinica.com.br" />
            <Campo rotulo="Senha" name="loginSenha" type="text" required minLength={SENHA_MINIMA_CLIENTE} autoComplete="off" ajuda={`Mínimo ${SENHA_MINIMA_CLIENTE} caracteres. Mande para o cliente por um canal seguro.`} />
          </fieldset>
        </Formulario>
      </Painel>
    </>
  );
}
