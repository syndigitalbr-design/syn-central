"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Plus, Trash2, Upload } from "lucide-react";
import { Aviso } from "@/components/ui";
import type { Cardapio } from "@/lib/cardapio";
import { acharIlegiveis, corrigirIlegivel } from "@/lib/cardapio-texto";

const cartao = "rounded-2xl border border-linha bg-superficie p-4 sm:p-5";
const redondo = "inline-flex items-center gap-1.5 rounded-full border border-linha px-3 py-1.5 text-sm font-semibold transition disabled:opacity-60";
const LIMITE = 8 * 1024 * 1024;
type Retorno = { ok?: string; erro?: string };
/** Manda para o servidor. `onde` é o botão que mostra o "aguarde" e o recado. */
type Mandar = (onde: string, f: FormData) => Promise<boolean>;
type Estado = { ocupado: string | null; mandar: Mandar; aviso: (onde: string) => ReactNode };

/**
 * CARDÁPIO (28/12/2026), a mesma peça no painel do cliente e no admin: manda o arquivo e a IA já usa. Dá
 * para trocar, remover, corrigir o que ela leu e, se precisar, ter mais de um.
 */
export function EditorCardapio({ lista, endereco }: { lista: Cardapio[]; endereco: string }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [r, setR] = useState<(Retorno & { onde: string }) | null>(null);
  const [outro, setOutro] = useState(false);
  const mandar: Mandar = async (onde, f) => {
    const a = f.get("arquivo");
    if (a instanceof File && a.size > LIMITE) {
      setR({ onde, erro: "O arquivo passa de 8 MB. Diminua o PDF e tente de novo." });
      return false;
    }
    setOcupado(onde);
    setR(null);
    let x: Retorno;
    try {
      const resp = await fetch(endereco, { method: "POST", body: f });
      x = (await resp.json().catch(() => ({ erro: "O painel demorou para responder. Atualize a página e veja se o cardápio mudou." }))) as Retorno;
    } catch {
      x = { erro: "Não deu para enviar. Confira a internet e tente de novo." };
    }
    setOcupado(null);
    // o que entrou ou saiu avisa no topo: o quadro de onde veio pode não existir mais
    setR({ ...x, onde: x.ok && /^(novo|outro|remover)/.test(onde) ? "topo" : onde });
    if (x.ok) router.refresh();
    return !!x.ok;
  };
  const e: Estado = { ocupado, mandar, aviso: (onde) => r?.onde === onde && <Aviso tipo={r.erro ? "erro" : "ok"}>{r.erro ?? r.ok}</Aviso> };
  return (
    <div className="space-y-4">
      {e.aviso("topo")}
      {lista.length === 0 && (
        <section className={`${cartao} space-y-3`}>
          <h2 className="font-semibold text-tinta">Adicionar o cardápio</h2>
          <p className="text-sm text-tinta-media">Escolha o arquivo e pronto: a IA lê sozinha, responde por ele e manda para quem pedir.</p>
          <Enviar onde="novo" botao="Enviar cardápio" e={e} />
        </section>
      )}
      {lista.map((c) => (
        <UmCardapio key={c.id} c={c} endereco={endereco} unico={lista.length === 1} e={e} />
      ))}
      {lista.length > 0 &&
        (outro ? (
          <section className={`${cartao} space-y-3`}>
            <h2 className="font-semibold text-tinta">Outro cardápio</h2>
            <p className="text-sm text-tinta-media">Ele se soma ao que já existe. Para colocar um novo no lugar do atual, use “Trocar”.</p>
            <Enviar onde="outro" botao="Adicionar" e={e} comNome feito={() => setOutro(false)} />
            <button type="button" onClick={() => setOutro(false)} className="text-sm font-semibold text-tinta-suave hover:underline">
              Cancelar
            </button>
          </section>
        ) : (
          <button type="button" onClick={() => setOutro(true)} className={`${redondo} text-tinta-media hover:border-azul hover:text-azul`}>
            <Plus aria-hidden className="size-4" /> Adicionar outro cardápio
          </button>
        ))}
    </div>
  );
}

