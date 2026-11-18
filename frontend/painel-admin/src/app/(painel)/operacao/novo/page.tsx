import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";
import { acaoNovoContato } from "../acoes";
import { CamposContato } from "../campos";

export default async function NovoContato() {
  await exigirAdmin();
  return (
    <>
      <Cabecalho
        titulo="Novo contato"
        acoes={
          <Link href="/operacao" className="pilula text-sm">
            Voltar para a Operação
          </Link>
        }
      />
      <Painel faixa="amarelo" className="max-w-3xl">
        <Formulario acao={acaoNovoContato} textoBotao="Salvar contato">
          <CamposContato />
        </Formulario>
      </Painel>
    </>
  );
}
