import Link from "next/link";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { tokens as fmt, usd } from "@/lib/gasto-ia";
import { ehGrupo, numeroVisivel } from "@/lib/nome-contato";
import { ATALHOS_TOKENS, lerFiltroTokens, NOME_TIPO, nomeModelo, painelTokens, type Gasto } from "@/lib/tokens-painel";

const n = (v: number) => v.toLocaleString("pt-BR");
const dataBr = (s: string) => s.split("-").reverse().join("/");
const pct = (parte: number, todo: number) => (todo > 0 ? `${((parte / todo) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "0%");
const horaBr = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

type Quem = { contatoId: string | null; clinicaId: string | null; nome: string | null; telefone: string | null; grupo: string | null };
const nomeDe = (c: Quem) =>
  !c.contatoId ? "Sem conversa" : !c.telefone ? "Conversa apagada" : ehGrupo(c.telefone) ? `👥 ${c.grupo ?? c.nome ?? "Grupo do WhatsApp"}` : (c.nome ?? numeroVisivel(c.telefone));
const linkDe = (c: Quem) => (c.contatoId && c.telefone && c.clinicaId ? `/clinicas/${c.clinicaId}/conversas?${ehGrupo(c.telefone) ? "lista=grupos&" : ""}c=${c.contatoId}` : null);

/** Uma linha das listas: nome, barra (proporção do maior), quanto foi e a parte do total. */
function Linha({ href, nome, detalhe, g, valor, maior, soma }: { href: string | null; nome: string; detalhe?: ReactNode; g: Gasto; valor: (g: Gasto) => number; maior: number; soma: number }) {
  return (
    <li className="item-lista relative space-y-1 px-4 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0 font-bold">
          {href ? (
            <Link href={href} className="after:absolute after:inset-0 hover:underline">
              {nome}
            </Link>
          ) : (
            nome
          )}
        </span>
        <span className="text-sm tabular-nums">
          <b>{fmt(g.tokens)}</b> tokens · <b>{usd(g.micro)}</b> · {pct(valor(g), soma)}
        </span>
      </div>
      <div className="h-2 rounded-full bg-superficie-2" aria-hidden>
        <div className="h-full rounded-full bg-serie-1" style={{ width: `${maior > 0 && valor(g) > 0 ? Math.max(1, (valor(g) / maior) * 100) : 0}%` }} />
      </div>
      <p className="text-xs text-tinta-suave tabular-nums">
        {fmt(g.lidos)} lidos · {fmt(g.escritos)} escritos · {n(g.chamadas)} {g.chamadas === 1 ? "uso" : "usos"} · média de {fmt(Math.round(g.tokens / Math.max(1, g.chamadas)))} por uso
        {detalhe}
      </p>
    </li>
  );
}

/**
 * Dashboard → Tokens da IA (23/12/2026, pedido do Matheus: "centralizado onde mais gastou tokens,
 * controle fino"). Tudo vem do livro de gastos. Clicar numa linha (ou coluna do gráfico) filtra a tela.
 */
export default async function Tokens({ searchParams }: PageProps<"/dashboard/tokens">) {
  await exigirAdmin();
  const sp = await searchParams;
  const f = lerFiltroTokens(sp);
  const d = await painelTokens(await db(), f);
  const valor = (g: Gasto) => (f.por === "custo" ? g.micro : g.tokens);

  // o endereço de agora, trocando só o que mudou
  const atual: Record<string, string> = { cliente: f.cliente, tipo: f.tipo, modelo: f.modelo, por: f.por === "custo" ? "custo" : "" };
  if (f.atalho) atual.p = f.atalho;
  else if (f.periodo) Object.assign(atual, { de: f.periodo.de, ate: f.periodo.ate });
  const url = (troca: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ ...atual, ...troca }).filter(([, v]) => v));
    return `/dashboard/tokens${q.size ? `?${q}` : ""}`;
  };
  const textoPeriodo = !f.periodo ? "Desde o começo" : f.periodo.de === f.periodo.ate ? dataBr(f.periodo.de) : `${dataBr(f.periodo.de)} a ${dataBr(f.periodo.ate)}`;
  const filtros: [string, string][] = [];
  if (f.cliente) filtros.push([d.listaClientes.find((c) => c.id === f.cliente)?.nome ?? "Cliente", url({ cliente: "" })]);
  if (f.tipo) filtros.push([NOME_TIPO[f.tipo], url({ tipo: "" })]);
  if (f.modelo) filtros.push([nomeModelo(f.modelo), url({ modelo: "" })]);

  const variacao = (k: keyof Gasto) => {
    if (!d.antes || !d.antes[k]) return "";
    const v = Math.round(((d.total[k] - d.antes[k]) / d.antes[k]) * 100);
    return v === 0 ? "igual ao período anterior" : `${v > 0 ? "▲" : "▼"} ${Math.abs(v)}% que no período anterior`;
  };
  const cartoes: [string, string, string][] = [
    ["Tokens gastos", fmt(d.total.tokens), variacao("tokens")],
    ["Custo", usd(d.total.micro), variacao("micro")],
    ["Lidos pela IA", fmt(d.total.lidos), "prompt, base, histórico e mensagens"],
    ["Escritos pela IA", fmt(d.total.escritos), "as respostas (cada um custa mais que o lido)"],
    ["Vezes que a IA foi usada", n(d.total.chamadas), variacao("chamadas")],
    ["Média por uso", fmt(Math.round(d.total.tokens / Math.max(1, d.total.chamadas))), `${usd(Math.round(d.total.micro / Math.max(1, d.total.chamadas)))} cada uso`],
  ];
  const { colunas, porMes } = d.grafico;
  const pico = Math.max(0, ...colunas.map(valor));
  const rotulo = (c: string) => (porMes ? c.split("-").reverse().join("/") : `${c.slice(8)}/${c.slice(5, 7)}`);
  const fimDoMes = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
  const pulo = Math.ceil(colunas.length / 10);
  const maiorDe = (l: Gasto[]) => Math.max(0, ...l.map(valor));
  const soma = valor(d.total);
  const vazio = <p className="p-4 text-sm text-tinta-suave">Nenhum gasto com esses filtros.</p>;

  return (
    <div className="space-y-4">
      <section className="cartao space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm font-bold">Período:</span>
          {ATALHOS_TOKENS.map(([k, t]) => (
            <Link key={k} href={url({ p: k, de: "", ate: "" })} scroll={false} aria-current={f.atalho === k ? "page" : undefined} className="pilula px-3 text-sm">
              {t}
            </Link>
          ))}
        </div>
        {/* key: ao clicar num filtro, os campos mostram o filtro novo */}
        <form key={JSON.stringify(atual)} method="get" action="/dashboard/tokens" className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-bold">
            De
            <input type="date" name="de" defaultValue={f.periodo?.de ?? ""} className="mt-1 block rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal" />
          </label>
          <label className="text-sm font-bold">
            Até
            <input type="date" name="ate" defaultValue={f.periodo?.ate ?? ""} className="mt-1 block rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal" />
          </label>
          <label className="text-sm font-bold">
            Cliente
            <select name="cliente" defaultValue={f.cliente} className="mt-1 block max-w-56 rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal">
              <option value="">Todos os clientes</option>
              {d.listaClientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Uso
            <select name="tipo" defaultValue={f.tipo} className="mt-1 block max-w-56 rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal">
              <option value="">Todos os usos</option>
              {Object.entries(NOME_TIPO).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          {f.atalho && <input type="hidden" name="p" value={f.atalho} />}
          {f.modelo && <input type="hidden" name="modelo" value={f.modelo} />}
          {f.por === "custo" && <input type="hidden" name="por" value="custo" />}
          <button type="submit" className="botao botao-primario">
            Filtrar
          </button>
          <span className="flex items-center gap-1.5 pb-1">
            <span className="text-sm font-bold">Ver por:</span>
            <Link href={url({ por: "" })} scroll={false} aria-current={f.por === "tokens" ? "true" : undefined} className="pilula px-3 text-sm">
              Tokens
            </Link>
            <Link href={url({ por: "custo" })} scroll={false} aria-current={f.por === "custo" ? "true" : undefined} className="pilula px-3 text-sm">
              Dólares
            </Link>
          </span>
        </form>
        <div className="flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
          <span>
            Mostrando <b className="text-tinta">{textoPeriodo}</b>
          </span>
          {filtros.map(([t, h]) => (
            <Link key={t} href={h} scroll={false} className="pilula inline-flex items-center gap-1 px-2 text-sm" title="Tirar este filtro">
              {t} <X className="size-3.5" aria-label="tirar filtro" />
            </Link>
          ))}
        </div>
      </section>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cartoes.map(([t, v, x]) => (
          <li key={t} className="cartao p-3">
            <p className="text-xs font-bold text-tinta-suave">{t}</p>
            <p className="font-titulo text-2xl font-extrabold tabular-nums">{v}</p>
            <p className="text-xs text-tinta-suave">{x || "\u00a0"}</p>
          </li>
        ))}
      </ul>

      <Painel titulo={porMes ? "Mês a mês" : "Dia a dia"} descricao={`${f.por === "custo" ? "Dólares" : "Tokens"} por ${porMes ? "mês" : "dia"}. Passe o mouse para ver o valor e clique para abrir só aquele ${porMes ? "mês" : "dia"}.`}>
        {pico === 0 ? (
          vazio
        ) : (
          <div className="px-4 pb-3 pt-4">
            <p className="mb-1 text-xs text-tinta-suave tabular-nums">Maior {porMes ? "mês" : "dia"}: {f.por === "custo" ? usd(pico) : `${fmt(pico)} tokens`}</p>
            <div className="flex h-40 items-stretch gap-0.5 border-b-2 border-linha">
              {colunas.map((c, i) => (
                <Link
                  key={c.chave}
                  href={url(porMes ? { p: "", de: `${c.chave}-01`, ate: fimDoMes(c.chave) } : { p: "", de: c.chave, ate: c.chave })}
                  scroll={false}
                  aria-label={`${rotulo(c.chave)}: ${fmt(c.tokens)} tokens, ${usd(c.micro)}`}
                  className="group relative flex min-w-0 flex-1 items-end justify-center rounded-t hover:bg-superficie-2 focus-visible:bg-superficie-2"
                >
                  <span className="block w-full max-w-10 rounded-t bg-serie-1 group-hover:opacity-80" style={{ height: `${valor(c) > 0 ? Math.max(1.5, (valor(c) / pico) * 100) : 0}%` }} />
                  <span className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-campo border-2 border-contorno bg-superficie px-2 py-1 text-xs text-tinta tabular-nums group-hover:block group-focus-visible:block ${i < colunas.length / 2 ? "left-0" : "right-0"}`}>
                    <b className="block">{rotulo(c.chave)}</b>
                    {fmt(c.tokens)} tokens
                    <br />
                    {usd(c.micro)} · {n(c.chamadas)} {c.chamadas === 1 ? "uso" : "usos"}
                  </span>
                </Link>
              ))}
            </div>
            <div className="mt-1 flex gap-0.5 text-center text-[11px] text-tinta-suave tabular-nums" aria-hidden>
              {colunas.map((c, i) => (
                <span key={c.chave} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
                  {i % pulo === 0 ? <span className="inline-block">{rotulo(c.chave)}</span> : null}
                </span>
              ))}
            </div>
          </div>
        )}
      </Painel>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Painel faixa="roxo" titulo="Por cliente" descricao="Quem mais gastou no período. Clique para ver só este cliente.">
          {d.porCliente.length === 0 ? (
            vazio
          ) : (
            <ul className="divide-y divide-linha">
              {d.porCliente.map((c) => (
                <Linha
                  key={c.id ?? "sem"}
                  href={c.id && !f.cliente ? url({ cliente: c.id }) : null}
                  nome={c.nome}
                  g={c}
                  valor={valor}
                  maior={maiorDe(d.porCliente)}
                  soma={soma}
                  detalhe={
                    c.id ? (
                      <span className={`block ${c.limiteCentavos > 0 && c.gastoMesMicro >= c.limiteCentavos * 8000 ? "font-bold text-falha" : ""}`}>
                        {c.limiteCentavos > 0
                          ? `${c.gastoMesMicro >= c.limiteCentavos * 8000 ? "⚠️ " : ""}Limite do mês: ${usd(c.gastoMesMicro)} de ${usd(c.limiteCentavos * 10_000)} (${pct(c.gastoMesMicro, c.limiteCentavos * 10_000)}). Ao chegar nele, a IA para.`
                          : "Sem limite no mês"}
                      </span>
                    ) : null
                  }
                />
              ))}
            </ul>
          )}
        </Painel>

        <div className="space-y-4">
          <Painel faixa="amarelo" titulo="Por uso" descricao="No que a IA gastou. Áudio é cobrado por minuto: aparece em dólares, com zero tokens.">
            {d.porTipo.length === 0 ? (
              vazio
            ) : (
              <ul className="divide-y divide-linha">
                {d.porTipo.map((t) => (
                  <Linha key={t.tipo} href={f.tipo ? null : url({ tipo: t.tipo })} nome={NOME_TIPO[t.tipo]} g={t} valor={valor} maior={maiorDe(d.porTipo)} soma={soma} />
                ))}
              </ul>
            )}
          </Painel>
          <Painel faixa="verde" titulo="Por modelo de IA" descricao="Cada modelo tem um preço diferente por token.">
            {d.porModelo.length === 0 ? (
              vazio
            ) : (
              <ul className="divide-y divide-linha">
                {d.porModelo.map((m) => (
                  <Linha key={m.modelo} href={f.modelo ? null : url({ modelo: m.modelo })} nome={nomeModelo(m.modelo)} g={m} valor={valor} maior={maiorDe(d.porModelo)} soma={soma} />
                ))}
              </ul>
            )}
          </Painel>
        </div>
      </div>

      <Painel faixa="roxo" titulo="Conversas e grupos que mais gastaram" descricao="As 20 maiores. Clique para abrir a conversa. Os grupos contam a partir de 23/12/2026.">
        {d.conversas.length === 0 ? (
          vazio
        ) : (
          <ul className="divide-y divide-linha">
            {d.conversas.map((c) => (
              <Linha key={`${c.contatoId}-${c.clinicaId}`} href={linkDe(c)} nome={nomeDe(c)} g={c} valor={valor} maior={maiorDe(d.conversas)} soma={soma} detalhe={c.cliente ? ` · ${c.cliente}` : null} />
            ))}
          </ul>
        )}
      </Painel>

      <Painel titulo="Os usos mais pesados" descricao="As 15 vezes em que a IA mais gastou de uma vez só. Serve para achar prompt ou conversa grande demais.">
        {d.chamadas.length === 0 ? (
          vazio
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm tabular-nums">
              <thead className="border-b-2 border-contorno text-tinta-suave">
                <tr>
                  {["Quando", "Cliente", "Onde", "Uso", "Modelo"].map((h) => (
                    <th key={h} className="px-3 py-2 font-bold">{h}</th>
                  ))}
                  {["Lidos", "Escritos", "Custo"].map((h) => (
                    <th key={h} className="px-3 py-2 text-right font-bold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {d.chamadas.map((c) => {
                  const link = linkDe(c);
                  return (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap px-3 py-2">{horaBr(c.em)}</td>
                      <td className="px-3 py-2">{c.cliente ?? "—"}</td>
                      <td className="px-3 py-2">{link ? <Link href={link} className="font-bold underline">{nomeDe(c)}</Link> : nomeDe(c)}</td>
                      <td className="px-3 py-2">{NOME_TIPO[c.tipo]}</td>
                      <td className="px-3 py-2">{nomeModelo(c.modelo)}</td>
                      <td className="px-3 py-2 text-right">{n(c.lidos)}</td>
                      <td className="px-3 py-2 text-right">{n(c.escritos)}</td>
                      <td className="px-3 py-2 text-right font-bold">{usd(c.micro)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
      <p className="text-xs text-tinta-suave">Vem do livro de gastos da IA, que continua contando mesmo quando uma conversa é apagada.</p>
    </div>
  );
}
