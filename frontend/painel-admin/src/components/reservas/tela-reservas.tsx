import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight, UtensilsCrossed } from "lucide-react";
import { Formulario, type AcaoFormulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { Recolhivel } from "@/components/recolhivel";
import { telefone as formatarTelefone } from "@/lib/formato";
import { camposDaConfig, DIAS_SEMANA, NOME_STATUS, diaDe, diaLegivel, janelaDoDia, limiteNoDia, lugaresDoDia, pessoasTxt, somarDia, type Reserva } from "@/lib/reservas";
import type { dadosDaTela } from "@/lib/reservas-tela";

/**
 * Tela RESERVAS (18/12/2026, Rocks Pizzaria): a mesma no admin (Clientes → Reservas) e no painel do
 * cliente. Dia escolhido com a lista e a lotação, os próximos 7 dias, nova reserva, mudar, cancelar,
 * marcar quem chegou e a configuração (dias, lugares, lembrete). A reserva vale para o dia, sem horário (26/12/2026). Tudo ao vivo para todos.
 */
export type AcoesReservas = {
  criar: AcaoFormulario;
  alterar: (id: string) => AcaoFormulario;
  cancelar: (id: string) => AcaoFormulario;
  presenca: (id: string, status: "chegou" | "nao_veio" | "confirmada") => AcaoFormulario;
  fecharDia: (dia: string, fechar: boolean) => AcaoFormulario;
  config: AcaoFormulario;
  /** Limite de pessoas: o padrão e o de cada dia da semana. */
  limites: AcaoFormulario;
  /** Bistrô (sacada): limite por dia da semana e até que horas a mesa fica guardada. */
  bistro: AcaoFormulario;
  /** Limite só de uma data. */
  limiteDoDia: (dia: string) => AcaoFormulario;
  /** Só no admin: colar várias reservas de uma vez (as que estavam soltas no WhatsApp). */
  importar?: AcaoFormulario;
  /** Só no admin: tirar a aba Agenda e deixar a Reservas no lugar. */
  trocarAgenda?: (trocar: boolean) => AcaoFormulario;
};

type Dados = Awaited<ReturnType<typeof dadosDaTela>>;

const ORIGEM = { ia: "IA no WhatsApp", painel: "painel da SYN", cliente: "painel da empresa", grupo: "grupo do WhatsApp" } as const;
const COR_STATUS: Record<Reserva["status"], string> = {
  confirmada: "bg-acao/15 text-tinta",
  chegou: "bg-ok/20 text-tinta",
  nao_veio: "bg-atencao/20 text-tinta",
  cancelada: "bg-falha/15 text-tinta-suave line-through",
};

export function TelaReservas({ dados, acoes, endereco }: { dados: Dados; acoes: AcoesReservas; endereco: string }) {
  const { cfg, dia, hoje, lista, ocupados, limite, proximos, fuso } = dados;
  // o que a tela mostrava: o servidor só muda o que a pessoa mexeu, sem desfazer o do outro painel
  const veio = <input type="hidden" name="_veio" value={JSON.stringify(camposDaConfig(cfg))} readOnly />;
  const limiteProprio = cfg.lugaresData[dia];
  const janela = janelaDoDia(cfg, dia);
  const ateNoDia = janela && limiteNoDia(cfg, janela);
  const fechado = cfg.fechados.includes(dia);
  const fechadoNasDatas = !!cfg.fechadosDatas?.includes(dia);
  const pct = Math.min(100, Math.round((ocupados / Math.max(1, limite)) * 100));
  const ir = (d: string) => `${endereco}?dia=${d}`;
  const ativas = lista.filter((r) => r.status !== "cancelada");
  const canceladas = lista.filter((r) => r.status === "cancelada");

  return (
    <div className="space-y-4">
      {/* dia escolhido */}
      <Painel
        titulo={`Reservas de ${diaLegivel(dia)}${dia === hoje ? " (hoje)" : ""}`}
        descricao={fechadoNasDatas ? "Fechado neste dia: marcado em Datas especiais. Para abrir, tire a data de lá. As reservas que já existem continuam." : fechado ? "Dia fechado para novas reservas (as que já existem continuam)." : janela ? `A reserva vale para o dia, sem horário.${ateNoDia ? ` No próprio dia, a IA aceita até as ${ateNoDia}.` : ""}` : "Este dia não aceita reservas."}
        acoes={
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link scroll={false} href={ir(somarDia(dia, -1))} className="botao botao-secundario px-2 py-1" aria-label="Dia anterior">
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
            {dia !== hoje && (
              <Link scroll={false} href={ir(hoje)} className="botao botao-secundario px-3 py-1">
                Hoje
              </Link>
            )}
            <Link scroll={false} href={ir(somarDia(dia, 1))} className="botao botao-secundario px-2 py-1" aria-label="Próximo dia">
              <ChevronRight className="size-4" aria-hidden />
            </Link>
            {/* trocar o dia não mexe na rolagem: a tela fica onde está */}
            <Form action={endereco} scroll={false} className="flex items-center gap-1">
              <input key={dia} type="date" name="dia" defaultValue={dia} aria-label="Escolher o dia" className="rounded-lg border-2 border-contorno bg-superficie px-2 py-1" />
              <button type="submit" className="botao botao-secundario px-3 py-1">
                Ir
              </button>
            </Form>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span>
                <b className="text-lg">{ocupados}</b> de {limite} lugares ocupados · {((n) => (n === 1 ? "1 reserva" : `${n} reservas`))(ativas.filter((r) => !r.teste).length)}
                {dados.bistro && (
                  <span className="block text-tinta-suave">
                    Bistrô (sacada): <b className="text-tinta">{dados.bistro.feitas}</b>
                    {dados.bistro.limite === null ? (dados.bistro.feitas === 1 ? " reserva" : " reservas") : ` de ${dados.bistro.limite} reservas`}
                  </span>
                )}
              </span>
              {!fechadoNasDatas && <Formulario
                acao={acoes.fecharDia(dia, !fechado)}
                textoBotao={fechado ? "Abrir o dia para reservas" : "Fechar o dia para reservas"}
                variante="secundario"
                className="flex items-center gap-2 [&_button]:px-3 [&_button]:py-1 [&_button]:text-sm"
                semRascunho
                confirmar={fechado ? undefined : `A IA vai parar de aceitar reservas em ${diaLegivel(dia)}. Fechar?`}
              />}
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" aria-hidden>
              <div className={`h-full ${pct >= 100 ? "bg-falha" : pct >= 80 ? "bg-atencao" : "bg-ok"}`} style={{ width: `${pct}%` }} />
            </div>
            <Formulario
              key={`${dia}-${limiteProprio ?? ""}`}
              acao={acoes.limiteDoDia(dia)}
              textoBotao="Salvar limite do dia"
              variante="secundario"
              className="mt-2 flex flex-wrap items-end gap-2 [&_button]:px-3 [&_button]:py-1.5 [&_button]:text-sm"
              semRascunho
            >
              <Campo
                rotulo={`Limite de pessoas só em ${diaLegivel(dia)}`}
                name="limite"
                type="number"
                min={1}
                max={5000}
                defaultValue={limiteProprio ?? ""}
                placeholder={`${lugaresDoDia({ ...cfg, lugaresData: {} }, dia)} (o normal)`}
                ajuda={limiteProprio ? "Este dia tem limite próprio. Para voltar ao normal, apague e salve." : "Vazio = o limite normal deste dia da semana."}
              />
            </Formulario>
          </div>

          {ativas.length === 0 ? (
            <p className="rounded-xl bg-superficie-2 p-3 text-sm text-tinta-suave">Nenhuma reserva neste dia.</p>
          ) : (
            <ul className="space-y-2">
              {ativas.map((r) => (
                <LinhaReserva key={r.id} r={r} fuso={fuso} acoes={acoes} />
              ))}
            </ul>
          )}
          {canceladas.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-bold text-tinta-suave">Canceladas ({canceladas.length})</summary>
              <ul className="mt-2 space-y-1">
                {canceladas.map((r) => (
                  <li key={r.id} className="text-tinta-suave">
                    <s>
                      {r.nome} · {pessoasTxt(r.pessoas)}
                    </s>{" "}
                    {r.teste ? "🧪 " : ""}· cód {r.codigo}
                    {r.motivo ? ` · ${r.motivo}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </Painel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Painel titulo="Nova reserva" descricao="Para quem ligou ou veio pessoalmente. Confere a lotação e o grupo recebe o aviso.">
          <Formulario acao={acoes.criar} textoBotao="Fazer reserva" textoEnviando="Reservando…" className="space-y-3" semRascunho>
            <CamposReserva dia={dia} />
          </Formulario>
        </Painel>

        <Painel titulo="Próximos dias" descricao="Lugares ocupados em cada noite. Clique para ver.">
          <ul className="grid gap-1.5 text-sm">
            {proximos.map((p) => (
              <li key={p.dia}>
                <Link
                  scroll={false}
                  href={ir(p.dia)}
                  className={`flex items-center justify-between rounded-lg border-2 px-3 py-1.5 hover:bg-superficie-2 ${p.dia === dia ? "border-tinta" : "border-linha"}`}
                >
                  <span className="font-bold">
                    {diaLegivel(p.dia)}
                    {p.dia === hoje ? " (hoje)" : ""}
                  </span>
                  <span className={!p.aberto ? "text-tinta-suave" : p.ocupados >= p.limite ? "font-bold text-falha" : ""}>
                    {!p.aberto ? "fechado" : p.ocupados >= p.limite ? `LOTADO (${p.ocupados} de ${p.limite})` : `${p.ocupados} de ${p.limite}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Painel>
      </div>

      <Painel
        titulo="Limite de pessoas por noite"
        descricao="Quantas pessoas cabem em reservas. A IA usa estes números: chegou no limite, ela não reserva mais nesse dia: avisa o cliente que as reservas acabaram e que, chegando perto da abertura, talvez tenha lugar. Não chama o responsável nem avisa o grupo."
      >
        <Formulario key={JSON.stringify([cfg.lugares, cfg.lugaresSemana])} acao={acoes.limites} textoBotao="Salvar limites" className="space-y-3" semRascunho>
          {veio}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Campo rotulo="Padrão" name="lugares" type="number" min={1} max={5000} required defaultValue={cfg.lugares} />
            {[1, 2, 3, 4, 5, 6, 0].map((i) => (
              <Campo key={i} rotulo={DIAS_SEMANA[i][0].toUpperCase() + DIAS_SEMANA[i].slice(1)} name={`limite_${i}`} type="number" min={1} max={5000} defaultValue={cfg.lugaresSemana[i] ?? ""} placeholder={`${cfg.lugares} (padrão)`} />
            ))}
          </div>
          <p className="text-sm text-tinta-suave">Dia vazio segue o padrão. Para mudar uma data só (ex.: um feriado), escolha o dia lá em cima e use “Limite de pessoas só em…”.</p>
        </Formulario>
      </Painel>

      <Painel
        titulo="Bistrô (sacada)"
        descricao="Para quem tem um lugar com regra própria. Conta as reservas com “Bistrô” ou “sacada” na observação. A IA avisa o cliente até que horas a mesa fica guardada, sem perguntar a hora dele. Completou: ela oferece outro lugar do salão."
      >
        <Formulario key={JSON.stringify(cfg.bistro)} acao={acoes.bistro} textoBotao="Salvar bistrô" className="space-y-3" semRascunho>
          {veio}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 0].map((i) => (
              <Campo key={i} rotulo={DIAS_SEMANA[i][0].toUpperCase() + DIAS_SEMANA[i].slice(1)} name={`bistro_${i}`} type="number" min={1} max={5000} defaultValue={cfg.bistro?.semana[i] ?? ""} placeholder="sem limite próprio" />
            ))}
            <Campo rotulo="Mesa guardada até" name="bistro_ate" type="time" defaultValue={cfg.bistro?.ate ?? "18:30"} />
          </div>
          <p className="text-sm text-tinta-suave">Quantas reservas o bistrô aceita em cada dia (número de reservas, não de pessoas). As pessoas delas também contam no limite da noite. Tudo vazio = a casa não tem bistrô.</p>
        </Formulario>
      </Painel>

      {acoes.importar && (
        <Painel
          titulo="Colar várias reservas"
          descricao="Para subir de uma vez as reservas que já estavam combinadas (no WhatsApp, no caderno). Entram mesmo acima do máximo por reserva ou da lotação, não avisam o grupo e vão para o Google Agenda. Colar de novo não duplica."
        >
          <Recolhivel chave="reservas-importar" rotulo="Abrir">
            <Formulario acao={acoes.importar} textoBotao="Colocar as reservas" textoEnviando="Colocando…" variante="secundario" className="space-y-3" rascunhoId="reservas-importar">
              <AreaTexto
                rotulo="Uma reserva por linha"
                name="lista"
                rows={8}
                required
                placeholder={"23/12 | 20 pessoas | Amanda Oliveira | (15) 99791-0244 | lá fora\n22/12 | 4 pessoas | Aline | bistrô"}
                ajuda="Dia primeiro (sem ano = a próxima vez que esse dia chega). Depois, separado por | : pessoas, nome, telefone e observação, em qualquer ordem. Não precisa de horário."
              />
            </Formulario>
          </Recolhivel>
        </Painel>
      )}

      {acoes.trocarAgenda && (
        <Painel
          titulo={cfg.semAgenda ? "Este cliente usa Reservas no lugar dos horários" : "Este cliente é restaurante?"}
          descricao={
            cfg.semAgenda
              ? "A IA não marca horários comuns, só reserva mesa. A aba Agenda continua aqui só para o Google Agenda: com ele conectado, cada reserva aparece lá também."
              : "A IA para de marcar horários comuns e fica só com as reservas de mesa. A aba Agenda continua, para o Google Agenda mostrar as reservas. Nada é apagado."
          }
        >
          <Formulario
            key={String(cfg.semAgenda)}
            acao={acoes.trocarAgenda(!cfg.semAgenda)}
            textoBotao={cfg.semAgenda ? "Voltar a marcar horários comuns" : "Trocar Agenda por Reservas"}
            variante="secundario"
            className=""
            semRascunho
          >
            {null}
          </Formulario>
        </Painel>
      )}

      <div id="configuracao" className="scroll-mt-20">
      <Painel titulo="Configuração das reservas" descricao="Vale igual no painel da SYN e no da empresa: o que um muda aparece para o outro em segundos." faixa="roxo">
        <Recolhivel chave="reservas-config" rotulo="Configuração">
          <Formulario key={JSON.stringify(cfg)} acao={acoes.config} textoBotao="Salvar configuração" variante="secundario" className="space-y-4" rascunhoId="reservas-config">
            {veio}
            <fieldset>
              <legend className="mb-1 text-sm font-bold">Dias que aceitam reserva (dia vazio = não aceita)</legend>
              <p className="mb-1 text-sm text-tinta-suave">1º campo: a hora em que a casa abre (o lembrete conta a partir dela). 2º campo: até que horas a IA ainda aceita reserva para o próprio dia. O cliente não escolhe horário.</p>
              <div className="divide-y-2 divide-dashed divide-linha">
                {DIAS_SEMANA.map((nome, i) => (
                  <div key={nome} className="grid grid-cols-[88px_1fr_1fr] items-center gap-3 py-2 sm:grid-cols-[110px_150px_150px]">
                    <span className="text-sm font-medium capitalize">{nome}</span>
                    <Campo rotulo={`${nome}: a casa abre às`} name={`d${i}_abre`} type="time" defaultValue={cfg.dias[i]?.abre ?? ""} className="[&>span:first-child]:sr-only" />
                    <Campo rotulo={`${nome}: aceita reserva até`} name={`d${i}_fecha`} type="time" defaultValue={cfg.dias[i]?.fecha ?? ""} className="[&>span:first-child]:sr-only" />
                  </div>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Campo rotulo="A IA reserva sozinha até (pessoas)" name="maxPorReserva" type="number" min={1} max={5000} required defaultValue={cfg.maxPorReserva} ajuda="Acima disso a IA não reserva: avisa o responsável no grupo de avisos e diz ao cliente que ele vai confirmar. A equipe reserva qualquer tamanho pelo painel." />
              <Campo rotulo="Parar de aceitar antes (horas)" name="antecedenciaH" type="number" min={0} step="0.5" required defaultValue={cfg.antecedenciaMin / 60} ajuda="Desconta da hora de cima. Ex.: 20:00 com 1 = a IA aceita reserva para hoje até as 19:00. 0 = até as 20:00." />
              <Campo rotulo="Aceitar até quantos dias à frente" name="diasAFrente" type="number" min={1} max={365} required defaultValue={cfg.diasAFrente} />
              <Campo rotulo="Lembrete ao cliente (horas antes)" name="lembreteHoras" type="number" min={0} max={72} required defaultValue={cfg.lembreteHoras} ajuda="Conta a partir da hora em que a casa abre. 0 = sem lembrete." />
            </div>
            <AreaTexto
              rotulo="Mesas da casa (opcional)"
              name="mesas"
              rows={2}
              defaultValue={cfg.mesas}
              placeholder="1 a 20 (4 lugares), 21 a 30 (6 lugares), 31"
              ajuda="Os números das mesas e quantas pessoas cabem em cada uma. Se o cliente pedir uma mesa já reservada, a IA sugere outra livre desta lista. Vazio = ela só pergunta se ele quer outro número."
            />
            <AreaTexto
              rotulo="Texto do lembrete"
              name="lembreteTexto"
              rows={3}
              defaultValue={cfg.lembreteTexto}
              ajuda="Use {nome}, {quando}, {pessoas} e {empresa}. Vai pelo WhatsApp para reservas feitas pela IA (ou de quem já conversou com a IA)."
            />
          </Formulario>
        </Recolhivel>
      </Painel>
      </div>
    </div>
  );
}

function CamposReserva({ dia, r, fuso }: { dia: string; r?: Reserva; fuso?: string }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Campo key={r ? "reserva" : dia} rotulo="Dia" name="data" type="date" required defaultValue={r ? diaDe(r.inicio, fuso) : dia} />
        <Campo rotulo="Pessoas" name="pessoas" type="number" min={1} required defaultValue={r?.pessoas ?? ""} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Campo rotulo="Nome" name="nome" required maxLength={80} defaultValue={r?.nome ?? ""} />
        <Campo rotulo="Telefone (opcional)" name="telefone" inputMode="tel" defaultValue={r?.telefone ? formatarTelefone(r.telefone) : ""} />
      </div>
      <Campo rotulo="Observação (opcional)" name="obs" maxLength={300} placeholder="aniversário, cadeirinha, área externa…" defaultValue={r?.obs ?? ""} />
    </>
  );
}

function LinhaReserva({ r, fuso, acoes }: { r: Reserva; fuso?: string; acoes: AcoesReservas }) {
  const pequeno = "flex [&_button]:px-3 [&_button]:py-1 [&_button]:text-sm";
  return (
    <li className={`rounded-xl border-2 p-3 ${r.teste ? "border-dashed border-linha" : r.status === "chegou" ? "border-ok" : "border-contorno"}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <UtensilsCrossed className="size-4 text-tinta-suave" aria-hidden />
        <b className="text-lg">{r.nome}</b>
        <span>· {pessoasTxt(r.pessoas)}</span>
        {r.telefone && <span className="text-sm text-tinta-suave">{formatarTelefone(r.telefone)}</span>}
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold ${COR_STATUS[r.status]}`}>{NOME_STATUS[r.status]}</span>
        {r.teste && <span className="rounded-full bg-superficie-2 px-2 py-0.5 text-xs font-bold">🧪 teste (não ocupa lugar)</span>}
      </div>
      {r.obs && <p className="mt-1 text-sm">📝 {r.obs}</p>}
      <p className="mt-1 text-xs text-tinta-suave">
        Código {r.codigo} · feita por {ORIGEM[r.origem]}
      </p>
      <div className="mt-2 flex flex-wrap items-start gap-2">
        {r.status === "confirmada" ? (
          <>
            <Formulario acao={acoes.presenca(r.id, "chegou")} textoBotao="Chegou" variante="secundario" className={pequeno} semRascunho />
            <Formulario acao={acoes.presenca(r.id, "nao_veio")} textoBotao="Não veio" variante="discreto" className={pequeno} semRascunho />
          </>
        ) : (
          <Formulario acao={acoes.presenca(r.id, "confirmada")} textoBotao="Voltar para confirmada" variante="discreto" className={pequeno} semRascunho />
        )}
        <details className="w-full sm:w-auto">
          <summary className="botao botao-secundario cursor-pointer px-3 py-1 text-sm">Mudar</summary>
          <div className="mt-2 rounded-xl bg-superficie-2 p-3">
            <Formulario acao={acoes.alterar(r.id)} textoBotao="Salvar mudança" className="space-y-2" semRascunho>
              <CamposReserva dia="" r={r} fuso={fuso} />
            </Formulario>
          </div>
        </details>
        <details className="w-full sm:w-auto">
          <summary className="botao botao-perigo cursor-pointer px-3 py-1 text-sm">Cancelar</summary>
          <div className="mt-2 rounded-xl bg-superficie-2 p-3">
            <Formulario acao={acoes.cancelar(r.id)} textoBotao="Cancelar esta reserva" variante="perigo" className="space-y-2" semRascunho confirmar={`Cancelar a reserva de ${r.nome}? O grupo recebe o aviso.`}>
              <Campo rotulo="Motivo (opcional)" name="motivo" maxLength={160} />
            </Formulario>
          </div>
        </details>
      </div>
    </li>
  );
}

