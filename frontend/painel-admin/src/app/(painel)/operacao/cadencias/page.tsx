import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { CANAIS_CADENCIA, leadsEmCadencia, listarCadencias, listarModelos } from "@/lib/crm-cadencias";
import { NOMES_TIPO } from "@/lib/crm-interacoes";
import { AbasOperacao } from "../abas";
import { acaoExcluirCadencia, acaoExcluirModelo, acaoPausarCadencia, acaoSalvarModelo, acaoTirarDaCadencia } from "../acoes";
import { EditorCadencia } from "./editor";

const CANAIS: [string, string][] = CANAIS_CADENCIA.map((c) => [c, NOMES_TIPO[c]]);
const campo = "w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";
const resumo = "cursor-pointer text-sm font-bold underline underline-offset-2";

function CamposModelo({ m }: { m?: { id: string; canal: string; nome: string; texto: string } }) {
  return (
    <>
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
        <label className="block text-sm font-bold">
          Canal
          <select name="canal" defaultValue={m?.canal ?? "whatsapp"} className={campo}>
            {CANAIS.map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-bold">
          Nome
          <input name="nome" required maxLength={80} defaultValue={m?.nome} className={campo} placeholder="Ex.: Segundo WhatsApp" />
        </label>
      </div>
      <label className="block text-sm font-bold">
        Texto
        <textarea name="texto" required maxLength={2000} rows={4} defaultValue={m?.texto} className={campo} />
      </label>
    </>
  );
}

/** Operação → Cadências (etapa 6): sequências de contato, quem está em cada uma e os modelos de mensagem. */
export default async function Cadencias() {
  await exigirAdmin();
  const banco = await db();
  const [cadencias, vinculos, modelos] = await Promise.all([listarCadencias(banco), leadsEmCadencia(banco), listarModelos(banco)]);

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Cadências: sequências prontas de contato. Cada passo vira tarefa na Agenda; se o lead responder, a cadência pausa sozinha." />
      <AbasOperacao atual="/operacao/cadencias" />
      {/* como funciona, em 4 passos (02/12/2026: pedido para explicar e deixar mais visual) */}
      <ol className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["1. Monte a sequência", "Ex.: Dia 0 WhatsApp de apresentação, Dia 2 ligação, Dia 5 WhatsApp com um caso, Dia 9 última mensagem."],
          ["2. Coloque os leads", "Na Prospecção ou nos Follow-ups, marque os leads e escolha a cadência. Ou pela ficha do lead."],
          ["3. Faça o passo do dia", "Cada passo vira uma tarefa no Hoje e na Agenda, já com a mensagem pronta para abrir no WhatsApp ou copiar."],
          ["4. Ela para sozinha", "Se o lead responder, a cadência pausa e ele vai para Respondeu. Nada é enviado sem vocês."],
        ].map(([t, d]) => (
          <li key={t} className="rounded-painel border-2 border-contorno bg-superficie p-3 shadow-[3px_3px_0_var(--sombra)]">
            <p className="font-extrabold">{t}</p>
            <p className="mt-1 text-sm text-tinta-suave">{d}</p>
          </li>
        ))}
      </ol>
      <div className="space-y-4">
        <Painel faixa="roxo" titulo="Cadências" descricao="Para colocar leads numa cadência: Prospecção ou Follow-ups (marque e escolha), ou a ficha do lead.">
          <ul className="space-y-3">
            {cadencias.map((c) => (
              <li key={c.id} className="rounded-xl border-2 border-linha p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-extrabold">
                    {c.nome}
                    {!c.ativa && <span className="ml-2 rounded-full bg-superficie-2 px-2 text-xs">desligada</span>}
                  </p>
                  <span className="text-xs text-tinta-suave">
                    {c.leadsAtivos} {c.leadsAtivos === 1 ? "lead em andamento" : "leads em andamento"}
                  </span>
                </div>
                <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                  {c.passos.map((p, i) => (
                    <span key={i} className="rounded-full border-2 border-linha px-2 py-0.5" title={p.texto}>
                      <b>Dia {p.dia}</b> · {NOMES_TIPO[p.canal]}
                    </span>
                  ))}
                </p>
                <details className="mt-2">
                  <summary className={resumo}>Editar</summary>
                  <div className="mt-2 space-y-3">
                    <EditorCadencia id={c.id} nome={c.nome} ativa={c.ativa} passos={c.passos} canais={CANAIS} />
                    <Formulario
                      acao={acaoExcluirCadencia.bind(null, c.id)}
                      textoBotao="Excluir cadência"
                      variante="perigo"
                      confirmar={`Excluir a cadência "${c.nome}"? Os leads saem dela e as tarefas ainda não feitas somem da Agenda.`}
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <details className="mt-3">
            <summary className={resumo}>+ Nova cadência</summary>
            <div className="mt-2">
              <EditorCadencia canais={CANAIS} />
            </div>
          </details>
        </Painel>

        <Painel faixa="amarelo" titulo={`Leads em cadência (${vinculos.length})`}>
          {vinculos.length === 0 ? (
            <p className="text-tinta-suave">Nenhum lead em cadência ainda.</p>
          ) : (
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-tinta-suave uppercase">
                    <th className="px-1 py-1">Lead</th>
                    <th className="px-1 py-1">Cadência</th>
                    <th className="px-1 py-1">Passo</th>
                    <th className="px-1 py-1">Situação</th>
                    <th className="px-1 py-1" />
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-dashed divide-linha">
                  {vinculos.map((v) => (
                    <tr key={v.id}>
                      <td className="px-1 py-2 font-bold">
                        <Link href={`/operacao?lead=${v.contatoId}`} className="hover:underline">
                          {v.empresa}
                        </Link>
                      </td>
                      <td className="px-1 py-2">{v.cadencia}</td>
                      <td className="px-1 py-2 tabular-nums">
                        {Math.min(v.passoAtual, v.total)}/{v.total}
                      </td>
                      <td className="px-1 py-2">
                        {v.terminou ? (
                          <span className="font-bold text-ok">Terminou</span>
                        ) : v.pausada ? (
                          <span className="font-bold text-tinta-suave">Pausada</span>
                        ) : (
                          <span className="font-bold">Em andamento</span>
                        )}
                      </td>
                      <td className="px-1 py-2">
                        <div className="flex justify-end gap-1.5 [&_button]:px-2.5 [&_button]:py-1 [&_button]:text-xs">
                          {!v.pausada && !v.terminou && <Formulario acao={acaoPausarCadencia.bind(null, v.id)} textoBotao="Pausar" textoEnviando="…" variante="secundario" className="" />}
                          <Formulario
                            acao={acaoTirarDaCadencia.bind(null, v.id)}
                            textoBotao="Tirar"
                            textoEnviando="…"
                            variante="discreto"
                            className=""
                            confirmar={`Tirar ${v.empresa} da cadência? As tarefas ainda não feitas somem da Agenda.`}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Painel>

        <Painel
          faixa="verde"
          titulo="Modelos de mensagem"
          descricao="Use {{nome}}, {{empresa}}, {{segmento}} e {{cidade}}: viram os dados do lead. Os botões abrem o WhatsApp/e-mail com o texto ou copiam; nada é enviado sozinho."
        >
          <ul className="space-y-3">
            {modelos.map((m) => (
              <li key={m.id} className="rounded-xl border-2 border-linha p-3">
                <p className="text-sm">
                  <span className="mr-2 rounded-full bg-superficie-2 px-2 py-0.5 text-xs font-bold">{NOMES_TIPO[m.canal]}</span>
                  <b>{m.nome}</b>
                </p>
                <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-tinta-suave">{m.texto}</p>
                <details className="mt-2">
                  <summary className={resumo}>Editar</summary>
                  <div className="mt-2 space-y-3">
                    <Formulario acao={acaoSalvarModelo} textoBotao="Salvar modelo" key={m.id}>
                      <CamposModelo m={m} />
                    </Formulario>
                    <Formulario acao={acaoExcluirModelo.bind(null, m.id)} textoBotao="Excluir modelo" variante="perigo" confirmar={`Excluir o modelo "${m.nome}"?`} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <details className="mt-3">
            <summary className={resumo}>+ Novo modelo</summary>
            <div className="mt-2">
              <Formulario acao={acaoSalvarModelo} textoBotao="Criar modelo">
                <CamposModelo />
              </Formulario>
            </div>
          </details>
        </Painel>
      </div>
    </>
  );
}
