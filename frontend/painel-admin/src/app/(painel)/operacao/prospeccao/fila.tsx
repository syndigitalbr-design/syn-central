"use client";

import { useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { Camera, Check, Clock, ExternalLink, Hand, MessageCircle, MoreHorizontal, Search, Sparkles, Undo2, X } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { type CanalProspeccao, NOMES_CANAL_PROSPECCAO } from "@/lib/crm-funil-base";
import {
  ABAS_PROSPECCAO,
  type AbaProspeccao,
  type ContagemProspeccao,
  type Dono,
  DONOS,
  haDias,
  horaDeCobrar,
  type LeadProspeccao,
  linkInstagram,
  linkWhatsapp,
  NOMES_ABA,
  NOMES_DONO,
  type ParaDesfazer,
  POR_PAGINA,
} from "@/lib/crm-prospeccao-base";
import { foneBonito } from "@/lib/prospeccao-ia";

type Hoje = { canal: CanalProspeccao; n: number }[];
type Visao = { aba: AbaProspeccao; dono: Dono; canal: string; busca: string };
type Pagina = { leads: LeadProspeccao[]; temMais: boolean };
type Aviso = { texto: string; erro?: boolean; desfazer?: ParaDesfazer; link?: [string, string] };
type Marcar = (id: string, canal: string, resultado: string, quando?: string) => Promise<{ erro?: string; desfazer?: ParaDesfazer }>;

const VAZIO: Record<AbaProspeccao, string> = {
  chamar: "Ninguém para chamar aqui. Toque em “Trazer leads” para buscar mais.",
  esperando: "Ninguém esperando resposta. Quando você marcar que mandou, o lead aparece aqui.",
  responderam: "Ninguém respondeu ainda. Quando responderem, marque “Respondeu” em Esperando resposta.",
  encerrados: "Nenhum lead encerrado.",
};
const COR_ABA: Record<AbaProspeccao, string> = { chamar: "bg-[#9d8cf0]", esperando: "bg-atencao", responderam: "bg-secundaria", encerrados: "bg-apagado" };
const ZAP = "bg-[#25d366] text-[#0b3d1f]";
const INSTA = "bg-[#c42a5e] text-white";
const botao =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border-2 border-contorno px-3.5 py-1.5 text-sm font-bold shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none disabled:pointer-events-none disabled:opacity-50";
const leve = "inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 border-linha-forte px-3 py-1.5 text-sm font-bold hover:border-contorno hover:bg-superficie-2 disabled:opacity-50";
const canalNome = (c: string | null) => (c ? (NOMES_CANAL_PROSPECCAO[c as CanalProspeccao] ?? c) : null);
const amanha10h = () => `${new Date(Date.now() - 3 * 3600_000 + 86_400_000).toISOString().slice(0, 10)}T10:00`;

/**
 * PROSPECÇÃO NUMA TELA SÓ (24/12/2026). O lead anda pelas abas com um clique: Para chamar → Esperando
 * resposta → Responderam. O clique tira o lead da lista na hora e grava por trás; se der erro, ele volta.
 * Carrega de 30 em 30 e só relê a lista, nunca a página inteira.
 */
export function FilaProspeccao({
  inicio,
  contagem: contagemInicial,
  semDono,
  hoje: hojeInicial,
  equipe,
  euId,
  marcar,
  desfazer,
  distribuir,
  puxar,
  escrever,
}: {
  inicio: Visao & Pagina;
  contagem: ContagemProspeccao;
  semDono: number;
  hoje: Hoje;
  equipe: { id: string; nome: string }[];
  euId: string;
  marcar: Marcar;
  desfazer: (d: ParaDesfazer) => Promise<Resultado>;
  distribuir: (ids: string[], para: string) => Promise<Resultado>;
  puxar: (para: string, n: number, grupo: string, nicho: string) => Promise<Resultado>;
  escrever: (id: string, canal: string, instrucao: string) => Promise<Resultado>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [visao, setVisao] = useState<Visao>({ aba: inicio.aba, dono: inicio.dono, canal: inicio.canal, busca: inicio.busca });
  const [pagina, setPagina] = useState<Pagina>({ leads: inicio.leads, temMais: inicio.temMais });
  const [contagem, setContagem] = useState(contagemInicial);
  const [hoje, setHoje] = useState(hojeInicial);
  const [digitado, setDigitado] = useState(inicio.busca);
  const [carregando, setCarregando] = useState(false);
  const [saindo, setSaindo] = useState<ReadonlySet<string>>(new Set());
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [indo, comecar] = useTransition();
  const pedido = useRef(0);
  const agora = useRef({ visao, quantos: inicio.leads.length });
  useEffect(() => {
    agora.current = { visao, quantos: pagina.leads.length };
  }, [visao, pagina.leads.length]);

  /** Lê a lista. `mais` = a próxima página; `quieto` = confere o que já está na tela, sem piscar. */
  const ler = useCallback(async (v: Visao, o: { mais?: boolean; quieto?: boolean } = {}) => {
    const meu = ++pedido.current;
    const ja = agora.current.quantos;
    if (!o.quieto) setCarregando(true);
    try {
      const q = new URLSearchParams({ aba: v.aba, de: v.dono, canal: v.canal, busca: v.busca, pular: String(o.mais ? ja : 0), quantos: String(o.quieto ? Math.min(300, Math.max(POR_PAGINA, ja)) : POR_PAGINA) });
      const r = await fetch(`/api/operacao/prospeccao?${q}`);
      const d = (await r.json()) as Pagina & { contagem: ContagemProspeccao; hoje: Hoje; erro?: string };
      if (!r.ok) throw new Error(d.erro);
      if (meu !== pedido.current) return;
      setPagina((p) => ({ leads: o.mais ? [...p.leads, ...d.leads.filter((l) => !p.leads.some((x) => x.id === l.id))] : d.leads, temMais: d.temMais }));
      setContagem(d.contagem);
      setHoje(d.hoje);
    } catch (e) {
      if (meu === pedido.current && !o.quieto) setAviso({ erro: true, texto: (e instanceof Error && e.message) || "Não deu para carregar a lista. Tente de novo." });
    } finally {
      if (meu === pedido.current) setCarregando(false);
    }
  }, []);

  const mudar = useCallback(
    (troca: Partial<Visao>) => {
      const v = { ...agora.current.visao, ...troca };
      setVisao(v);
      setPagina({ leads: [], temMais: false });
      agora.current = { visao: v, quantos: 0 };
      // o endereço acompanha (dá para voltar e compartilhar), sem recarregar a página
      const q = new URLSearchParams(window.location.search);
      for (const [k, valor, padrao] of [["aba", v.aba, "chamar"], ["de", v.dono, "meus"], ["canal", v.canal, ""], ["busca", v.busca, ""]]) {
        if (valor === padrao) q.delete(k);
        else q.set(k, valor);
      }
      window.history.replaceState(null, "", `${window.location.pathname}${q.size ? `?${q}` : ""}`);
      void ler(v);
    },
    [ler],
  );

  // o painel ao vivo avisou que algo mudou (outra pessoa mexeu, leads novos): confere em silêncio
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) primeira.current = false;
    else void ler(agora.current.visao, { quieto: true });
  }, [contagemInicial, ler]);

  useEffect(() => {
    if (digitado.trim() === visao.busca) return;
    const t = setTimeout(() => mudar({ busca: digitado.trim() }), 300);
    return () => clearTimeout(t);
  }, [digitado, visao.busca, mudar]);

  useEffect(() => {
    if (!aviso || aviso.erro) return;
    const t = setTimeout(() => setAviso(null), 15_000);
    return () => clearTimeout(t);
  }, [aviso]);

  const esconder = (id: string, sim: boolean) =>
    setSaindo((s) => {
      const n = new Set(s);
      if (sim) n.add(id);
      else n.delete(id);
      return n;
    });

  const fazer = async (l: LeadProspeccao, canal: string, resultado: string, quando?: string) => {
    const de = visao.aba;
    const para: AbaProspeccao | null = resultado === "mandei" ? "esperando" : resultado === "respondeu" ? "responderam" : resultado === "agendou" ? null : "encerrados";
    esconder(l.id, true);
    setContagem((c) => ({ ...c, [de]: Math.max(0, c[de] - 1), ...(para && para !== de ? { [para]: c[para] + 1 } : para ? { [de]: c[de] } : {}) }));
    const texto =
      resultado === "mandei"
        ? `${l.empresa}: mandada pelo ${canalNome(canal)}. Foi para Esperando resposta.`
        : resultado === "respondeu"
          ? `${l.empresa} respondeu. Foi para Responderam.`
          : resultado === "agendou"
            ? `Reunião marcada com ${l.empresa}.`
            : `${l.empresa} foi para Encerrados.`;
    let r: Awaited<ReturnType<Marcar>>;
    try {
      r = await marcar(l.id, canal, resultado, quando);
    } catch {
      r = { erro: "Não deu para gravar. Confira a internet e tente de novo." };
    }
    setAviso(r.erro ? { erro: true, texto: `${l.empresa}: ${r.erro}` } : { texto, desfazer: r.desfazer, link: resultado === "agendou" ? ["Ver reuniões", "/operacao/reunioes"] : undefined });
    await ler(agora.current.visao, { quieto: true });
    esconder(l.id, false);
  };
  const voltar = (d: ParaDesfazer) =>
    comecar(async () => {
      const r = await desfazer(d);
      setAviso(r?.erro ? { erro: true, texto: r.erro } : { texto: "Desfeito. O lead voltou para onde estava." });
      await ler(agora.current.visao, { quieto: true });
    });
  const passar = (l: LeadProspeccao, para: string) =>
    comecar(async () => {
      const r = await distribuir([l.id], para);
      const nome = para === euId || para === "eu" ? "você" : equipe.find((p) => p.id === para)?.nome.trim().split(/\s+/)[0];
      setAviso(r?.erro ? { erro: true, texto: r.erro } : { texto: nome ? `${l.empresa} agora é de ${nome}.` : `${l.empresa} ficou sem dono.` });
      await ler(agora.current.visao, { quieto: true });
    });

  const leads = pagina.leads.filter((l) => !saindo.has(l.id));
  const totalHoje = hoje.reduce((s, h) => s + h.n, 0);
  const rotuloCanal = visao.aba === "chamar" ? "Tem" : visao.aba === "esperando" ? "Mandei por" : "Falei por";

  return (
    <div className="space-y-3">
      {/* as abas: por onde o lead anda */}
      <nav aria-label="Situação dos leads" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {ABAS_PROSPECCAO.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={visao.aba === a}
            onClick={() => mudar({ aba: a })}
            className={`flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left font-bold sm:px-4 sm:py-2.5 ${visao.aba === a ? "border-contorno bg-acao text-acao-texto shadow-[3px_3px_0_var(--sombra)]" : "border-linha-forte bg-superficie hover:border-contorno"}`}
          >
            <span className={`grid h-8 min-w-8 place-items-center rounded-full border-2 border-contorno px-1.5 font-titulo font-extrabold text-[#211d3a] tabular-nums ${COR_ABA[a]}`}>{contagem[a]}</span>
            <span className="text-sm leading-tight sm:text-base">{NOMES_ABA[a]}</span>
          </button>
        ))}
      </nav>

      {/* filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-60">
          <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
          <input value={digitado} onChange={(e) => setDigitado(e.target.value)} maxLength={80} placeholder="Buscar nome, cidade ou telefone…" aria-label="Buscar lead" className="w-full rounded-full border-2 border-contorno bg-superficie py-2 pr-9 pl-9 text-sm" />
          {digitado && (
            <button type="button" onClick={() => setDigitado("")} aria-label="Limpar busca" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2">
              <X aria-hidden className="size-4" />
            </button>
          )}
        </label>
        <Escolha rotulo="De quem" valor={visao.dono} opcoes={DONOS.map((d) => [d, d === "sem_dono" && semDono ? `${NOMES_DONO[d]} (${semDono})` : NOMES_DONO[d]])} mudar={(v) => mudar({ dono: v as Dono })} />
        <Escolha
          rotulo={rotuloCanal}
          mostrar
          valor={visao.canal}
          opcoes={[
            ["", "Todos"],
            ["whatsapp", "WhatsApp"],
            ["dm_instagram", "Instagram"],
          ]}
          mudar={(v) => mudar({ canal: v })}
        />
      </div>

      {totalHoje > 0 && (
        <p className="text-sm text-tinta-suave">
          Hoje você mandou <b className="text-tinta">{totalHoje}</b>: {hoje.map((h) => `${h.n} por ${canalNome(h.canal)}`).join(", ")}.
        </p>
      )}
      {semDono > 0 && visao.dono === "sem_dono" && visao.aba === "chamar" && !somenteLeitura && (
        <button
          type="button"
          disabled={indo}
          onClick={() =>
            comecar(async () => {
              const r = await puxar(euId, 10, "", "");
              setAviso(r?.erro ? { erro: true, texto: r.erro } : { texto: r?.ok ?? "" });
              await ler(agora.current.visao, { quieto: true });
            })
          }
          className={`${botao} bg-acao text-acao-texto`}
        >
          <Hand aria-hidden className="size-4" /> Pegar 10 para mim
        </button>
      )}

      {/* o que acabou de acontecer, sempre à vista */}
      <div aria-live="polite" className="sticky top-2 z-20 empty:hidden">
        {aviso && (
          <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-2 border-contorno px-4 py-2 text-sm font-bold text-[#211d3a] shadow-[3px_3px_0_var(--sombra)] ${aviso.erro ? "bg-[#ffb3ad]" : "bg-secundaria"}`}>
            <span className="min-w-0 flex-1">{aviso.texto}</span>
            {aviso.link && (
              <Link href={aviso.link[1]} className="underline">
                {aviso.link[0]}
              </Link>
            )}
            {aviso.desfazer && (
              <button type="button" disabled={indo} onClick={() => voltar(aviso.desfazer!)} className="inline-flex min-h-8 items-center gap-1 rounded-full border-2 border-[#211d3a] px-3">
                <Undo2 aria-hidden className="size-4" /> Desfazer
              </button>
            )}
            <button type="button" onClick={() => setAviso(null)} aria-label="Fechar aviso" className="grid size-8 place-items-center">
              <X aria-hidden className="size-4" />
            </button>
          </div>
        )}
      </div>

      {/* os leads */}
      <ul aria-label={NOMES_ABA[visao.aba]} aria-busy={carregando} className="space-y-2.5">
        {leads.map((l) => (
          <CartaoLead key={l.id} l={l} aba={visao.aba} euId={euId} equipe={equipe} travado={somenteLeitura} mostrarDono={visao.dono !== "meus"} fazer={(c, r, q) => void fazer(l, c, r, q)} passar={(p) => passar(l, p)} escrever={escrever} />
        ))}
      </ul>
      {!leads.length && !carregando && (
        <p className="rounded-2xl border-2 border-dashed border-linha-forte px-4 py-10 text-center text-tinta-suave">{visao.busca || visao.canal ? "Nenhum lead com esse filtro." : VAZIO[visao.aba]}</p>
      )}
      {carregando && <p className="py-3 text-center text-sm text-tinta-suave">Carregando…</p>}
      {pagina.temMais && !carregando && (
        <button type="button" onClick={() => void ler(visao, { mais: true })} className={`${botao} mx-auto flex bg-superficie`}>
          Mostrar mais {POR_PAGINA}
        </button>
      )}
    </div>
  );
}

