"use client";

import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { RotateCcw, Send } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { TextoWhatsapp } from "@/components/conversas/texto-whatsapp";
import type { ConversaTeste } from "@/lib/conversa-teste";
import type { FalaGrupo } from "@/lib/reservas-teste";

const hora = (iso: string) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
const SITUACAO = { digitando: "digitando…", pensando: "a IA está pensando…", esperando: "esperando o cliente terminar de escrever…" } as const;

/**
 * Os celulares do teste: o cliente falando com a IA, o grupo 🍽️ Reservas simulado recebendo o aviso e
 * (22/12/2026) o grupo ✍️ Anotar reservas simulado, onde a equipe lança reserva escrevendo do seu jeito.
 */
export function TestarReservas({
  nome,
  conversa,
  grupo,
  anotar,
  enviar,
  escrever,
  escreverAnotar,
  recomecar,
}: {
  nome: string;
  conversa: ConversaTeste;
  grupo: FalaGrupo[];
  anotar: FalaGrupo[];
  enviar: (texto: string) => Promise<void>;
  escrever: (texto: string) => Promise<void>;
  escreverAnotar: (texto: string) => Promise<void>;
  recomecar: () => Promise<void>;
}) {
  const travado = useContext(SomenteLeitura);
  return (
    <div className="space-y-3">
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        <Celular
          titulo={`📱 Você, como cliente de ${nome}`}
          legenda="A IA responde com o prompt deste cliente."
          rotulo="Mensagem do cliente"
          exemplo="Escreva como um cliente"
          sugestoes={conversa.falas.length ? [] : ["Quero reservar uma mesa para 4 pessoas amanhã às 20h, nome Ana"]}
          enviar={enviar}
          travado={travado}
          quantas={conversa.falas.length}
          rodape={conversa.situacao ? SITUACAO[conversa.situacao] : null}
        >
          {conversa.falas.map((f, i) => (
            <Balao key={f.id ?? i} meu={f.de === "cliente"} nome={f.erro ? "Erro" : f.de === "cliente" ? "Cliente" : "IA"} em={f.em} texto={f.texto} erro={f.erro} />
          ))}
        </Celular>
        <Celular
          titulo={`👥 Grupo simulado: 🍽️ Reservas | ${nome}`}
          legenda="O aviso chega aqui quando a IA fechar a reserva."
          rotulo="Mensagem no grupo"
          exemplo="Ex.: cancelar 4821"
          sugestoes={["hoje", "amanhã", "ajuda"]}
          enviar={escrever}
          travado={travado}
          quantas={grupo.length}
        >
          {grupo.map((f) => (
            <Balao key={f.id} meu={f.de === "equipe"} nome={f.de === "syn" ? "SYN" : (f.quem ?? "Equipe")} em={f.em} texto={f.texto} />
          ))}
        </Celular>
        <Celular
          titulo={`✍️ Grupo simulado: Anotar reservas | ${nome}`}
          legenda="Você é o garçom: escreva a reserva do seu jeito. Lançada, o aviso aparece no grupo de Reservas."
          rotulo="Mensagem no grupo Anotar reservas"
          exemplo="Ex.: mesa pra 6 sexta 20h, nome Carla"
          sugestoes={anotar.length ? [] : ["mesa pra 6 sexta 20h no nome da Carla, aniversário", "reserva amanhã pra 4", "cancela a reserva da Carla de sexta"]}
          enviar={escreverAnotar}
          travado={travado}
          quantas={anotar.length}
        >
          {anotar.map((f) => (
            <Balao key={f.id} meu={f.de === "equipe"} nome={f.de === "syn" ? `${nome} (IA)` : (f.quem ?? "Equipe")} em={f.em} texto={f.texto} />
          ))}
        </Celular>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-tinta-suave">A conversa usa a IA de verdade (gasta tokens). As reservas ficam marcadas 🧪 TESTE e não ocupam lugar.</p>
        <button type="button" className="inline-flex items-center gap-1 font-bold hover:underline disabled:opacity-50" disabled={travado} onClick={() => void recomecar()}>
          <RotateCcw aria-hidden className="size-4" /> Recomeçar o teste
        </button>
      </div>
    </div>
  );
}

