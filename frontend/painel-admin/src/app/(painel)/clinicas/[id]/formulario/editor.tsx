"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { ResponderFormulario } from "@/components/formulario-cliente/responder";
import { NOMES_TIPO_PERGUNTA, TIPOS_PERGUNTA, type Formulario, type Pergunta, type Secao, type TipoPergunta } from "@/lib/formulario-base";
import { acaoEstadoGeracao, acaoGerarFormulario, acaoLimparGeracao, acaoSalvarFormulario, acaoSalvarPadrao } from "./acoes";

type Estrutura = Pick<Formulario, "titulo" | "intro" | "secoes">;
const novoId = () => Math.random().toString(36).slice(2, 10);
const campo = "w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-sm";
const mover = <T,>(xs: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= xs.length) return xs;
  const c = [...xs];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
};

const EXEMPLOS = [
  "Monte o formulário completo para este negócio.",
  "Formulário curto (5 seções) só com preços, horários e pagamento.",
  "Cole aqui um formulário pronto e a IA converte para o painel.",
];

/**
 * Editor do formulário do cliente: gerar com IA (do zero ou convertendo um formulário colado),
 * editar seção por seção, ver como o cliente vê e salvar. O que não foi salvo fica guardado neste
 * navegador (dá para sair da tela e voltar).
 */
