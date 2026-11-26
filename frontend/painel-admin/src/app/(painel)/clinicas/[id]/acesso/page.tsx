import { ExternalLink } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { listarAcessosCliente, SENHA_MINIMA_CLIENTE } from "@/lib/cliente/auth";
import { dataHora } from "@/lib/formato";
import { acaoCriarAcessoCliente, acaoEstiloDoCliente, acaoPlanoDoCliente, acaoRedefinirSenhaCliente, acaoRemoverAcessoCliente } from "./acoes";
import { EscolherEstilo } from "@/components/escolher-estilo";
import { estiloCliente } from "@/lib/estilo";

const ENDERECO_CLIENTE = "https://clientes.syngroup.online";

/**
 * Acesso do cliente (25/11/2026): logins do PAINEL DO CLIENTE (clientes.syngroup.online) desta
 * clínica. A SYN cria, troca a senha e remove. Cada login só vê esta clínica.
 */
export default async function AbaAcessoCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const [acessos, estilo] = await Promise.all([listarAcessosCliente(await db(), id), estiloCliente(await db(), id)]);
  return (
    <div className="space-y-6">
      <Painel
        titulo="Painel do cliente"
        faixa="verde"
        descricao={`Com um login daqui, a equipe de ${c.nome} entra em ${ENDERECO_CLIENTE.replace("https://", "")} e acompanha o atendimento: números do dia e do mês, as conversas, o WhatsApp (dá para reconectar pelo QR Code) e o relatório do mês. Mexer nas configurações continua sendo só no admin.`}
        acoes={
          <a href={ENDERECO_CLIENTE} target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1.5 text-sm">
            <ExternalLink aria-hidden className="size-4" /> Abrir
          </a>
        }
      >
        {acessos.length === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhum login ainda. Crie embaixo.</p>
        ) : (
          <ul className="divide-y-2 divide-dashed divide-linha">
            {acessos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-bold">{a.nome}</p>
                  <p className="text-sm break-all text-tinta-suave">{a.email}</p>
                  <p className="text-xs text-tinta-suave">{a.ultimoLoginEm ? `Último acesso: ${dataHora(a.ultimoLoginEm)}` : "Ainda não entrou"}</p>
                </div>
                <details className="text-sm">
                  <summary className="cursor-pointer font-bold underline">Trocar a senha</summary>
                  <Formulario acao={acaoRedefinirSenhaCliente.bind(null, id, a.id)} textoBotao="Salvar senha" variante="secundario" className="mt-2 flex flex-wrap items-end gap-2">
                    <Campo rotulo="Nova senha" name="senha" type="text" minLength={SENHA_MINIMA_CLIENTE} required autoComplete="off" />
                  </Formulario>
                </details>
                <Formulario
                  acao={acaoRemoverAcessoCliente.bind(null, id, a.id)}
                  textoBotao="Remover"
                  textoEnviando="Removendo…"
                  variante="discreto"
                  className=""
                  confirmar={`Remover o acesso de ${a.nome} (${a.email}) ao painel do cliente?`}
                />
              </li>
            ))}
          </ul>
        )}
      </Painel>

      <Painel titulo="Plano do cliente" descricao="O nome que aparece no cartão “Plano Atual”, no canto do painel do cliente (ex.: Professional). Vazio mostra “SYN”.">
        <Formulario acao={acaoPlanoDoCliente.bind(null, id)} textoBotao="Salvar plano" variante="secundario" className="flex flex-wrap items-end gap-2">
          <Campo rotulo="Plano" name="plano" maxLength={40} defaultValue={c.plano ?? ""} placeholder="ex.: Professional" />
        </Formulario>
      </Painel>

      <Painel
        titulo="Estilo do painel deste cliente"
        faixa="roxo"
        descricao="O jeito das peças no painel deste cliente (contorno, sombra, cantos, fonte). “Seguir o padrão” usa o escolhido em Configurações → Aparência para todos os clientes."
      >
        <EscolherEstilo acao={acaoEstiloDoCliente.bind(null, id)} atual={estilo.proprio ?? "padrao"} padrao={estilo.padrao} />
      </Painel>

      <Painel titulo="Novo login" descricao={`A pessoa entra com este e-mail e esta senha (mínimo ${SENHA_MINIMA_CLIENTE} caracteres). Mande para ela por um canal seguro.`}>
        <Formulario acao={acaoCriarAcessoCliente.bind(null, id)} textoBotao="Criar acesso" className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Nome" name="nome" required maxLength={80} placeholder="ex.: Dra. Ana" />
          <Campo rotulo="E-mail" name="email" type="email" required autoComplete="off" />
          <Campo rotulo="Senha" name="senha" type="text" minLength={SENHA_MINIMA_CLIENTE} required autoComplete="off" />
        </Formulario>
      </Painel>
    </div>
  );
}