function Escolha({ rotulo, valor, opcoes, mudar, mostrar }: { rotulo: string; valor: string; opcoes: [string, string][]; mudar: (v: string) => void; mostrar?: boolean }) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap items-center gap-1.5 text-sm">
      {mostrar && <span className="font-bold text-tinta-suave">{rotulo}:</span>}
      <span className="flex rounded-full border-2 border-contorno bg-superficie p-0.5">
        {opcoes.map(([v, nome]) => (
          <button key={v} type="button" aria-pressed={v === valor} onClick={() => mudar(v)} className={`rounded-full px-3 py-1.5 font-bold ${v === valor ? "bg-acao text-acao-texto" : "text-tinta-suave hover:text-tinta"}`}>
            {nome}
          </button>
        ))}
      </span>
    </div>
  );
}

function CartaoLead({
  l,
  aba,
  euId,
  equipe,
  travado,
  mostrarDono,
  fazer,
  passar,
  escrever,
}: {
  l: LeadProspeccao;
  aba: AbaProspeccao;
  euId: string;
  equipe: { id: string; nome: string }[];
  travado: boolean;
  mostrarDono: boolean;
  fazer: (canal: string, resultado: string, quando?: string) => void;
  passar: (para: string) => void;
  escrever: (id: string, canal: string, instrucao: string) => Promise<Resultado>;
}) {
  const [aberto, setAberto] = useState<"" | "ia" | "mais" | "reuniao">("");
  const [quando, setQuando] = useState("");
  const tel = l.whatsapp || l.telefone;
  const zap = linkWhatsapp(tel);
  const insta = linkInstagram(l.instagram);
  const canal = l.ultimoCanal ?? (zap ? "whatsapp" : insta ? "dm_instagram" : "ligacao");
  const cobrar = aba === "esperando" && horaDeCobrar(l.ultimoEm);
  const dono = l.donoId ? (l.donoId === euId ? "Você" : (equipe.find((p) => p.id === l.donoId)?.nome.trim().split(/\s+/)[0] ?? "Outra pessoa")) : "Sem dono";
  const alternar = (k: typeof aberto) => setAberto((a) => (a === k ? "" : k));

  const mandei = (texto: string): ReactNode => (
    <div role="group" aria-label={texto} className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-bold max-sm:w-full">{texto}</span>
      <button type="button" disabled={travado} onClick={() => fazer("whatsapp", "mandei")} className={`${botao} ${ZAP}`}>
        <Check aria-hidden className="size-4 max-sm:hidden" /> WhatsApp
      </button>
      <button type="button" disabled={travado} onClick={() => fazer("dm_instagram", "mandei")} className={`${botao} ${INSTA}`}>
        <Check aria-hidden className="size-4 max-sm:hidden" /> Instagram
      </button>
      <select disabled={travado} value="" onChange={(e) => e.target.value && fazer(e.target.value, "mandei")} aria-label={`${texto} outro jeito`} className="min-h-10 rounded-full border-2 border-linha-forte bg-superficie px-3 text-sm font-bold">
        <option value="">Outro…</option>
        <option value="ligacao">Liguei</option>
        <option value="email">E-mail</option>
        <option value="msg_linkedin">LinkedIn</option>
        <option value="visita">Visita</option>
      </select>
    </div>
  );

  return (
    <li className={`rounded-2xl border-2 bg-superficie p-3.5 sm:p-4 ${cobrar ? "border-atencao" : "border-contorno"}`}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="font-titulo text-lg leading-tight font-extrabold break-words">{l.empresa}</h3>
          <p className="text-sm text-tinta-suave">{[l.responsavel, l.nicho, [l.cidade, l.bairro].filter(Boolean).join(", "), tel ? foneBonito(tel.replace(/\D/g, "").replace(/^55(\d{10,11})$/, "$1")) : ""].filter(Boolean).join(" · ")}</p>
          {l.porque && <p className="mt-1 text-sm">💡 {l.porque}</p>}
          <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-bold">
            {l.ultimoEm && (
              <span className="rounded-full bg-superficie-2 px-2.5 py-0.5">
                {canalNome(l.ultimoCanal)}, {haDias(l.ultimoEm)}
                {l.tentativas > 1 ? ` · ${l.tentativas} contatos` : ""}
              </span>
            )}
            {cobrar && (
              <span className="inline-flex items-center gap-1 rounded-full bg-atencao px-2.5 py-0.5 text-[#211d3a]">
                <Clock aria-hidden className="size-3" /> Hora de mandar de novo
              </span>
            )}
            {aba === "encerrados" && l.motivoPerda && <span className="rounded-full bg-falha/15 px-2.5 py-0.5">{l.motivoPerda}</span>}
            {mostrarDono && <span className="rounded-full border-2 border-linha-forte px-2">{dono}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {zap && (
            <a href={zap} target="_blank" rel="noreferrer" className={leve}>
              <MessageCircle aria-hidden className="size-4" /> Abrir WhatsApp
            </a>
          )}
          {insta && (
            <a href={insta} target="_blank" rel="noreferrer" className={leve}>
              <Camera aria-hidden className="size-4" /> Abrir Instagram
            </a>
          )}
          {aba !== "encerrados" && !travado && (
            <button type="button" aria-expanded={aberto === "ia"} onClick={() => alternar("ia")} className={leve}>
              <Sparkles aria-hidden className="size-4" /> Mensagem com IA
            </button>
          )}
        </div>
      </div>

      {aberto === "ia" && <MensagemIa id={l.id} tel={tel} insta={insta} escrever={escrever} />}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t-2 border-dashed border-linha pt-3">
        {aba === "chamar" && mandei("Mandei por:")}
        {aba === "esperando" && (
          <>
            <button type="button" disabled={travado} onClick={() => fazer(canal, "respondeu")} className={`${botao} bg-secundaria text-[#211d3a]`}>
              <Check aria-hidden className="size-4" /> Respondeu
            </button>
            {mandei("Mandei de novo por:")}
          </>
        )}
        {(aba === "esperando" || aba === "responderam") && (
          <>
            <button type="button" disabled={travado} aria-expanded={aberto === "reuniao"} onClick={() => (setQuando(amanha10h()), alternar("reuniao"))} className={`${botao} ${aba === "responderam" ? "bg-acao text-acao-texto" : "bg-superficie"}`}>
              Marcar reunião
            </button>
            <button type="button" disabled={travado} onClick={() => fazer(canal, "nao_interessado")} className={`${botao} bg-superficie`}>
              Sem interesse
            </button>
          </>
        )}
        {!l.donoId && !travado && (
          <button type="button" onClick={() => passar("eu")} className={leve}>
            <Hand aria-hidden className="size-4" /> Pegar para mim
          </button>
        )}
        <button type="button" aria-expanded={aberto === "mais"} onClick={() => alternar("mais")} className={`${leve} sm:ml-auto`}>
          <MoreHorizontal aria-hidden className="size-4" /> Mais
        </button>
      </div>

      {aberto === "reuniao" && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-superficie-2 p-3">
          <label className="text-sm font-bold">
            Dia e hora{" "}
            <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="ml-1 min-h-10 rounded-xl border-2 border-contorno bg-superficie px-3" />
          </label>
          <button type="button" disabled={!quando || travado} onClick={() => fazer(canal, "agendou", quando)} className={`${botao} bg-acao text-acao-texto`}>
            Confirmar reunião
          </button>
        </div>
      )}
      {aberto === "mais" && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-superficie-2 p-3">
          <Link href={`/operacao/${l.id}`} className={leve}>
            <ExternalLink aria-hidden className="size-4" /> Abrir ficha
          </Link>
          {aba !== "encerrados" && (
            <>
              {aba === "chamar" && (
                <button type="button" disabled={travado} onClick={() => fazer(canal, "nao_interessado")} className={leve}>
                  Sem interesse
                </button>
              )}
              <button type="button" disabled={travado} onClick={() => fazer("whatsapp", "numero_invalido")} className={leve}>
                Número errado
              </button>
              <select disabled={travado} value="" onChange={(e) => e.target.value && passar(e.target.value === "ninguem" ? "" : e.target.value)} aria-label="Passar o lead para" className="min-h-10 rounded-full border-2 border-linha-forte bg-superficie px-3 text-sm font-bold">
                <option value="">Passar para…</option>
                {equipe
                  .filter((p) => p.id !== l.donoId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id === euId ? "Mim" : p.nome}
                    </option>
                  ))}
                {l.donoId && <option value="ninguem">Deixar sem dono</option>}
              </select>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function MensagemIa({ id, tel, insta, escrever }: { id: string; tel: string | null; insta: string | null; escrever: (id: string, canal: string, instrucao: string) => Promise<Resultado> }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [indo, comecar] = useTransition();
  const zap = linkWhatsapp(tel, texto);
  const gerar = () =>
    comecar(async () => {
      const r = await escrever(id, tel ? "whatsapp" : "dm_instagram", "");
      setErro(r?.erro ?? "");
      if (r?.ok) setTexto(r.ok);
    });
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setErro("Não deu para copiar sozinho. Selecione o texto e copie.");
    }
  };
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-superficie-2 p-3">
      {texto && <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} aria-label="Mensagem" className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm" />}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={indo} onClick={gerar} className={texto ? leve : `${botao} bg-acao text-acao-texto`}>
          <Sparkles aria-hidden className="size-4" /> {indo ? "Escrevendo…" : texto ? "Escrever outra" : "Escrever a mensagem"}
        </button>
        {texto && zap && (
          <a href={zap} target="_blank" rel="noreferrer" className={`${botao} ${ZAP}`}>
            <MessageCircle aria-hidden className="size-4" /> WhatsApp com o texto
          </a>
        )}
        {texto && insta && (
          <a href={insta} target="_blank" rel="noreferrer" onClick={() => void copiar()} className={`${botao} ${INSTA}`}>
            <Camera aria-hidden className="size-4" /> Copiar e abrir Instagram
          </a>
        )}
        {texto && (
          <button type="button" onClick={() => void copiar()} className={leve}>
            {copiado ? "Copiado!" : "Copiar"}
          </button>
        )}
      </div>
      {texto && <p className="text-xs text-tinta-suave">Nada é enviado sozinho. Depois de mandar, marque por onde foi.</p>}
      {erro && <p className="text-sm font-bold text-falha">{erro}</p>}
    </div>
  );
}
