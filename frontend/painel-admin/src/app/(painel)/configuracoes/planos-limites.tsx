import Link from "next/link";
import { isNull } from "drizzle-orm";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicas } from "@/db/schema";
import { NOME_PLANO, type NivelPlano } from "@/lib/cliente/planos";
import { lerConfigLimites, usoDeHoje } from "@/lib/limites-plano";
import { lerDiasTestePadrao, nomeDoTeste } from "@/lib/teste-gratis";
import { acaoSalvarLimites } from "./acoes-limites";

const NIVEIS: NivelPlano[] = ["start", "pro", "elite"];

/**
 * Configurações → Planos e limites (04/12/2026). Quantas pessoas por dia a IA atende em cada plano e
 * quantas respostas cada pessoa recebe; o recado quando acaba; os textos dos avisos nos grupos.
 */
export async function AbaPlanosLimites() {
  const banco = await db();
  const [cfg, diasTeste] = await Promise.all([lerConfigLimites(banco), lerDiasTestePadrao(banco)]);
  const cls = await banco.select({ id: clinicas.id, nome: clinicas.nome }).from(clinicas).where(isNull(clinicas.excluidaEm));
  const usos = (await Promise.all(cls.map(async (c) => ({ ...c, uso: await usoDeHoje(banco, c.id) })))).filter((c) => !c.uso.semLimite).sort((a, b) => b.uso.pessoas / (b.uso.contatosDia || 1) - a.uso.pessoas / (a.uso.contatosDia || 1));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Painel
        titulo="Limite de cada plano (por dia)"
        faixa="roxo"
        descricao="Conta do zero todo dia à meia-noite (horário de Brasília). 0 = sem limite. Quem já foi atendido no dia continua até o limite de respostas dele; quem chega depois que as vagas acabaram recebe o recado e fica para a equipe."
      >
        <Formulario acao={acaoSalvarLimites} textoBotao="Salvar limites" className="space-y-4">
          <div className="grid gap-3">
            {NIVEIS.map((n) => (
              <fieldset key={n} className="grid grid-cols-2 gap-2 rounded-xl border-2 border-dashed border-linha p-3">
                <legend className="px-1 font-extrabold">{NOME_PLANO[n]}{n === "elite" ? " (e Personalizado)" : ""}</legend>
                <Campo rotulo="Pessoas por dia" name={`${n}_contatos`} type="number" min={0} defaultValue={cfg.planos[n].contatosDia} />
                <Campo rotulo="Respostas por pessoa" name={`${n}_respostas`} type="number" min={0} defaultValue={cfg.planos[n].respostasPorContato} />
              </fieldset>
            ))}
            {/* 09/12/2026: o teste grátis separado do ELITE, com os dias (o nome muda com eles) */}
            <fieldset className="grid grid-cols-2 gap-2 rounded-xl border-2 border-dashed border-acao p-3">
              <legend className="px-1 font-extrabold">{nomeDoTeste(diasTeste)}</legend>
              <Campo rotulo="Dias do teste" name="teste_dias" type="number" min={1} max={365} defaultValue={diasTeste} ajuda="Vale para o próximo cliente que entrar no teste. O nome do plano muda junto." className="col-span-2 sm:col-span-1" />
              <span className="hidden sm:block" />
              <Campo rotulo="Pessoas por dia" name="teste_contatos" type="number" min={0} defaultValue={cfg.teste.contatosDia} />
              <Campo rotulo="Respostas por pessoa" name="teste_respostas" type="number" min={0} defaultValue={cfg.teste.respostasPorContato} />
            </fieldset>
          </div>
          <Campo rotulo="Avisar o grupo quando chegar a (%)" name="avisarEm" type="number" min={1} max={99} defaultValue={cfg.avisarEm} ajuda="Ex.: 80 = com 8 de 10 pessoas atendidas, o grupo recebe “quase no fim”." />
          <AreaTexto rotulo="Recado para a pessoa quando o limite acaba" name="recado" rows={3} defaultValue={cfg.recado} ajuda="Vai uma vez só por pessoa por dia. Dá para trocar por cliente em Clínicas → Acesso." />
          <AreaTexto rotulo="Aviso no grupo: “quase no fim”" name="textoPerto" rows={4} defaultValue={cfg.textoPerto} ajuda="Pode usar: {cliente} {plano} {usados} {limite}" />
          <AreaTexto rotulo="Aviso no grupo: “acabou”" name="textoAtingido" rows={4} defaultValue={cfg.textoAtingido} ajuda="Pode usar: {cliente} {plano} {motivo} {contato} {usados} {limite}" />
        </Formulario>
      </Painel>

      <div className="space-y-4">
        <Painel titulo="Hoje, por cliente" faixa="verde" descricao="Só os clientes com limite. Ajuste de um cliente só: Clínicas → o cliente → Acesso.">
          {usos.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhum cliente com limite (sem plano, ELITE e Personalizado não têm).</p>
          ) : (
            <ul className="divide-y-2 divide-dashed divide-linha text-sm">
              {usos.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <Link href={`/clinicas/${c.id}/acesso#limites`} className="min-w-0 flex-1 font-bold underline">
                    {c.nome}
                  </Link>
                  <span className="text-tinta-suave">{c.uso.plano}{c.uso.ajustado ? " (ajustado)" : ""}</span>
                  <span className={c.uso.contatosDia && c.uso.pessoas >= c.uso.contatosDia ? "font-extrabold text-falha" : "font-bold"}>
                    {c.uso.pessoas}
                    {c.uso.contatosDia ? ` de ${c.uso.contatosDia}` : ""} pessoas
                  </span>
                  {c.uso.barradas > 0 && <span className="text-falha">· {c.uso.barradas} ficaram para a equipe</span>}
                </li>
              ))}
            </ul>
          )}
        </Painel>
        <Painel titulo="Avisos nos grupos" descricao="Dois lugares recebem os avisos de limite:">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>
              <b>Grupo de avisos do cliente</b>: marque “Limite do plano quase no fim” e “Limite do plano atingido” nos avisos do grupo (já vêm marcados).
            </li>
            <li>
              <b>Grupo da SYN</b>: crie ou ligue um grupo com a função “Limites dos planos (SYN, todos os clientes)”. Ele recebe de todos os clientes, bom para oferecer o plano acima.
            </li>
          </ul>
          <Link href="/controle/grupos" className="botao botao-secundario mt-3 inline-flex px-3 py-1.5 text-sm">
            Abrir Controle → Grupos
          </Link>
        </Painel>
      </div>
    </div>
  );
}
