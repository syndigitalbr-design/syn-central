"use client";

import { useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, Link2, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { Aviso } from "@/components/ui";
import type { Catalogo } from "@/lib/catalogos";

const campo = "w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta placeholder:text-tinta-suave/70";
const botaozinho = "inline-flex items-center gap-1.5 rounded-full border border-linha px-3 py-1.5 text-sm font-semibold text-tinta-media transition hover:border-azul hover:text-azul disabled:opacity-50";
const LIMITE = 8 * 1024 * 1024;
const br = (d: string) => d.split("-").reverse().join("/");
type Retorno = { ok?: string; erro?: string };

async function mandar(endereco: string, corpo: FormData): Promise<Retorno> {
  try {
    const r = await fetch(endereco, { method: "POST", body: corpo });
    return (await r.json().catch(() => ({ erro: "Resposta inválida do painel. Tente de novo." }))) as Retorno;
  } catch {
    return { erro: "Não deu para enviar. Confira a internet e tente de novo." };
  }
}

function Rotulo({ texto, ajuda, children }: { texto: string; ajuda?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-sm font-semibold text-tinta">{texto}</span>
      {ajuda && <span className="mb-1 block text-xs text-tinta-suave">{ajuda}</span>}
      {children}
    </label>
  );
}

function Ficha({ c, hoje, endereco, fechar, avisar }: { c?: Catalogo; hoje: string; endereco: string; fechar: () => void; avisar: (r: Retorno) => void }) {
  const precisaNovo = !c?.tipo || c.situacao === "vencido";
  const [tipo, setTipo] = useState<"pdf" | "link">(c?.tipo ?? "pdf");
  const [trocar, setTrocar] = useState(precisaNovo);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const vencido = c?.situacao === "vencido";
  return (
    <form
      className="space-y-4 rounded-2xl border border-azul/40 bg-superficie p-4 sm:p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const a = f.get("arquivo");
        if (a instanceof File && a.size > LIMITE) return setErro("O PDF passa de 8 MB. Coloque no Google Drive e use a opção Link.");
        setEnviando(true);
        setErro("");
        const r = await mandar(endereco, f);
        setEnviando(false);
        if (r.erro || !r.ok) return setErro(r.erro ?? "Não deu para salvar.");
        avisar(r);
        fechar();
      }}
    >
      <h2 className="font-semibold text-tinta">{!c ? "Novo catálogo" : vencido ? `Colocar o novo no lugar de “${c.nome}”` : `Mudar “${c.nome}”`}</h2>
      <input type="hidden" name="acao" value="salvar" />
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_190px]">
        <Rotulo texto="Nome">
          <input className={campo} name="nome" required maxLength={80} defaultValue={c?.nome} placeholder="Ex.: Promoções de janeiro" />
        </Rotulo>
        <Rotulo texto="Vence em (opcional)">
          <input className={campo} name="valeAte" type="date" min={hoje} defaultValue={vencido ? "" : (c?.valeAte ?? "")} />
        </Rotulo>
      </div>
      <p className="-mt-2 text-xs text-tinta-suave">A IA manda até o fim desse dia. Depois, o PDF ou o link é apagado sozinho. Guarde uma cópia se for precisar dele. Sem data, fica no ar até você tirar.</p>
      {trocar ? (
        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold text-tinta">Catálogo</legend>
          <div className="flex flex-wrap gap-2">
            {(["pdf", "link"] as const).map((t) => (
              <label key={t} className="flex cursor-pointer items-center gap-2 rounded-xl border border-linha px-3 py-2 text-sm font-semibold text-tinta-media has-[:checked]:border-azul has-[:checked]:bg-azul/10 has-[:checked]:text-azul">
                <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} />
                {t === "pdf" ? "PDF (até 8 MB)" : "Link"}
              </label>
            ))}
          </div>
          {tipo === "pdf" ? (
            <input name="arquivo" type="file" accept="application/pdf" required aria-label="PDF do catálogo" className="block w-full text-sm text-tinta-media file:mr-3 file:rounded-full file:border file:border-linha file:bg-superficie-2 file:px-3 file:py-1.5 file:font-semibold file:text-tinta" />
          ) : (
            <Rotulo texto="Link do catálogo" ajuda="No Google Drive: Compartilhar → “Qualquer pessoa com o link” → Copiar link.">
              <input className={campo} name="link" type="url" required maxLength={500} defaultValue={c?.link ?? ""} placeholder="https://drive.google.com/…" />
            </Rotulo>
          )}
        </fieldset>
      ) : (
        <button type="button" onClick={() => setTrocar(true)} className={botaozinho}>
          {c?.tipo === "link" ? <Link2 aria-hidden className="size-4" /> : <FileText aria-hidden className="size-4" />} Trocar o {c?.tipo === "link" ? "link" : "PDF"}
        </button>
      )}
      <Rotulo texto="O que tem nele" ajuda="É por aqui que a IA sabe qual catálogo mandar. Se quiser, diga em que página está cada marca. Trocou o catálogo? Confira se as páginas mudaram.">
        <textarea className={campo} name="resumo" required rows={5} maxLength={3000} defaultValue={c?.resumo} placeholder="Ex.: Promoções de janeiro da Nadir e da Plasútil: copos, potes e assadeiras. Nadir na página 2, Plasútil na página 9." />
      </Rotulo>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={enviando} className="botao botao-primario">
          {enviando ? "Enviando…" : "Salvar"}
        </button>
        <button type="button" onClick={fechar} disabled={enviando} className="botao botao-discreto">
          Cancelar
        </button>
      </div>
    </form>
  );
}

