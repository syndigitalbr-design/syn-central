import { ExternalLink } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel, Selecao } from "@/components/ui";
import { NOME_PAINEL, nivelDoPlano, PLANOS_PAINEL } from "@/lib/cliente/planos";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { listarAcessosCliente, SENHA_MINIMA_CLIENTE } from "@/lib/cliente/auth";
import { dataHora } from "@/lib/formato";
import { lerConfigLimites, lerLimitesSalvosDoCliente, usoDeHoje } from "@/lib/limites-plano";
import { AreaTexto } from "@/components/ui";
import { acaoCriarAcessoCliente, acaoLimitesDoCliente, acaoPlanoDoCliente, acaoRedefinirSenhaCliente, acaoRemoverAcessoCliente } from "./acoes";

const ENDERECO_CLIENTE = "https://clientes.syngroup.online";

/**
 * Acesso do cliente (25/11/2026): logins do PAINEL DO CLIENTE (clientes.syngroup.online) desta
 * clínica. A SYN cria, troca a senha e remove. Cada login só vê esta clínica.
 */
export default async function AbaAcessoCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const acessos = await listarAcessosCliente(await db(), id);
  const [uso, salvos, cfgLimites] = await Promise.all([usoDeHoje(await db(), id), lerLimitesSalvosDoCliente(await db(), id), lerConfigLimites(await db())]);
  const doPlano = cfgLimites.planos[uso.nivel];
  const qtd = (n: number, s: string) => (n ? `${n} ${s}` : "sem limite");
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

      <Painel
        titulo="Plano do cliente"
        descricao="Define o que o painel do cliente libera. START: painel básico (relatório básico). PRO: + relatório completo com dashboard. ELITE e PERSONALIZADO: tudo, com CRM e follow-up. O que o plano não libera aparece com cadeado e o convite para mudar de plano. Sem plano: tudo liberado."
      >
        <Formulario acao={acaoPlanoDoCliente.bind(null, id)} textoBotao="Salvar plano" variante="secundario" className="flex flex-wrap items-end gap-2">
          <Selecao
            rotulo="Plano"
            name="plano"
            defaultValue={c.plano ?? ""}
            opcoes={[
              ["", "Sem plano (tudo liberado)"],
              ...PLANOS_PAINEL.map((p): [string, string] => [p, `${p} · ${NOME_PAINEL[nivelDoPlano(p)].toLowerCase()}`]),
              // nome antigo, digitado à mão antes da lista (ex.: "Professional"): continua aparecendo
              ...(c.plano && !(PLANOS_PAINEL as readonly string[]).includes(c.plano) ? [[c.plano, `${c.plano} (nome antigo · ${NOME_PAINEL[nivelDoPlano(c.plano)].toLowerCase()})`] as [string, string]] : []),
            ]}
          />
        </Formulario>
      </Painel>

      <Painel
        titulo="Limite do plano (por dia)"
        faixa="roxo"
        descricao="Quantas pessoas a IA atende por dia e quantas respostas cada uma recebe. Quando acaba, a pessoa recebe o recado uma vez e a conversa fica para a equipe até o dia seguinte. Campo vazio = segue o plano."
      >
        <div id="limites" className="mb-3 scroll-mt-24 rounded-xl bg-superficie-2 p-3 text-sm">
          <p>
            <b>Hoje:</b> {uso.semLimite ? `sem limite (${uso.plano})` : `${uso.pessoas}${uso.contatosDia ? ` de ${uso.contatosDia}` : ""} pessoas atendidas pela IA · até ${qtd(uso.respostasPorContato, "respostas")} por pessoa`}
            {uso.barradas > 0 && <span className="font-bold text-falha"> · {uso.barradas} ficaram para a equipe</span>}
          </p>
          <p className="text-tinta-suave">
            O plano {uso.plano} dá {qtd(doPlano.contatosDia, "pessoas")} por dia e {qtd(doPlano.respostasPorContato, "respostas")} por pessoa (muda para todos em Configurações → Planos e limites).
          </p>
        </div>
        <Formulario acao={acaoLimitesDoCliente.bind(null, id)} textoBotao="Salvar limite do cliente" variante="secundario" className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Pessoas por dia (só este cliente)" name="contatosDia" type="number" min={0} defaultValue={salvos.contatosDia ?? ""} placeholder={`do plano: ${doPlano.contatosDia || "sem limite"}`} />
          <Campo rotulo="Respostas por pessoa (só este cliente)" name="respostasPorContato" type="number" min={0} defaultValue={salvos.respostasPorContato ?? ""} placeholder={`do plano: ${doPlano.respostasPorContato || "sem limite"}`} />
          <div className="sm:col-span-2">
            <AreaTexto rotulo="Recado deste cliente (vazio = o padrão)" name="recado" rows={2} defaultValue={salvos.recado ?? ""} placeholder={cfgLimites.recado} />
          </div>
        </Formulario>
      </Painel>

      {/* um login por cliente (03/12/2026): com login criado, não aparece para criar outro */}
      {acessos.length === 0 && (
      <Painel titulo="Novo login" descricao={`A pessoa entra com este e-mail e esta senha (mínimo ${SENHA_MINIMA_CLIENTE} caracteres). Mande para ela por um canal seguro.`}>
        <Formulario acao={acaoCriarAcessoCliente.bind(null, id)} textoBotao="Criar acesso" className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Nome" name="nome" required maxLength={80} placeholder="ex.: Dra. Ana" />
          <Campo rotulo="E-mail" name="email" type="email" required autoComplete="off" />
          <Campo rotulo="Senha" name="senha" type="text" minLength={SENHA_MINIMA_CLIENTE} required autoComplete="off" />
        </Formulario>
      </Painel>
      )}
    </div>
  );
}
