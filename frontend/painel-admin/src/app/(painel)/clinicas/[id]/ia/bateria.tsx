"use client";

import { useContext, useMemo, useState, useTransition } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  FlaskConical,
  History,
  Search,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import type { CategoriaTeste } from "@/lib/testes-ia-catalogo";

type Item = {
  id: string;
  categoria: string;
  mensagem: string;
  resposta: string | null;
  sinais: string[];
  erro: string | null;
  avaliacao: "aprovada" | "reprovada" | null;
  nota: string;
};
type Rodada = {
  id: string;
  criadoEm: Date | string;
  quem: string;
  custoMicrodolares: number;
  itens: Item[];
};
type Escolha = { categoria: string; mensagem: string };

const quando = (d: Date | string) =>
  new Date(d).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

function contar(r: Rodada) {
  const aprovadas = r.itens.filter((i) => i.avaliacao === "aprovada").length;
  const reprovadas = r.itens.filter((i) => i.avaliacao === "reprovada").length;
  const rodando = r.itens.filter((i) => i.resposta === null && !i.erro).length;
  return {
    aprovadas,
    reprovadas,
    rodando,
    sem: r.itens.length - aprovadas - reprovadas,
  };
}

/**
 * Testes da IA (03/12/2026, pedido do Matheus): escolher o que testar num catálogo grande (ou escrever),
 * ler cada resposta da IA de verdade e clicar Aprovar ou Reprovar; fechar a rodada e ver o histórico.
 */
