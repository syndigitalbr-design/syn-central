import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Campo, Painel, Selecao } from "@/components/ui";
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
        Voltar para clínicas
      </Link>
      <div className="mt-2">
        <Cabecalho titulo="Nova clínica" descricao="Ao salvar, o painel já cria o WhatsApp dela na Evolution e a pasta e o fluxo no n8n. Depois é só escanear o QR Code." />
      </div>
      <Painel className="max-w-xl">
        <Formulario acao={novaClinica} textoBotao="Cadastrar clínica" textoEnviando="Cadastrando…">
          <Campo rotulo="Nome da clínica" name="nome" required autoFocus placeholder="Ex.: Clínica Sorriso" />
          <Campo
            rotulo="WhatsApp da clínica (o número que vai atender)"
            name="numeroWhatsapp"
            required
            inputMode="tel"
            placeholder="11 99999-0000"
            ajuda="A Evolution confere se o número tem WhatsApp antes de criar. Depois é só conectar o celular desse número."
          />
          <Selecao rotulo="Área" name="nicho" opcoes={areas.map((o) => [o.valor, o.nome])} />
          <Campo rotulo="Responsável" name="responsavel" placeholder="Quem fala com a gente na clínica" />
          <Campo rotulo="Telefone do responsável" name="telefone" inputMode="tel" />
        </Formulario>
      </Painel>
    </>
  );
}