const SELO = { "no ar": "bg-ok/15 text-ok", pausado: "bg-realce text-tinta-media", vencido: "bg-falha/10 text-falha" } as const;

/**
 * CATÁLOGOS (28/12/2026). Uma tela só, usada no painel do cliente e no admin: vários catálogos, em PDF
 * ou link, com data de vencimento. `endereco` é a rota que recebe (cada painel tem a sua, com o seu login).
 */
export function EditorCatalogos({ lista, hoje, endereco }: { lista: Catalogo[]; hoje: string; endereco: string }) {
  const somenteLeitura = useContext(SomenteLeitura);
  const router = useRouter();
  const [aberto, setAberto] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [r, setR] = useState<Retorno | null>(null);
  const avisar = (x: Retorno) => {
    setR(x);
    if (x.ok) router.refresh();
  };
  const fazer = async (acao: "pausar" | "voltar" | "remover", id: string) => {
    const f = new FormData();
    f.set("acao", acao);
    f.set("id", id);
    setOcupado(true);
    avisar(await mandar(endereco, f));
    setOcupado(false);
    setRemovendo(null);
  };
  return (
    <div className="space-y-4">
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {aberto === "novo" ? (
        <Ficha hoje={hoje} endereco={endereco} fechar={() => setAberto(null)} avisar={avisar} />
      ) : (
        !somenteLeitura && (
          <button type="button" onClick={() => (setAberto("novo"), setR(null))} className="botao botao-primario">
            <Plus aria-hidden className="size-4" /> Adicionar catálogo
          </button>
        )
      )}
      {lista.length === 0 && aberto !== "novo" && <p className="rounded-xl border border-dashed border-linha p-4 text-sm text-tinta-suave">Nenhum catálogo ainda. Adicione o primeiro, e a IA passa a mandar quando pedirem.</p>}
      <ul className="space-y-3">
        {lista.map((c) =>
          aberto === c.id ? (
            <li key={c.id}>
              <Ficha c={c} hoje={hoje} endereco={endereco} fechar={() => setAberto(null)} avisar={avisar} />
            </li>
          ) : (
            <li key={c.id} className={`rounded-2xl border bg-superficie p-4 ${c.situacao === "vencido" ? "border-falha/40" : "border-linha"}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="min-w-0 font-semibold break-words text-tinta">{c.nome}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${SELO[c.situacao]}`}>{c.situacao}</span>
              </div>
              <p className="mt-1 text-sm text-tinta-suave">
                {c.situacao === "vencido" ? (
                  <>Venceu em {br(c.valeAte!)}. A IA não manda mais, e o PDF ou o link é apagado sozinho. Coloque o novo.</>
                ) : (
                  <>
                    {c.tipo === "link" ? "Link" : `PDF${c.bytes ? ` · ${(c.bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB` : ""}`} · {c.valeAte ? `vence em ${br(c.valeAte)}` : "sem vencimento"}
                  </>
                )}
              </p>
              <p className="mt-2 line-clamp-2 text-sm whitespace-pre-line text-tinta-media">{c.resumo}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {c.tipo && c.situacao !== "vencido" && (
                  <a className={botaozinho} href={c.link ?? `${endereco}?id=${c.id}`} target="_blank" rel="noreferrer">
                    <ExternalLink aria-hidden className="size-4" /> Abrir
                  </a>
                )}
                {!somenteLeitura && (
                  <>
                    <button type="button" className={botaozinho} disabled={ocupado} onClick={() => (setAberto(c.id), setR(null))}>
                      <Pencil aria-hidden className="size-4" /> {c.situacao === "vencido" ? "Colocar o novo" : "Mudar"}
                    </button>
                    {c.situacao !== "vencido" && (
                      <button type="button" className={botaozinho} disabled={ocupado} onClick={() => fazer(c.situacao === "pausado" ? "voltar" : "pausar", c.id)}>
                        {c.situacao === "pausado" ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />} {c.situacao === "pausado" ? "Voltar a mandar" : "Pausar"}
                      </button>
                    )}
                    {removendo === c.id ? (
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        Remover de vez?
                        <button type="button" className={`${botaozinho} border-falha text-falha`} disabled={ocupado} onClick={() => fazer("remover", c.id)}>
                          Sim, remover
                        </button>
                        <button type="button" className={botaozinho} disabled={ocupado} onClick={() => setRemovendo(null)}>
                          Não
                        </button>
                      </span>
                    ) : (
                      <button type="button" className={botaozinho} disabled={ocupado} onClick={() => setRemovendo(c.id)}>
                        <Trash2 aria-hidden className="size-4" /> Remover
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
