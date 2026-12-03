"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle2, Gift, LoaderCircle, MessagesSquare, X } from "lucide-react";
import { enviarContatoSite, type EstadoContatoSite } from "../acoes";
import { CONTATO, linkWhatsapp, MENSAGENS, TESTE_GRATIS } from "@/lib/site/conteudo";
import { IconeWhats } from "./comum";

/**
 * FORMULÁRIO "FALE COM O TIME" (02/12/2026). Qualquer link do site com `data-contato` abre esta
 * janela em vez de ir para o WhatsApp: `data-contato="teste"` (teste grátis), `"conversar"` ou
 * `"plano:SYN PRO"` (veio de um cartão de plano). O pedido vira lead na Operação do admin.
 * Sem JavaScript, o link segue para #contato.
 */
type Abertura = { interesse: "teste" | "conversar"; plano: string | null };

/** "15991000380" → "(15) 99100-0380" enquanto digita. */
function mascara(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  const meio = d.length === 11 ? 7 : 6;
  if (d.length <= meio) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
}

export function FormularioContato() {
  const janela = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState<Abertura | null>(null);
  const [chave, setChave] = useState(0);

  useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      const alvo = (e.target as Element | null)?.closest?.("[data-contato]");
      if (!alvo) return;
      e.preventDefault();
      const v = alvo.getAttribute("data-contato") ?? "teste";
      setAberto(v.startsWith("plano:") ? { interesse: "teste", plano: v.slice(6) } : { interesse: v === "conversar" ? "conversar" : "teste", plano: null });
      setChave((k) => k + 1);
    };
    document.addEventListener("click", aoClicar);
    return () => document.removeEventListener("click", aoClicar);
  }, []);

  useEffect(() => {
    const d = janela.current;
    if (aberto && d && !d.open) d.showModal();
  }, [aberto, chave]);

  const fechar = () => {
    janela.current?.close();
    setAberto(null);
  };

  return (
    <dialog
      ref={janela}
      onClose={() => setAberto(null)}
      onClick={(e) => e.target === janela.current && fechar()}
      aria-labelledby="titulo-form-contato"
      className="form-contato m-auto w-[min(30rem,calc(100%-1.5rem))] rounded-[24px] bg-white p-0 text-site-marinho shadow-[0_30px_80px_-30px_rgb(10_20_60/0.6)] backdrop:bg-[#0a1633]/55 backdrop:backdrop-blur-[3px]"
    >
      {aberto && <Conteudo key={chave} abertura={aberto} fechar={fechar} />}
    </dialog>
  );
}