export function BateriaIa({
  catalogo,
  maximo,
  rodadas,
  rodar,
  avaliar,
}: {
  catalogo: CategoriaTeste[];
  maximo: number;
  rodadas: Rodada[];
  rodar: (
    escolhidas: Escolha[],
  ) => Promise<{ ok: true; rodadaId: string } | { ok: false; erro: string }>;
  avaliar: (
    itemId: string,
    d: { avaliacao?: "aprovada" | "reprovada" | null; nota?: string },
  ) => Promise<Resultado>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [minhas, setMinhas] = useState("");
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [rodando, comecar] = useTransition();

  const chave = (c: string, m: string) => `${c}::${m}`;
  const escolhidas: Escolha[] = useMemo(
    () => [
      ...catalogo.flatMap((c) =>
        c.mensagens
          .filter((m) => marcadas.has(chave(c.id, m)))
          .map((m) => ({ categoria: c.nome, mensagem: m })),
      ),
      ...minhas
        .split("\n")
        .map((m) => m.trim())
        .filter(Boolean)
        .map((m) => ({ categoria: "Escrita por mim", mensagem: m })),
    ],
    [catalogo, marcadas, minhas],
  );
  const filtro = busca.trim().toLowerCase();
  const trocar = (k: string) =>
    setMarcadas((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const rodada = rodadas.find((r) => r.id === aberta) ?? null;

  return (
    <div className="space-y-5">
      {/* 1. escolher */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-extrabold">
            1. Escolha o que a IA vai responder
          </h3>
          <label className="ml-auto flex items-center gap-2 rounded-full border-2 border-contorno bg-superficie px-3 py-1">
            <Search aria-hidden className="size-4 text-tinta-suave" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Procurar mensagem…"
              className="w-44 bg-transparent text-sm outline-none"
            />
          </label>
        </div>
        <div className="grid items-start gap-2 lg:grid-cols-2">
          {catalogo.map((c) => {
            const visiveis = c.mensagens.filter(
              (m) => !filtro || m.toLowerCase().includes(filtro),
            );
            if (!visiveis.length) return null;
            const quantas = c.mensagens.filter((m) =>
              marcadas.has(chave(c.id, m)),
            ).length;
            const todas = quantas === c.mensagens.length;
            return (
              <details
                key={c.id}
                open={!!filtro}
                className="group rounded-xl border-2 border-linha bg-superficie"
              >
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 font-bold">
                  <ChevronDown
                    aria-hidden
                    className="size-4 transition group-open:rotate-180"
                  />
                  {c.nome}
                  <span className="ml-auto text-xs font-bold text-tinta-suave">
                    {quantas
                      ? `${quantas} de ${c.mensagens.length}`
                      : `${c.mensagens.length} mensagens`}
                  </span>
                </summary>
                <div className="space-y-1 border-t border-dashed border-linha px-3 py-2">
                  <button
                    type="button"
                    className="text-xs font-bold text-tinta-suave underline-offset-2 hover:underline"
                    onClick={() =>
                      setMarcadas((s) => {
                        const n = new Set(s);
                        for (const m of c.mensagens) {
                          if (todas) n.delete(chave(c.id, m));
                          else n.add(chave(c.id, m));
                        }
                        return n;
                      })
                    }
                  >
                    {todas ? "Desmarcar todas" : "Marcar todas"}
                  </button>
                  {visiveis.map((m) => (
                    <label
                      key={m}
                      className="flex cursor-pointer items-start gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-superficie-2"
                    >
                      <input
                        type="checkbox"
                        className="mt-1 size-4 shrink-0"
                        checked={marcadas.has(chave(c.id, m))}
                        onChange={() => trocar(chave(c.id, m))}
                      />
                      <span>{m}</span>
                    </label>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-bold">
            Ou escreva as suas (uma mensagem por linha)
          </span>
          <textarea
            value={minhas}
            onChange={(e) => setMinhas(e.target.value)}
            rows={3}
            placeholder={
              "Ex.: Vocês fazem clareamento a laser?\nTem horário pra domingo?"
            }
            className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-[15px]"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={
              rodando ||
              somenteLeitura ||
              !escolhidas.length ||
              escolhidas.length > maximo
            }
            onClick={() =>
              comecar(async () => {
                setErro("");
                const r = await rodar(escolhidas);
                if (!r.ok) return setErro(r.erro);
                setAberta(r.rodadaId);
                setMarcadas(new Set());
                setMinhas("");
              })
            }
            className="botao botao-primario inline-flex items-center gap-2"
          >
            <FlaskConical aria-hidden className="size-4" />
            {rodando
              ? "Mandando…"
              : `Testar ${escolhidas.length} ${escolhidas.length === 1 ? "mensagem" : "mensagens"}`}
          </button>
          {escolhidas.length > maximo && (
            <span className="text-sm font-bold text-falha">
              No máximo {maximo} por vez.
            </span>
          )}
          {!!escolhidas.length && (
            <button
              type="button"
              className="text-sm font-bold text-tinta-suave hover:underline"
              onClick={() => (setMarcadas(new Set()), setMinhas(""))}
            >
              Limpar escolha
            </button>
          )}
          <span className="text-xs text-tinta-suave">
            A IA responde de verdade (gasta poucos centavos), cada mensagem como
            um contato novo. Nada vai para o WhatsApp.
          </span>
        </div>
        {erro && (
          <p className="rounded-xl border-2 border-falha bg-falha/10 p-3 text-sm font-bold">
            {erro}
          </p>
        )}
      </section>

      {/* 2. a rodada aberta: ler e avaliar */}
      {rodada && (
        <RodadaAberta
          rodada={rodada}
          avaliar={avaliar}
          fechar={() => setAberta(null)}
          somenteLeitura={somenteLeitura}
        />
      )}

      {/* 3. histórico */}
      <section className="space-y-2">
        <h3 className="flex items-center gap-2 font-extrabold">
          <History aria-hidden className="size-4" /> Histórico de testes
        </h3>
        {!rodadas.length ? (
          <p className="text-sm text-tinta-suave">Nenhum teste ainda.</p>
        ) : (
          <ul className="divide-y divide-linha rounded-xl border-2 border-linha">
            {rodadas.map((r) => {
              const n = contar(r);
              return (
                <li
                  key={r.id}
                  className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm ${r.id === aberta ? "bg-superficie-2" : ""}`}
                >
                  <span className="font-bold tabular-nums">
                    {quando(r.criadoEm)}
                  </span>
                  <span className="text-tinta-suave">{r.quem}</span>
                  <span>{r.itens.length} mensagens</span>
                  <span className="text-ok">{n.aprovadas} aprovadas</span>
                  <span className="text-falha">{n.reprovadas} reprovadas</span>
                  {n.rodando > 0 ? (
                    <span className="text-tinta-suave">
                      {n.rodando} respondendo…
                    </span>
                  ) : (
                    n.sem > 0 && (
                      <span className="text-tinta-suave">
                        {n.sem} sem avaliar
                      </span>
                    )
                  )}
                  <button
                    type="button"
                    className="ml-auto font-bold underline-offset-2 hover:underline"
                    onClick={() => setAberta(r.id === aberta ? null : r.id)}
                  >
                    {r.id === aberta ? "Fechar" : "Abrir"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function RodadaAberta({
  rodada,
  avaliar,
  fechar,
  somenteLeitura,
}: {
  rodada: Rodada;
  avaliar: Parameters<typeof BateriaIa>[0]["avaliar"];
  fechar: () => void;
  somenteLeitura: boolean;
}) {
  const n = contar(rodada);
  return (
    <section className="space-y-3 rounded-2xl border-2 border-contorno bg-superficie-2/40 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="font-extrabold">
          2. Leia e avalie: rodada de {quando(rodada.criadoEm)}
        </h3>
        <span className="text-sm">
          <b className="text-ok">{n.aprovadas}</b> aprovadas ·{" "}
          <b className="text-falha">{n.reprovadas}</b> reprovadas · {n.sem} sem
          avaliar
          {n.rodando > 0 && ` · ${n.rodando} ainda respondendo…`}
        </span>
        <button
          type="button"
          onClick={fechar}
          className="ml-auto inline-flex items-center gap-1 rounded-full border-2 border-linha px-3 py-1 text-xs font-bold hover:border-tinta/40"
        >
          <X aria-hidden className="size-3.5" /> Fechar
        </button>
      </div>
      <ul className="grid gap-2 xl:grid-cols-2">
        {rodada.itens.map((i) => (
          <ItemTeste
            key={i.id}
            item={i}
            avaliar={avaliar}
            somenteLeitura={somenteLeitura}
          />
        ))}
      </ul>
    </section>
  );
}

function ItemTeste({
  item: i,
  avaliar,
  somenteLeitura,
}: {
  item: Item;
  avaliar: Parameters<typeof BateriaIa>[0]["avaliar"];
  somenteLeitura: boolean;
}) {
  const [salvando, comecar] = useTransition();
  const [nota, setNota] = useState(i.nota);
  const cor =
    i.avaliacao === "aprovada"
      ? "border-ok bg-ok/5"
      : i.avaliacao === "reprovada"
        ? "border-falha bg-falha/5"
        : "border-linha bg-superficie";
  const marcar = (a: "aprovada" | "reprovada") =>
    comecar(
      async () =>
        void (await avaliar(i.id, { avaliacao: i.avaliacao === a ? null : a })),
    );
  return (
    <li className={`space-y-2 rounded-xl border-2 p-3 text-sm ${cor}`}>
      <p className="text-[11px] font-bold tracking-wide text-tinta-suave uppercase">
        {i.categoria}
      </p>
      <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-tr-sm bg-ok/15 px-3 py-1.5">
        {i.mensagem}
      </p>
      {i.resposta === null && !i.erro ? (
        <p className="flex items-center gap-2 text-tinta-suave">
          <Bot aria-hidden className="size-4 animate-pulse" /> A IA está
          respondendo…
        </p>
      ) : i.erro ? (
        <p className="rounded-lg bg-falha/10 px-3 py-1.5 font-bold text-falha">
          {i.erro}
        </p>
      ) : (
        <div className="w-fit max-w-[95%] rounded-2xl rounded-tl-sm border border-linha bg-superficie px-3 py-1.5 whitespace-pre-line">
          {i.resposta || "(a IA não escreveu nada)"}
        </div>
      )}
      {i.sinais.length > 0 && (
        <p className="flex flex-wrap gap-1">
          {i.sinais.map((s) => (
            <span
              key={s}
              className="rounded-full bg-acao/20 px-2 py-0.5 text-[11px] font-bold"
            >
              {s}
            </span>
          ))}
        </p>
      )}
      {(i.resposta !== null || i.erro) && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={salvando || somenteLeitura}
            onClick={() => marcar("aprovada")}
            className={`inline-flex items-center gap-1 rounded-full border-2 px-3 py-1 text-xs font-bold ${i.avaliacao === "aprovada" ? "border-ok bg-ok text-white" : "border-linha hover:border-ok"}`}
          >
            {i.avaliacao === "aprovada" ? (
              <Check aria-hidden className="size-3.5" />
            ) : (
              <ThumbsUp aria-hidden className="size-3.5" />
            )}{" "}
            Aprovar
          </button>
          <button
            type="button"
            disabled={salvando || somenteLeitura}
            onClick={() => marcar("reprovada")}
            className={`inline-flex items-center gap-1 rounded-full border-2 px-3 py-1 text-xs font-bold ${i.avaliacao === "reprovada" ? "border-falha bg-falha text-white" : "border-linha hover:border-falha"}`}
          >
            <ThumbsDown aria-hidden className="size-3.5" /> Reprovar
          </button>
          <input
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            onBlur={() =>
              nota !== i.nota &&
              comecar(async () => void (await avaliar(i.id, { nota })))
            }
            disabled={somenteLeitura}
            placeholder="Nota (opcional): o que estava errado?"
            className="min-w-0 flex-1 rounded-full border-2 border-linha bg-superficie px-3 py-1 text-xs"
          />
        </div>
      )}
    </li>
  );
}