function Celular({
  titulo,
  legenda,
  rotulo,
  exemplo,
  sugestoes,
  enviar,
  travado,
  quantas,
  rodape,
  children,
}: {
  titulo: string;
  legenda: string;
  rotulo: string;
  exemplo: string;
  sugestoes: string[];
  enviar: (texto: string) => Promise<void>;
  travado: boolean;
  quantas: number;
  rodape?: string | null;
  children: ReactNode;
}) {
  const [texto, setTexto] = useState("");
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  // rola só a caixa da conversa, nunca a página
  useEffect(() => {
    caixa.current?.scrollTo({ top: caixa.current.scrollHeight, behavior: "smooth" });
  }, [quantas, rodape]);

  async function mandar(t: string) {
    if (!t.trim() || indo || travado) return;
    setIndo(true);
    setErro(false);
    try {
      await enviar(t.trim());
      setTexto("");
    } catch {
      setErro(true);
    } finally {
      setIndo(false);
    }
  }

  return (
    <section aria-label={titulo} className="flex min-w-0 flex-col overflow-hidden rounded-xl border-2 border-contorno">
      <header className="border-b-2 border-contorno bg-superficie-2 px-3 py-2">
        <p className="truncate text-sm font-extrabold">{titulo}</p>
        <p className="text-xs text-tinta-suave">{legenda}</p>
      </header>
      <div ref={caixa} aria-live="polite" className="flex h-80 flex-col gap-2 overflow-y-auto overscroll-contain bg-superficie-2/40 p-3">
        {quantas === 0 && <p className="m-auto max-w-xs text-center text-sm text-tinta-suave">Nada ainda.</p>}
        {children}
        {rodape && <p className="text-sm text-tinta-suave">{rodape}</p>}
      </div>
      {sugestoes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3 pt-2">
          {sugestoes.map((s) => (
            <button key={s} type="button" disabled={travado || indo} onClick={() => void mandar(s)} className="rounded-full border-2 border-linha px-2.5 py-0.5 text-left text-xs font-semibold hover:border-contorno disabled:opacity-50">
              {s}
            </button>
          ))}
        </div>
      )}
      {erro && <p className="px-3 pt-2 text-sm font-semibold text-falha">Não enviou. Tente de novo.</p>}
      <form
        className="mt-auto flex gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void mandar(texto);
        }}
      >
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label={rotulo}
          placeholder={exemplo}
          maxLength={1000}
          disabled={travado}
          className="min-w-0 flex-1 rounded-full border-2 border-contorno bg-superficie px-4 py-2 text-sm"
        />
        <button type="submit" aria-label={`Enviar: ${rotulo}`} disabled={travado || indo || !texto.trim()} className="botao botao-primario px-4">
          <Send aria-hidden className="size-4" />
        </button>
      </form>
    </section>
  );
}

function Balao({ meu, nome, em, texto, erro }: { meu: boolean; nome: string; em: string; texto: string; erro?: boolean }) {
  const cor = erro ? "border-falha bg-falha/10" : meu ? "rounded-tr-sm border-ok/30 bg-ok/15" : "rounded-tl-sm border-linha bg-superficie";
  return (
    <div className={`flex ${meu ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[88%] rounded-2xl border px-3 py-1.5 text-sm ${cor}`}>
        <p className="text-xs font-extrabold">
          {nome}{" "}
          <span className="font-normal text-tinta-suave" suppressHydrationWarning>
            {hora(em)}
          </span>
        </p>
        <TextoWhatsapp texto={texto} />
      </div>
    </div>
  );
}
