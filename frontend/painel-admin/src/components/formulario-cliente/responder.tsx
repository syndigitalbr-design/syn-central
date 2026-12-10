"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleCheck, Send } from "lucide-react";
import { partesComLacunas, progresso, respondida, type Formulario, type Pergunta, type Resposta } from "@/lib/formulario-base";

type Estrutura = Pick<Formulario, "titulo" | "intro" | "secoes">;
type Salvar = (respostas: Record<string, Resposta>, finalizar: boolean) => Promise<string | null>;

/** Texto com "___" vira texto com campinhos para preencher no meio. */
function ComLacunas({
  texto,
  prefixo,
  valores,
  mudar,
  travado,
}: {
  texto: string;
  prefixo: string;
  valores: Record<string, string> | undefined;
  mudar: (k: string, v: string) => void;
  travado?: boolean;
}) {
  const partes = partesComLacunas(texto);
  return (
    <>
      {partes.map((p, i) => (
        <span key={i}>
          {p}
          {i < partes.length - 1 && (
            <input
              value={valores?.[`${prefixo}${i}`] ?? ""}
              onChange={(e) => mudar(`${prefixo}${i}`, e.target.value)}
              onClick={(e) => e.stopPropagation()}
              disabled={travado}
              aria-label="Preencher"
              className="mx-1 inline-block w-28 rounded-md border border-linha bg-superficie px-2 py-0.5 align-baseline text-[14px] focus:border-azul focus:outline-none sm:w-36"
            />
          )}
        </span>
      ))}
    </>
  );
}

