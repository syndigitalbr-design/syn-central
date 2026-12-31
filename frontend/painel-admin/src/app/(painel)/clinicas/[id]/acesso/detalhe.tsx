import { and, count, desc, eq, inArray, max } from "drizzle-orm";
import { Check, ExternalLink, Lock } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel, Selecao } from "@/components/ui";
import { NOME_PAINEL, nivelDoPlano, PLANOS_PAINEL, temAcesso, type RecursoPainel } from "@/lib/cliente/planos";
import { db } from "@/db";
import { clinicaWhatsapp, sessoesCliente, usuariosCliente } from "@/db/schema";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { listarAcessosCliente, SENHA_MINIMA_CLIENTE } from "@/lib/cliente/auth";
import { dataHora, telefone } from "@/lib/formato";
import { lerConfigLimites, lerLimitesSalvosDoCliente, usoDeHoje } from "@/lib/limites-plano";
import { AreaTexto } from "@/components/ui";
import { ehTeste, lerDiasTestePadrao, lerTeste, nomeDoPlano, nomeDoTeste, PLANO_TESTE, situacaoTeste } from "@/lib/teste-gratis";
import { lerFimDoTeste, temFimDoTeste } from "@/lib/teste-gratis-fim";
import { acaoCriarAcessoCliente, acaoLimitesDoCliente, acaoPlanoDoCliente, acaoFimDoTeste, acaoTesteGratis, acaoRedefinirSenhaCliente, acaoRemoverAcessoCliente } from "./acoes";

const ENDERECO_CLIENTE = "https://clientes.syngroup.online";

/** O que o painel do cliente tem (sempre) e o que depende do plano. */
const PARTES: { nome: string; recurso?: RecursoPainel }[] = [
  { nome: "Início (números do dia e do mês)" },
  { nome: "Conversas" },
  { nome: "WhatsApp (reconectar pelo QR Code)" },
  { nome: "Configurações" },
  { nome: "Relatório completo (comparação, velocidade IA x equipe, planilha)", recurso: "relatorioCompleto" },
  { nome: "Painéis BI", recurso: "bi" },
  { nome: "CRM", recurso: "crm" },
  { nome: "Follow-up automático", recurso: "followup" },
];
const NOME_WHATS: Record<string, string> = { conectado: "Conectado", conectando: "Conectando…", desconectado: "Desconectado", sem_instancia: "Não criado" };

/** Há quanto tempo, em português simples. */
function haQuanto(d: Date | null, agora: Date) {
  if (!d) return "nunca";
  const min = Math.round((agora.getTime() - d.getTime()) / 60_000);
  if (min < 2) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}

/**
 * Acesso de UM cliente ao painel do cliente (clientes.syngroup.online), completo: resumo (logins,
 * último acesso, aparelhos conectados, plano, WhatsApp, uso de hoje), o que o painel dele mostra e
 * os ajustes (logins, plano, limite). Usado em Configurações → Acessos → Clientes → Gerenciar e na
 * aba "Acesso do cliente" dentro do cliente (09/12/2026).
 */