export function EditorFormulario({
  clinicaId,
  inicial,
  padrao: padraoSalvo,
  nicho: nichoCliente,
  nichos,
}: {
  clinicaId: string;
  inicial: Estrutura | null;
  padrao: string;
  nicho: string;
  nichos: string[];
}) {
  const router = useRouter();
  const somenteLeitura = useContext(SomenteLeitura);
  const CHAVE = `syn-formulario:${clinicaId}`;
  const [f, setF] = useState<Estrutura>(inicial ?? { titulo: "Formulário", secoes: [] });
  const [pedido, setPedido] = useState("");
  const [padrao, setPadrao] = useState(padraoSalvo);
  const [nicho, setNicho] = useState(nichoCliente);
  const [avisoPadrao, setAvisoPadrao] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const gerandoRef = useRef(false);
  const [rodada, setRodada] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [verComoCliente, setVerComoCliente] = useState(false);
  const [rascunho, setRascunho] = useState(false);
  const mexeu = useRef(false);
  const [desde, setDesde] = useState<string | null>(null);
  const [segundos, setSegundos] = useState(0);
  const [gasto, setGasto] = useState<{ tokens?: { entrada: number; saida: number; total: number }; custoUsd?: number } | null>(null);

  // 09/12/2026: a geração roda no servidor; a tela pergunta até ficar pronta (também ao sair e voltar)
  useEffect(() => {
    let vivo = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const olhar = async () => {
      const g = await acaoEstadoGeracao(clinicaId).catch(() => undefined);
      if (!vivo) return;
      if (g === undefined) {
        // sem resposta do painel agora: continua esperando
        if (gerandoRef.current) timer = setTimeout(olhar, 3000);
        return;
      }
      if (g?.status === "gerando") {
        gerandoRef.current = true;
        setGerando(true);
        setDesde(g.inicio);
        timer = setTimeout(olhar, 2500);
        return;
      }
      gerandoRef.current = false;
      setGerando(false);
      if (!g) return;
      setGasto({ tokens: g.tokens, custoUsd: g.custoUsd });
      if (g.status === "pronto" && g.estrutura) {
        mexeu.current = true;
        setF(g.estrutura);
        setAviso({ tipo: "ok", texto: "Pronto! Confira, ajuste o que quiser e clique em Salvar formulário." });
      } else setAviso({ tipo: "erro", texto: g.erro ?? "A IA não respondeu." });
      await acaoLimparGeracao(clinicaId).catch(() => undefined);
    };
    olhar();
    return () => {
      vivo = false;
      clearTimeout(timer);
    };
  }, [clinicaId, rodada]);

  // relógio do "gerando há X s"
  useEffect(() => {
    if (!gerando || !desde) return;
    const t = setInterval(() => setSegundos(Math.max(0, Math.round((Date.now() - new Date(desde).getTime()) / 1000))), 1000);
    return () => clearInterval(t);
  }, [gerando, desde]);

  // rascunho do que não foi salvo (09/12/2026: "sair da tela e voltar sem perder")
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Estrutura | null;
      if (g?.secoes && JSON.stringify(g) !== JSON.stringify(inicial)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- o rascunho fica no navegador; só dá para ler depois de montar
        setF(g);
        setRascunho(true);
      }
    } catch {
      /* rascunho estragado */
    }
  }, [CHAVE, inicial]);
  useEffect(() => {
    if (mexeu.current) localStorage.setItem(CHAVE, JSON.stringify(f));
  }, [f, CHAVE]);

  const mudar = (novo: Estrutura) => {
    mexeu.current = true;
    setF(novo);
  };
  const mudarSecao = (i: number, s: Partial<Secao>) => mudar({ ...f, secoes: f.secoes.map((x, k) => (k === i ? { ...x, ...s } : x)) });
  const mudarPergunta = (i: number, j: number, p: Partial<Pergunta>) =>
    mudarSecao(i, { perguntas: f.secoes[i].perguntas.map((x, k) => (k === j ? { ...x, ...p } : x)) });

  async function gerar() {
    if (f.secoes.length && !window.confirm("A IA vai montar um formulário novo no lugar deste (o atual só some quando você salvar). Continuar?")) return;
    setGerando(true);
    gerandoRef.current = true;
    setDesde(new Date().toISOString());
    setSegundos(0);
    setAviso(null);
    setGasto(null);
    const r = await acaoGerarFormulario(clinicaId, { pedido, padrao, nicho }).catch(() => ({ erro: "Não deu para começar agora. Tente de novo." }));
    if (r.erro) {
      gerandoRef.current = false;
      setGerando(false);
      return setAviso({ tipo: "erro", texto: r.erro });
    }
    // começou no servidor: a tela fica em "gerando" até ficar pronto de verdade
    setRodada((n) => n + 1);
  }

  async function salvar() {
    setSalvando(true);
    setAviso(null);
    const erro = await acaoSalvarFormulario(clinicaId, f);
    setSalvando(false);
    if (erro) return setAviso({ tipo: "erro", texto: erro });
    localStorage.removeItem(CHAVE);
    mexeu.current = false;
    setRascunho(false);
    setAviso({ tipo: "ok", texto: "Formulário salvo." });
    router.refresh();
  }

  function descartar() {
    localStorage.removeItem(CHAVE);
    mexeu.current = false;
    setRascunho(false);
    setF(inicial ?? { titulo: "Formulário", secoes: [] });
  }

  const novaPergunta = (): Pergunta => ({ id: novoId(), texto: "", tipo: "curta" });

  return (
    <div className="space-y-4">
      {/* gerar com IA */}
      <section className="cartao space-y-3 p-4">
        <h2 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
          <Sparkles className="size-5" aria-hidden /> Gerar com IA
        </h2>
        <p className="text-sm text-tinta-suave">
          Diga o que precisa (ou cole um formulário pronto, de qualquer ramo). A IA usa o nome e o ramo deste cliente e monta tudo no padrão do painel: seções,
          perguntas de escolher, campos para preencher (___) e respostas sugeridas. Gasta tokens da SYN.
        </p>
        {/* 09/12/2026: igual à Prospecção: o padrão (vale para todos) + o nicho = formulário novo para qualquer ramo */}
        <div className="grid gap-3 lg:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-bold">1. Formulário padrão (modelo)</span>
            <textarea value={padrao} onChange={(e) => setPadrao(e.target.value)} rows={8} className={campo} placeholder="Cole aqui um formulário de qualquer nicho. A IA usa só a estrutura e o estilo; o conteúdo ela refaz para o nicho ao lado." />
            <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tinta-suave">
              Fica salvo para todos os clientes.
              <button
                type="button"
                className="font-bold underline"
                disabled={somenteLeitura || padrao === padraoSalvo}
                onClick={async () => setAvisoPadrao((await acaoSalvarPadrao(padrao)) ?? "Padrão salvo para todos os clientes.")}
              >
                Salvar como padrão
              </button>
              {avisoPadrao && <b>{avisoPadrao}</b>}
            </span>
          </label>
          <div className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block font-bold">2. Nicho / área deste cliente</span>
              <input value={nicho} onChange={(e) => setNicho(e.target.value)} list="nichos-formulario" className={campo} placeholder="Ex.: barbearia, oficina mecânica, clínica de estética, pet shop…" />
              <datalist id="nichos-formulario">
                {nichos.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-bold">3. Algo a mais? (opcional)</span>
              <textarea value={pedido} onChange={(e) => setPedido(e.target.value)} rows={4} className={campo} placeholder="Ex.: atende em Porto Feliz, aceita encaixe, quero saber os preços dos cortes e o jeito de falar." />
            </label>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="botao botao-primario" onClick={gerar} disabled={gerando || somenteLeitura}>
            <Sparkles className={`size-4 ${gerando ? "animate-pulse" : ""}`} aria-hidden /> {gerando ? `A IA está montando… ${segundos ? `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}` : ""}` : "Gerar formulário"}
          </button>
          {EXEMPLOS.slice(0, 2).map((x) => (
            <button key={x} type="button" className="pilula text-xs" onClick={() => setPedido(x)}>
              {x}
            </button>
          ))}
        </div>
        {gerando && (
          <p className="rounded-xl border-2 border-dashed border-acao bg-acao/10 px-3 py-2 text-sm">
            <b>Gerando no servidor.</b> Pode levar de 1 a 3 minutos. Pode sair da tela: ao voltar, continua daqui e o formulário aparece quando ficar pronto.
          </p>
        )}
        {gasto?.tokens && (
          <p className="text-sm">
            <b>Gasto real desta geração:</b> {gasto.tokens.total.toLocaleString("pt-BR")} tokens ({gasto.tokens.entrada.toLocaleString("pt-BR")} lidos +{" "}
            {gasto.tokens.saida.toLocaleString("pt-BR")} escritos) · US$ {(gasto.custoUsd ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}. Já
            entrou nos gastos do Dashboard.
          </p>
        )}
      </section>

      {rascunho && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-atencao bg-atencao/10 px-3 py-2 text-sm">
          <b>Rascunho recuperado:</b> mudanças que você não salvou voltaram.
          <button type="button" className="font-bold underline" onClick={descartar}>
            Descartar
          </button>
        </p>
      )}

      {/* barra de ações */}
      <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-contorno bg-superficie p-2 shadow-[4px_4px_0_var(--sombra)]">
        <button type="button" className={`pilula ${!verComoCliente ? "bg-acao" : ""}`} onClick={() => setVerComoCliente(false)}>
          <Pencil className="size-4" aria-hidden /> Editar
        </button>
        <button type="button" className={`pilula ${verComoCliente ? "bg-acao" : ""}`} onClick={() => setVerComoCliente(true)}>
          <Eye className="size-4" aria-hidden /> Ver como o cliente vê
        </button>
        <span className="text-xs text-tinta-suave">
          {f.secoes.length} seções · {f.secoes.reduce((t, s) => t + s.perguntas.length, 0)} perguntas
        </span>
        <button type="button" className="botao botao-primario ml-auto" onClick={salvar} disabled={salvando || somenteLeitura || !f.secoes.length}>
          {salvando ? "Salvando…" : "Salvar formulário"}
        </button>
      </div>
      {aviso && <p className={`rounded-xl px-3 py-2 text-sm font-bold ${aviso.tipo === "ok" ? "bg-ok/15 text-ok" : "bg-falha/15 text-falha"}`}>{aviso.texto}</p>}

      {verComoCliente ? (
        <ResponderFormulario estrutura={f} previa />
      ) : (
        <div className="space-y-4">
          <section className="cartao grid gap-3 p-4 sm:grid-cols-2">
            <label className="text-sm font-bold">
              Título
              <input value={f.titulo} onChange={(e) => mudar({ ...f, titulo: e.target.value })} className={`${campo} mt-1`} />
            </label>
            <label className="text-sm font-bold sm:col-span-2">
              Recado no começo (opcional)
              <textarea value={f.intro ?? ""} onChange={(e) => mudar({ ...f, intro: e.target.value })} rows={2} className={`${campo} mt-1`} placeholder="Ex.: Responda com calma; quanto mais completo, melhor a IA vai atender seus clientes." />
            </label>
          </section>

          {f.secoes.map((s, i) => (
            <section key={s.id} className="cartao space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-titulo text-xl font-extrabold">{i + 1}.</span>
                <input value={s.titulo} onChange={(e) => mudarSecao(i, { titulo: e.target.value })} className={`${campo} min-w-0 flex-1 font-bold`} placeholder="Nome da seção (ex.: Preços)" />
                <button type="button" className="pilula" title="Subir seção" onClick={() => mudar({ ...f, secoes: mover(f.secoes, i, -1) })}>
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button type="button" className="pilula" title="Descer seção" onClick={() => mudar({ ...f, secoes: mover(f.secoes, i, 1) })}>
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="pilula text-falha"
                  title="Apagar seção"
                  onClick={() => window.confirm(`Apagar a seção "${s.titulo}" e as perguntas dela?`) && mudar({ ...f, secoes: f.secoes.filter((_, k) => k !== i) })}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
              <ol className="space-y-3">
                {s.perguntas.map((p, j) => (
                  <li key={p.id} className="space-y-2 rounded-xl border-2 border-linha p-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <span className="mt-2 text-sm font-bold text-tinta-suave">
                        {i + 1}.{j + 1}
                      </span>
                      <textarea
                        value={p.texto}
                        onChange={(e) => mudarPergunta(i, j, { texto: e.target.value })}
                        rows={1}
                        className={`${campo} min-w-0 flex-1 basis-64`}
                        placeholder='A pergunta (use ___ onde a pessoa completa, ex.: "Corte: R$ ___")'
                      />
                      <select value={p.tipo} onChange={(e) => mudarPergunta(i, j, { tipo: e.target.value as TipoPergunta })} className={`${campo} w-auto`} aria-label="Tipo de resposta">
                        {TIPOS_PERGUNTA.map((t) => (
                          <option key={t} value={t}>
                            {NOMES_TIPO_PERGUNTA[t]}
                          </option>
                        ))}
                      </select>
                      <span className="flex gap-1">
                        <button type="button" className="pilula" title="Subir" onClick={() => mudarSecao(i, { perguntas: mover(s.perguntas, j, -1) })}>
                          <ArrowUp className="size-4" aria-hidden />
                        </button>
                        <button type="button" className="pilula" title="Descer" onClick={() => mudarSecao(i, { perguntas: mover(s.perguntas, j, 1) })}>
                          <ArrowDown className="size-4" aria-hidden />
                        </button>
                        <button type="button" className="pilula text-falha" title="Apagar pergunta" onClick={() => mudarSecao(i, { perguntas: s.perguntas.filter((_, k) => k !== j) })}>
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </span>
                    </div>
                    {(p.tipo === "unica" || p.tipo === "varias") && (
                      <div className="grid gap-2 pl-8 sm:grid-cols-[1fr_auto]">
                        <textarea
                          value={(p.opcoes ?? []).join("\n")}
                          onChange={(e) => mudarPergunta(i, j, { opcoes: e.target.value.split("\n") })}
                          rows={Math.max(2, (p.opcoes ?? []).length)}
                          className={campo}
                          placeholder={"Uma opção por linha. Ex.:\nSim, horário: ___\nNão"}
                          aria-label="Opções"
                        />
                        <label className="flex items-center gap-2 self-start text-sm">
                          <input type="checkbox" checked={!!p.outra} onChange={(e) => mudarPergunta(i, j, { outra: e.target.checked })} className="size-4" /> Tem &quot;Outra&quot;
                        </label>
                      </div>
                    )}
                    {p.tipo === "sugestao" && (
                      <textarea
                        value={p.sugestao ?? ""}
                        onChange={(e) => mudarPergunta(i, j, { sugestao: e.target.value })}
                        rows={2}
                        className={`${campo} ml-8 w-[calc(100%-2rem)]`}
                        placeholder='Resposta sugerida (ex.: "O corte custa R$ ___. Quer marcar?")'
                        aria-label="Resposta sugerida"
                      />
                    )}
                    <input
                      value={p.ajuda ?? ""}
                      onChange={(e) => mudarPergunta(i, j, { ajuda: e.target.value })}
                      className={`${campo} ml-8 w-[calc(100%-2rem)] text-xs`}
                      placeholder="Dica embaixo da pergunta (opcional)"
                      aria-label="Dica"
                    />
                  </li>
                ))}
              </ol>
              <button type="button" className="pilula text-sm" onClick={() => mudarSecao(i, { perguntas: [...s.perguntas, novaPergunta()] })}>
                <Plus className="size-4" aria-hidden /> Pergunta
              </button>
            </section>
          ))}
          <button type="button" className="botao botao-secundario" onClick={() => mudar({ ...f, secoes: [...f.secoes, { id: novoId(), titulo: "", perguntas: [novaPergunta()] }] })}>
            <Plus className="size-4" aria-hidden /> Seção
          </button>
        </div>
      )}
    </div>
  );
}
