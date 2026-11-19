import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Campo, Painel, Selecao } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NICHOS } from "@/lib/clinicas";
import { novaClinica } from "../acoes";

export default async function NovaClinica() {
  await exigirAdmin();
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
          <Selecao rotulo="Área" name="nicho" opcoes={NICHOS.map(([v, t]) => [v, t])} />
          <Campo rotulo="Responsável" name="responsavel" placeholder="Quem fala com a gente na clínica" />
          <Campo rotulo="Telefone do responsável" name="telefone" inputMode="tel" />
        </Formulario>
      </Painel>
    </>
  );
}