export async function DetalheAcessoCliente({ id }: { id: string }) {
  const c = await clinicaDaRota(id);
  const banco = await db();
  const agora = new Date();
  const acessos = await listarAcessosCliente(banco, id);
  const ids = acessos.map((a) => a.id);
  const [uso, salvos, cfgLimites, sessoes, [whats], bloqueios, teste] = await Promise.all([
    usoDeHoje(banco, id),
    lerLimitesSalvosDoCliente(banco, id),
    lerConfigLimites(banco),
    ids.length
      ? banco
          .select({ usuarioId: sessoesCliente.usuarioId, n: count(), ultimoUso: max(sessoesCliente.ultimoUso) })
          .from(sessoesCliente)
          .where(inArray(sessoesCliente.usuarioId, ids))
          .groupBy(sessoesCliente.usuarioId)
      : Promise.resolve([] as { usuarioId: string; n: number; ultimoUso: Date | null }[]),
    banco.select({ status: clinicaWhatsapp.status, numero: clinicaWhatsapp.numero }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, id)),
    ids.length
      ? banco
          .select({ id: usuariosCliente.id, bloqueadoAte: usuariosCliente.bloqueadoAte, falhas: usuariosCliente.falhasLogin })
          .from(usuariosCliente)
          .where(and(eq(usuariosCliente.clinicaId, id), inArray(usuariosCliente.id, ids)))
          .orderBy(desc(usuariosCliente.criadoEm))
      : Promise.resolve([] as { id: string; bloqueadoAte: Date | null; falhas: number }[]),
    lerTeste(banco, id),
  ]);
  const emTeste = ehTeste(c.plano);
  const fimLigado = emTeste && temFimDoTeste(c.nome) ? (await lerFimDoTeste(banco, id)).ligado : null;
  const diasPadrao = await lerDiasTestePadrao(banco);
  const nomePlano = c.plano ? nomeDoPlano(c.plano, teste?.dias ?? diasPadrao) : null;
  const sitTeste = teste ? situacaoTeste(teste, agora) : null;
  const doPlano = emTeste ? cfgLimites.teste : cfgLimites.planos[uso.nivel];
  const qtd = (n: number, s: string) => (n ? `${n} ${s}` : "sem limite");
  const sessaoDe = (u: string) => sessoes.find((s) => s.usuarioId === u);
  const bloqueioDe = (u: string) => bloqueios.find((b) => b.id === u);
  const ultimo = acessos.reduce<Date | null>((m, a) => (a.ultimoLoginEm && (!m || a.ultimoLoginEm > m) ? a.ultimoLoginEm : m), null);
  const usoMaisRecente = sessoes.reduce<Date | null>((m, s) => (s.ultimoUso && (!m || s.ultimoUso > m) ? s.ultimoUso : m), null);
  const aparelhos = sessoes.reduce((t, s) => t + Number(s.n), 0);
  const nivel = nivelDoPlano(c.plano);
  const resumo: [string, string, string][] = [
    ["Logins", String(acessos.length), acessos.length ? (acessos.length === 1 ? "pessoa com login" : "pessoas com login") : "crie um abaixo"],
    ["Último acesso", haQuanto(ultimo, agora), ultimo ? dataHora(ultimo) : "ainda não entrou"],
    ["Usou o painel", haQuanto(usoMaisRecente, agora), `${aparelhos} ${aparelhos === 1 ? "aparelho conectado" : "aparelhos conectados"}`],
    ["Plano", nomePlano ?? "Sem plano", emTeste && sitTeste ? sitTeste.texto : c.plano ? NOME_PAINEL[nivel] : "tudo liberado"],
    ["WhatsApp", NOME_WHATS[whats?.status ?? "sem_instancia"], whats?.numero ? telefone(whats.numero) : "sem número"],
    ["IA hoje", uso.semLimite ? String(uso.pessoas) : `${uso.pessoas}${uso.contatosDia ? ` / ${uso.contatosDia}` : ""}`, uso.barradas ? `${uso.barradas} ficaram para a equipe` : "pessoas atendidas"],
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {resumo.map(([nome, valor, sub]) => (
          <div key={nome} className="cartao p-3">
            <p className="text-xs font-bold text-tinta-suave uppercase">{nome}</p>
            <p className="truncate font-titulo text-xl font-extrabold" title={valor}>
              {valor}
            </p>
            <p className="truncate text-xs text-tinta-suave" title={sub}>
              {sub}
            </p>
          </div>
        ))}
      </div>

      <Painel titulo="O que o painel dele mostra" descricao={`Pelo plano ${nomePlano ?? "(sem plano: tudo liberado)"}. Com cadeado, o cliente vê o convite para mudar de plano.`}>
        <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
          {PARTES.map((p) => {
            const ok = !p.recurso || temAcesso(c.plano, p.recurso);
            return (
              <li key={p.nome} className={`flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 ${ok ? "border-ok/40 bg-ok/10" : "border-linha text-tinta-suave"}`}>
                {ok ? <Check className="size-4 shrink-0 text-ok" aria-hidden /> : <Lock className="size-4 shrink-0" aria-hidden />}
                {p.nome}
              </li>
            );
          })}
        </ul>
      </Painel>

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
          // cliente cadastrado antes de 05/12/2026 (o login agora nasce no cadastro): cria aqui, uma vez só
          <div className="space-y-2">
            <p className="text-sm text-tinta-suave">Este cliente foi cadastrado antes de o login nascer junto. Crie o login dele uma vez só:</p>
            <Formulario acao={acaoCriarAcessoCliente.bind(null, id)} textoBotao="Criar login" className="grid gap-3 sm:grid-cols-3">
              <Campo rotulo="Nome" name="nome" required maxLength={80} defaultValue={c.responsavel ?? ""} placeholder="ex.: Dra. Ana" />
              <Campo rotulo="E-mail" name="email" type="email" required autoComplete="off" />
              <Campo rotulo="Senha" name="senha" type="text" minLength={SENHA_MINIMA_CLIENTE} required autoComplete="off" />
            </Formulario>
          </div>
        ) : (
          <ul className="divide-y-2 divide-dashed divide-linha">
            {acessos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-bold">{a.nome}</p>
                  <p className="text-sm break-all text-tinta-suave">{a.email}</p>
                  <p className="text-xs text-tinta-suave">
                    {a.ultimoLoginEm ? `Último login: ${dataHora(a.ultimoLoginEm)}` : "Ainda não entrou"}
                    {sessaoDe(a.id) ? ` · ${sessaoDe(a.id)!.n} ${Number(sessaoDe(a.id)!.n) === 1 ? "aparelho" : "aparelhos"} · usou ${haQuanto(sessaoDe(a.id)!.ultimoUso, agora)}` : ""}
                    {a.criadoEm ? ` · criado em ${dataHora(a.criadoEm).slice(0, 10)}` : ""}
                  </p>
                  {bloqueioDe(a.id)?.bloqueadoAte && bloqueioDe(a.id)!.bloqueadoAte! > agora && (
                    <p className="text-xs font-bold text-falha">Bloqueado por errar a senha até {dataHora(bloqueioDe(a.id)!.bloqueadoAte!)}. Trocar a senha libera.</p>
                  )}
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
              ...PLANOS_PAINEL.map((p): [string, string] => [p, `${p === PLANO_TESTE ? nomeDoTeste(teste?.dias ?? diasPadrao) : p} · ${NOME_PAINEL[nivelDoPlano(p)].toLowerCase()}`]),
              // nome antigo, digitado à mão antes da lista (ex.: "Professional"): continua aparecendo
              ...(c.plano && !(PLANOS_PAINEL as readonly string[]).includes(c.plano) ? [[c.plano, `${c.plano} (nome antigo · ${NOME_PAINEL[nivelDoPlano(c.plano)].toLowerCase()})`] as [string, string]] : []),
            ]}
          />
        </Formulario>
        {emTeste && (
          <div className={`mt-4 rounded-xl border-2 p-3 ${sitTeste?.terminou ? "border-falha bg-falha/10" : "border-contorno bg-superficie-2"}`}>
            <p className="font-titulo text-lg font-extrabold">
              Teste grátis: {sitTeste ? sitTeste.texto : "ainda não começou"}
            </p>
            {teste && (
              <p className="text-sm text-tinta-suave">
                Começou em {dataHora(teste.inicio)} · {sitTeste?.terminou ? "terminou" : "termina"} em <b className="text-tinta">{dataHora(teste.ate)}</b> ({teste.dias} {teste.dias === 1 ? "dia" : "dias"}, virando às {teste.hora})
              </p>
            )}
            <Formulario
              acao={acaoTesteGratis.bind(null, id)}
              textoBotao={teste ? "Salvar e recomeçar a contagem" : "Começar o teste"}
              variante="secundario"
              semRascunho
              className="mt-3 flex flex-wrap items-end gap-2"
            >
              <Campo rotulo="Quantos dias" name="dias" type="number" min={1} max={365} required defaultValue={teste?.dias ?? diasPadrao} />
              <Campo rotulo="Termina às (hora de Brasília)" name="hora" type="time" required defaultValue={teste?.hora ?? "18:00"} />
            </Formulario>
            <p className="mt-2 text-xs text-tinta-suave">
              A contagem recomeça a partir de hoje: o teste termina no último dia, na hora escolhida. Ex.: 3 dias e 18:00, salvo hoje, termina daqui a 3 dias às 18h.
            </p>
            {fimLigado !== null && (
              <div className="mt-4 border-t-2 border-dashed border-linha pt-3">
                <p className="font-bold">
                  Avisar nos grupos e desligar a IA no fim do teste: <span className={fimLigado ? "text-ok" : "text-falha"}>{fimLigado ? "ligado" : "desligado"}</span>
                </p>
                <p className="mb-2 text-sm text-tinta-suave">
                  {fimLigado
                    ? "Faltando 4, 3, 2 e 1 hora, os grupos de reserva recebem um aviso. Quando o teste acaba, a IA desliga sozinha."
                    : "Os grupos não recebem aviso e a IA continua atendendo depois que o teste acabar."}
                </p>
                <Formulario key={String(fimLigado)} acao={acaoFimDoTeste.bind(null, id, !fimLigado)} textoBotao={fimLigado ? "Desligar" : "Ligar"} variante="secundario" className="space-y-2" semRascunho />
              </div>
            )}
          </div>
        )}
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

    </div>
  );
}