function UmaPergunta({ p, numero, r, mudar, travado }: { p: Pergunta; numero: string; r: Resposta | undefined; mudar: (r: Resposta) => void; travado?: boolean }) {
  const temLacunaNoTexto = partesComLacunas(p.texto).length > 1;
  const lac = (k: string, v: string) => mudar({ ...r, lacunas: { ...r?.lacunas, [k]: v } });
  const feita = respondida(p, r);
  const escolher = (i: number) => {
    if (travado) return;
    const atuais = r?.escolhas ?? [];
    const escolhas = p.tipo === "unica" ? (atuais[0] === i ? [] : [i]) : atuais.includes(i) ? atuais.filter((x) => x !== i) : [...atuais, i].sort((a, b) => a - b);
    mudar({ ...r, escolhas });
  };
  return (
    <li className="space-y-2 border-b border-linha/60 pb-4 last:border-0">
      <p className="flex gap-2 text-[15px] leading-relaxed text-tinta">
        <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${feita ? "bg-[#2f7d57] text-white" : "bg-black/5 text-tinta-suave"}`}>
          {feita ? <Check className="size-3.5" /> : numero.split(".")[1]}
        </span>
        <span className="min-w-0 flex-1">
          <span className="mr-1 text-tinta-suave">{numero}</span>
          {temLacunaNoTexto && p.tipo !== "sugestao" ? <ComLacunas texto={p.texto} prefixo="t" valores={r?.lacunas} mudar={lac} travado={travado} /> : p.texto}
        </span>
      </p>
      {p.ajuda && <p className="pl-8 text-xs text-tinta-suave">{p.ajuda}</p>}

      <div className="pl-8">
        {(p.tipo === "unica" || p.tipo === "varias") && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold tracking-wide text-tinta-suave uppercase">{p.tipo === "unica" ? "Escolha uma" : "Marque todas que valem"}</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {(p.opcoes ?? []).map((o, i) => {
                const marcada = !!r?.escolhas?.includes(i);
                return (
                  <div
                    key={i}
                    role={p.tipo === "unica" ? "radio" : "checkbox"}
                    aria-checked={marcada}
                    tabIndex={0}
                    onClick={() => escolher(i)}
                    onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), escolher(i))}
                    className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-[14px] transition ${marcada ? "border-azul bg-azul/10 font-medium" : "border-linha hover:border-azul/60"}`}
                  >
                    <span className={`mt-0.5 grid size-4 shrink-0 place-items-center border ${p.tipo === "unica" ? "rounded-full" : "rounded"} ${marcada ? "border-azul bg-azul text-white" : "border-tinta-suave"}`}>
                      {marcada && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <ComLacunas texto={o} prefixo={`o${i}.`} valores={r?.lacunas} mudar={lac} travado={travado} />
                    </span>
                  </div>
                );
              })}
            </div>
            {p.outra && (
              <input
                value={r?.outra ?? ""}
                onChange={(e) => mudar({ ...r, outra: e.target.value })}
                disabled={travado}
                placeholder="Outra (escreva aqui)"
                className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[14px]"
              />
            )}
          </div>
        )}

        {p.tipo === "curta" && !temLacunaNoTexto && (
          <input value={r?.texto ?? ""} onChange={(e) => mudar({ ...r, texto: e.target.value })} disabled={travado} className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[14px]" placeholder="Sua resposta" />
        )}
        {p.tipo === "longa" && (
          <textarea value={r?.texto ?? ""} onChange={(e) => mudar({ ...r, texto: e.target.value })} disabled={travado} rows={3} className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[14px]" placeholder="Escreva aqui" />
        )}

        {p.tipo === "sugestao" && (
          <div className="space-y-2">
            <div className={`rounded-xl border px-3 py-2 text-[14px] ${r?.ok ? "border-[#2f7d57] bg-[#2f7d57]/10" : "border-linha bg-black/[0.03]"}`}>
              <p className="mb-1 text-[11px] font-semibold tracking-wide text-tinta-suave uppercase">Resposta sugerida</p>
              <ComLacunas texto={p.sugestao ?? ""} prefixo="s" valores={r?.lacunas} mudar={lac} travado={travado} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={travado}
                onClick={() => mudar({ ...r, ok: true, texto: undefined })}
                className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${r?.ok ? "border-[#2f7d57] bg-[#2f7d57] text-white" : "border-linha hover:border-[#2f7d57]"}`}
              >
                Está bom assim
              </button>
              <button
                type="button"
                disabled={travado}
                onClick={() => mudar({ ...r, ok: false })}
                className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${r?.ok === false ? "border-azul bg-azul text-white" : "border-linha hover:border-azul"}`}
              >
                Quero escrever a minha
              </button>
            </div>
            {r?.ok === false && (
              <textarea value={r?.texto ?? ""} onChange={(e) => mudar({ ...r, texto: e.target.value })} disabled={travado} rows={2} className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[14px]" placeholder="Como você responderia?" />
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * O formulário para RESPONDER (painel do cliente) ou só VER (prévia no admin). Guarda sozinho
 * enquanto a pessoa responde (dá para sair e voltar), e "Enviar respostas" avisa a SYN.
 */
export function ResponderFormulario({
  estrutura,
  inicial,
  salvar,
  enviado,
  previa,
}: {
  estrutura: Estrutura;
  inicial?: Record<string, Resposta>;
  /** Sem `salvar` = só ver (prévia). */
  salvar?: Salvar;
  /** Já foi enviado uma vez (o botão vira "Atualizar respostas"). */
  enviado?: boolean;
  previa?: boolean;
}) {
  const [respostas, setRespostas] = useState<Record<string, Resposta>>(inicial ?? {});
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "enviando" | "enviado">("");
  const [erro, setErro] = useState<string | null>(null);
  const mexeu = useRef(false);
  const travado = !salvar && !previa;
  const { feitas, total } = progresso({ secoes: estrutura.secoes, respostas });

  // guarda sozinho 1,5 s depois da última mudança
  useEffect(() => {
    if (!salvar || !mexeu.current) return;
    const t = setTimeout(async () => {
      setEstado("salvando");
      const e = await salvar(respostas, false);
      setErro(e);
      setEstado(e ? "" : "salvo");
    }, 1500);
    return () => clearTimeout(t);
  }, [respostas, salvar]);

  const mudar = (id: string, r: Resposta) => {
    mexeu.current = true;
    setRespostas((x) => ({ ...x, [id]: r }));
  };

  async function enviar() {
    if (!salvar) return;
    setEstado("enviando");
    const e = await salvar(respostas, true);
    setErro(e);
    setEstado(e ? "" : "enviado");
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 -mx-1 rounded-2xl border border-linha bg-superficie/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-tinta">
            {feitas} de {total} respondidas
          </p>
          <p className="text-xs text-tinta-suave" aria-live="polite">
            {estado === "salvando" ? "Salvando…" : estado === "salvo" ? "✓ Salvo. Pode sair e continuar depois." : estado === "enviado" ? "✓ Respostas enviadas para a SYN." : salvar ? "Tudo o que você responde fica salvo sozinho." : ""}
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/10">
          <div className="h-full rounded-full bg-[#2f7d57] transition-all" style={{ width: `${total ? (feitas / total) * 100 : 0}%` }} />
        </div>
      </div>

      {estrutura.intro && <p className="rounded-2xl bg-azul/10 px-4 py-3 text-[14px] text-tinta">{estrutura.intro}</p>}

      {estrutura.secoes.map((s, i) => (
        <section key={s.id} className="rounded-2xl border border-linha bg-superficie p-4 sm:p-5">
          <h2 className="font-titulo text-lg font-bold text-tinta">
            {i + 1}. {s.titulo}
          </h2>
          {s.descricao && <p className="mt-0.5 text-sm text-tinta-suave">{s.descricao}</p>}
          <ol className="mt-4 space-y-4">
            {s.perguntas.map((p, j) => (
              <UmaPergunta key={p.id} p={p} numero={`${i + 1}.${j + 1}`} r={respostas[p.id]} mudar={(r) => mudar(p.id, r)} travado={travado} />
            ))}
          </ol>
        </section>
      ))}

      {erro && <p className="rounded-xl bg-[#b4403a]/10 px-4 py-3 text-sm text-[#b4403a]">{erro}</p>}
      {salvar && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={enviar}
            disabled={estado === "enviando"}
            className="inline-flex items-center gap-2 rounded-full bg-[#2f7d57] px-6 py-3 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            {estado === "enviado" ? <CircleCheck className="size-5" /> : <Send className="size-5" />}
            {estado === "enviando" ? "Enviando…" : enviado ? "Atualizar respostas" : "Enviar respostas"}
          </button>
          {feitas < total && <span className="text-sm text-tinta-suave">Pode enviar mesmo sem responder tudo; dá para completar depois.</span>}
        </div>
      )}
    </div>
  );
}