function Enviar({ onde, id, botao, e, comNome, feito }: { onde: string; id?: string; botao: string; e: Estado; comNome?: boolean; feito?: () => void }) {
  const enviar = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const f = new FormData(form);
    if (id) f.set("id", id);
    if (await e.mandar(onde, f)) {
      form.reset();
      feito?.();
    }
  };
  return (
    <form onSubmit={enviar} className="space-y-3">
      {comNome && (
        <input name="outro" required maxLength={60} placeholder="Nome (ex.: Bebidas)" aria-label="Nome do outro cardápio" className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta sm:max-w-xs" />
      )}
      <input
        name="arquivo"
        type="file"
        required
        disabled={!!e.ocupado}
        accept="application/pdf,image/jpeg,image/png,image/webp"
        aria-label="Arquivo do cardápio"
        className="block w-full text-sm text-tinta-media file:mr-3 file:rounded-full file:border file:border-linha file:bg-superficie-2 file:px-3 file:py-1.5 file:font-semibold file:text-tinta"
      />
      <p className="text-xs text-tinta-suave">PDF ou foto, até 8 MB.</p>
      <button type="submit" disabled={!!e.ocupado} className="botao botao-primario">
        <Upload aria-hidden className="size-4" /> {e.ocupado === onde ? "A IA está lendo… (até 1 minuto)" : botao}
      </button>
      {e.aviso(onde)}
    </form>
  );
}