function Conteudo({ abertura, fechar }: { abertura: Abertura; fechar: () => void }) {
  const [estado, enviar, enviando] = useActionState<EstadoContatoSite, FormData>(enviarContatoSite, null);
  const [interesse, setInteresse] = useState(abertura.interesse);
  // campos controlados: o React limpa o formulário depois do envio, e no erro a pessoa não perde o que digitou
  const [nome, setNome] = useState("");
  const [negocio, setNegocio] = useState("");
  const [whats, setWhats] = useState("");
  const [abertoEm] = useState(() => Date.now());

  if (estado?.ok) {
    return (
      <div className="relative p-7 text-center sm:p-9">
        <BotaoFechar fechar={fechar} />
        <CheckCircle2 className="mx-auto size-14 text-site-whats" strokeWidth={1.7} aria-hidden />
        <h2 id="titulo-form-contato" className="mt-4 text-[24px] font-semibold">
          Pronto{estado.nome ? `, ${estado.nome}` : ""}!
        </h2>
        <p className="mt-3 text-[16px] leading-relaxed text-site-texto">
          Recebemos o seu pedido. Alguém do nosso time vai te chamar no <strong className="text-site-marinho">WhatsApp</strong> em
          breve para {interesse === "teste" ? "liberar o seu teste grátis" : "conversar sobre a sua empresa"}.
        </p>
        <button type="button" onClick={fechar} className="botao-site mt-7 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-site-azul px-6 text-[15px] font-semibold text-white hover:bg-site-azul-escuro">
          Continuar no site
        </button>
      </div>
    );
  }

  return (
    <form action={enviar} className="relative p-6 sm:p-8">
      <BotaoFechar fechar={fechar} />
      <span className="grid size-12 place-items-center rounded-2xl bg-[#e8f8ee] text-[#0b7a43]">
        {interesse === "teste" ? <Gift className="size-6" strokeWidth={1.9} aria-hidden /> : <MessagesSquare className="size-6" strokeWidth={1.9} aria-hidden />}
      </span>
      <h2 id="titulo-form-contato" className="mt-4 pr-8 text-[23px] leading-tight font-semibold sm:text-[25px]">
        {interesse === "teste" ? `Teste a SYN grátis por ${TESTE_GRATIS.dias} dias` : "Fale com o nosso time"}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-site-texto">
        {abertura.plano ? `Você se interessou pelo ${abertura.plano}. ` : ""}
        Deixe seus dados e o nosso time te chama no WhatsApp para entender o seu negócio e passar os valores.
      </p>

      <fieldset className="mt-5 grid grid-cols-2 gap-2">
        <legend className="sr-only">O que você prefere?</legend>
        {([
          ["teste", `Testar grátis (${TESTE_GRATIS.dias} dias)`],
          ["conversar", "Só conversar"],
        ] as const).map(([v, rotulo]) => (
          <label
            key={v}
            className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-center text-[14px] font-semibold transition-colors ${
              interesse === v ? "border-site-azul bg-[#edf2fe] text-site-azul" : "border-site-linha text-site-texto hover:border-site-azul/40"
            }`}
          >
            <input type="radio" name="interesse" value={v} checked={interesse === v} onChange={() => setInteresse(v)} className="sr-only" />
            {rotulo}
          </label>
        ))}
      </fieldset>

      <div className="mt-4 space-y-3.5">
        <Campo rotulo="Nome completo" nome="nome" autoComplete="name" placeholder="Ex.: Ana Souza" valor={nome} aoMudar={setNome} />
        <Campo rotulo="Qual o ramo do seu negócio?" nome="negocio" autoComplete="off" placeholder="Ex.: clínica odontológica, estética, barbearia" valor={negocio} aoMudar={setNegocio} />
        <Campo
          rotulo="Seu WhatsApp (com DDD)"
          nome="whatsapp"
          tipo="tel"
          autoComplete="tel-national"
          placeholder="(15) 99999-9999"
          valor={whats}
          aoMudar={(v) => setWhats(mascara(v))}
        />
      </div>
      {/* armadilha para robôs: escondida de quem usa o site */}
      <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
        <label>
          Não preencha
          <input name="empresa_site" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <input type="hidden" name="aberto_em" value={abertoEm} />
      {abertura.plano && <input type="hidden" name="plano" value={abertura.plano} />}

      {estado && !estado.ok && (
        <p role="alert" className="mt-4 rounded-xl bg-[#fdecec] px-4 py-2.5 text-[14px] font-medium text-[#b42330]">
          {estado.erro}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="botao-site mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-site-whats px-6 text-[16px] font-semibold text-white shadow-[0_10px_24px_-12px_rgb(31_168_85/0.8)] hover:bg-[#178a45] disabled:opacity-70"
      >
        {enviando ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <IconeWhats className="size-5" />}
        {enviando ? "Enviando…" : interesse === "teste" ? "Quero meu teste grátis" : "Quero que me chamem"}
      </button>
      <p className="mt-3 text-center text-[12.5px] leading-relaxed text-site-texto">
        Sem compromisso. Seus dados são usados só para falar com você sobre a SYN (
        <a href="/privacidade" className="underline hover:text-site-azul">
          privacidade
        </a>
        ). Prefere chamar agora?{" "}
        <a href={linkWhatsapp(interesse === "teste" ? MENSAGENS.testeGratis : MENSAGENS.geral, CONTATO)} target="_blank" rel="noopener noreferrer" className="font-semibold text-site-azul hover:underline">
          Abrir o WhatsApp
        </a>
      </p>
    </form>
  );
}

function BotaoFechar({ fechar }: { fechar: () => void }) {
  return (
    <button type="button" onClick={fechar} aria-label="Fechar" className="absolute top-4 right-4 grid size-9 place-items-center rounded-full text-site-texto hover:bg-site-fundo hover:text-site-marinho">
      <X className="size-5" />
    </button>
  );
}

function Campo({
  rotulo,
  nome,
  tipo = "text",
  autoComplete,
  placeholder,
  valor,
  aoMudar,
}: {
  rotulo: string;
  nome: string;
  tipo?: string;
  autoComplete?: string;
  placeholder?: string;
  valor: string;
  aoMudar: (v: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-[14px] font-semibold text-site-marinho">{rotulo}</span>
      <input
        name={nome}
        type={tipo}
        required
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        inputMode={tipo === "tel" ? "tel" : undefined}
        className="mt-1.5 block min-h-12 w-full rounded-xl border border-site-linha bg-white px-4 text-[16px] text-site-marinho outline-none placeholder:text-site-texto/50 focus:border-site-azul focus:ring-3 focus:ring-site-azul/15"
      />
    </label>
  );
}