function UmCardapio({ c, endereco, unico, e }: { c: Cardapio; endereco: string; unico: boolean; e: Estado }) {
  const arquivo = `${endereco}?id=${c.id}&v=${c.versao}`;
  const faltas = acharIlegiveis(c.texto);
  const corrigir = (onde: string, texto: string) => {
    const f = new FormData();
    f.set("acao", "corrigir");
    f.set("id", c.id);
    f.set("texto", texto);
    return e.mandar(onde, f);
  };
  const remover = () => {
    if (!window.confirm(`Remover ${unico ? "o cardápio" : `“${c.nome}”`} por completo? Saem o arquivo e tudo o que a IA leu dele.${unico ? " Ela para de falar os preços até você adicionar outro." : ""}`)) return;
    const f = new FormData();
    f.set("acao", "remover");
    f.set("id", c.id);
    void e.mandar(`remover-${c.id}`, f);
  };
  return (
    <section className={`${cartao} space-y-4`} aria-label={c.nome}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <h2 className="font-semibold text-tinta">{unico ? "Cardápio atual" : c.nome}</h2>
          {c.em && (
            <p className="text-xs text-tinta-suave">
              Enviado em {new Date(c.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}
              {c.quem ? ` por ${c.quem}` : ""}
            </p>
          )}
        </div>
        {c.tipo && (
          <a href={arquivo} target="_blank" rel="noreferrer" className={`${redondo} text-tinta-media hover:border-azul hover:text-azul`}>
            <ExternalLink aria-hidden className="size-4" /> Abrir
          </a>
        )}
        <button type="button" onClick={remover} disabled={!!e.ocupado} className={`${redondo} text-falha hover:border-falha`}>
          <Trash2 aria-hidden className="size-4" /> {e.ocupado === `remover-${c.id}` ? "Removendo…" : "Remover cardápio"}
        </button>
      </div>
      {e.aviso(`remover-${c.id}`)}

      {faltas.length > 0 && (
        <div className="space-y-3 rounded-xl border border-falha p-3 sm:p-4">
          <p className="text-sm font-semibold text-tinta">
            ⚠️ {faltas.length === 1 ? "Falta 1 informação que a IA não conseguiu ler." : `Faltam ${faltas.length} informações que a IA não conseguiu ler.`} O resto já está valendo. Enquanto isso, se perguntarem desse item, ela diz que a equipe confirma.
          </p>
          <ol className="space-y-3">
            {faltas.map((x) => (
              <li key={`${x.linha}${x.texto}`} className="space-y-2 rounded-lg bg-superficie-2 p-3 text-sm text-tinta-media">
                {x.onde && <p className="font-semibold text-tinta">📍 {x.onde}</p>}
                <div className="border-l-2 border-linha pl-3">
                  {x.antes && <p className="text-tinta-suave">{x.antes}</p>}
                  <p className="font-semibold text-tinta">➡️ {x.texto}</p>
                  {x.depois && <p className="text-tinta-suave">{x.depois}</p>}
                </div>
                {x.motivo && <p>O que falta: {x.motivo}.</p>}
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    const certo = String(new FormData(ev.currentTarget).get("certo") ?? "").trim();
                    if (certo) void corrigir(`falta-${c.id}`, corrigirIlegivel(c.texto, x.linha, certo));
                  }}
                >
                  <input name="certo" required maxLength={300} placeholder="Escreva só o que falta" aria-label={`O que falta em: ${x.texto}`} className="min-w-0 flex-1 basis-52 rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta" />
                  <button type="submit" disabled={!!e.ocupado} className="botao botao-secundario">
                    Corrigir
                  </button>
                  <button type="button" disabled={!!e.ocupado} onClick={() => window.confirm("Tirar esta linha do que a IA sabe? O arquivo continua igual.") && void corrigir(`falta-${c.id}`, corrigirIlegivel(c.texto, x.linha, null))} className={`${redondo} text-tinta-media`}>
                    Tirar esta linha
                  </button>
                  {c.tipo === "pdf" && (
                    <a href={`${arquivo}${x.pagina ? `#page=${x.pagina}` : ""}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-azul hover:underline">
                      {x.pagina ? `Ver a página ${x.pagina} do PDF` : "Ver o PDF"}
                    </a>
                  )}
                </form>
              </li>
            ))}
          </ol>
        </div>
      )}
      {e.aviso(`falta-${c.id}`)}

      <details className="rounded-xl border border-linha p-3" open={!c.tipo}>
        <summary className="cursor-pointer text-sm font-semibold text-tinta">Trocar por um novo</summary>
        <div className="mt-3">
          <Enviar onde={`trocar-${c.id}`} id={c.id} botao="Trocar cardápio" e={e} />
        </div>
      </details>

      {/* no celular o PDF não abre dentro da página: fica o botão Abrir */}
      {c.tipo === "pdf" && <iframe key={arquivo} src={arquivo} title={c.nome} loading="lazy" className="hidden h-[70vh] w-full rounded-xl border border-linha sm:block" />}
      {c.tipo === "imagem" && (
        // eslint-disable-next-line @next/next/no-img-element -- arquivo do banco, só com login
        <img key={arquivo} src={arquivo} alt={c.nome} className="max-h-[70vh] rounded-xl border border-linha" />
      )}
      {!c.tipo && <p className="text-sm text-tinta-suave">A IA já conhece este cardápio, mas falta o arquivo. Mande o PDF em “Trocar”.</p>}

      <details className="rounded-xl border border-linha p-3">
        <summary className="cursor-pointer text-sm font-semibold text-tinta">Ver ou corrigir o que a IA leu</summary>
        <form
          key={c.texto}
          className="mt-3 space-y-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            void corrigir(`texto-${c.id}`, String(new FormData(ev.currentTarget).get("texto") ?? ""));
          }}
        >
          <p className="text-xs text-tinta-suave">É por este texto que ela responde. Mude aqui se algum preço estiver errado.</p>
          <textarea name="texto" required rows={14} defaultValue={c.texto} aria-label="O que a IA leu" className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta" />
          <button type="submit" disabled={!!e.ocupado} className="botao botao-secundario">
            {e.ocupado === `texto-${c.id}` ? "Salvando…" : "Salvar correção"}
          </button>
        </form>
        {e.aviso(`texto-${c.id}`)}
      </details>
    </section>
  );
}
