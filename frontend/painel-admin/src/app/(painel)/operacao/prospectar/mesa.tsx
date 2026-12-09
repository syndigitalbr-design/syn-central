"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AtSign, Camera, Mail, MessageCircle, Phone, Sparkles, Undo2 } from "lucide-react";
import type { Resultado } from "@/components/formulario";
import { BOTOES_POR_CANAL, type CanalProspeccao } from "@/lib/crm-funil-base";

type Lead = {
  id: string;
  empresa: string;
  linha: string;
  porque: string | null;
  whatsapp: string | null;
  fone: string | null;
  instagram: string | null;
  email: string | null;
  situacao: string;
  corSituacao: string;
  ultimo: string | null;
};

const grande =
  "flex items-center justify-center gap-2 rounded-2xl border-2 border-contorno px-4 py-3 font-titulo text-lg font-extrabold shadow-[4px_4px_0_var(--sombra)] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none disabled:opacity-50";
const amanha10h = () => {
  const d = new Date(Date.now() - 3 * 3600_000 + 86_400_000);
  return `${d.toISOString().slice(0, 10)}T10:00`;
};

/**
 * PROSPECTAR, um lead por vez (09/12/2026, "tem que ser super visual o que devemos fazer").
 * 1. Fale com ele (WhatsApp, ligar, Instagram, e-mail; a IA escreve a mensagem);
 * 2. Como foi? (botões grandes do canal usado). Registrou → vai sozinho para o próximo lead.
 */
export function MesaDoLead({
  lead,
  proximo,
  escrever,
  registrar,
  devolver,
  children,
}: {
  lead: Lead;
  proximo: string | null;
  escrever: (contatoId: string, canal: string, instrucao: string) => Promise<Resultado>;
  registrar: (id: string, canal: string, resultado: string, quando?: string) => Promise<Resultado>;
  devolver: (ids: string[], para: string) => Promise<Resultado>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [canal, setCanal] = useState<CanalProspeccao>(lead.whatsapp ? "whatsapp" : lead.fone ? "ligacao" : lead.instagram ? "dm_instagram" : "email");
  const [mensagem, setMensagem] = useState("");
  const [reuniao, setReuniao] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Resultado>(null);
  const [escrevendo, comecarEscrever] = useTransition();
  const [gravando, comecarGravar] = useTransition();

  const wa = lead.whatsapp ? `https://wa.me/${lead.whatsapp}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ""}` : null;
  const insta = lead.instagram
    ? /^https?:\/\//i.test(lead.instagram)
      ? lead.instagram
      : `https://instagram.com/${lead.instagram.replace(/^@/, "").replace(/^(www\.)?instagram\.com\//i, "")}`
    : null;

  const escreverIa = () =>
    comecarEscrever(async () => {
      const r = await escrever(lead.id, canal === "ligacao" || canal === "visita" ? "whatsapp" : canal, "");
      if (r?.ok) setMensagem(r.ok);
      else setAviso(r);
    });
  const gravar = (resultado: string, quando?: string) =>
    comecarGravar(async () => {
      const r = await registrar(lead.id, canal, resultado, quando);
      if (r?.erro) return setAviso(r);
      setAviso({ ok: "Registrado." });
      setReuniao(null);
      router.push(proximo ?? "?");
      router.refresh();
    });

  const canais: { k: CanalProspeccao; nome: string; Icone: typeof Phone; href: string | null; cor: string }[] = [
    { k: "whatsapp", nome: "WhatsApp", Icone: MessageCircle, href: wa, cor: "bg-[#25d366] text-[#0b3d1f]" },
    { k: "ligacao", nome: "Ligar", Icone: Phone, href: lead.fone ? `tel:+${lead.fone}` : null, cor: "bg-[#3b82f6] text-white" },
    { k: "dm_instagram", nome: "Instagram", Icone: Camera, href: insta, cor: "bg-[#e1306c] text-white" },
    { k: "email", nome: "E-mail", Icone: Mail, href: lead.email ? `mailto:${lead.email}${mensagem ? `?body=${encodeURIComponent(mensagem)}` : ""}` : null, cor: "bg-superficie" },
  ];

  return (
    <div className="space-y-4">
      {/* quem é */}
      <header className="rounded-2xl border-2 border-contorno bg-superficie p-5 shadow-[4px_4px_0_var(--sombra)]">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-titulo text-3xl font-extrabold">{lead.empresa}</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${lead.corSituacao}`}>{lead.situacao}</span>
        </div>
        {lead.linha && <p className="mt-1 text-tinta-suave">{lead.linha}</p>}
        {lead.porque && <p className="mt-2 rounded-xl bg-atencao/15 px-3 py-2">💡 {lead.porque}</p>}
        {lead.ultimo && <p className="mt-2 text-sm text-tinta-suave">Último contato: {lead.ultimo}</p>}
      </header>

      {/* 1. falar */}
      <section className="rounded-2xl border-2 border-contorno bg-superficie p-5">
        <h3 className="mb-3 font-titulo text-xl font-extrabold">1. Fale com ele</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {canais.map((c) =>
            c.href ? (
              <a
                key={c.k}
                href={c.href}
                target={c.k === "ligacao" ? undefined : "_blank"}
                rel="noreferrer"
                onClick={() => setCanal(c.k)}
                className={`${grande} ${c.cor} ${canal === c.k ? "ring-4 ring-acao" : ""}`}
              >
                <c.Icone aria-hidden className="size-5" /> {c.nome}
              </a>
            ) : (
              <span key={c.k} className={`${grande} cursor-not-allowed bg-superficie-2 text-tinta-suave opacity-40 shadow-none`} title="Este lead não tem">
                <c.Icone aria-hidden className="size-5" /> {c.nome}
              </span>
            ),
          )}
        </div>
        <div className="mt-4 rounded-xl border-2 border-dashed border-linha p-3">
          {mensagem ? (
            <>
              <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={4} className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm" aria-label="Mensagem" />
              <p className="mt-1 text-xs text-tinta-suave">Ajuste se quiser. O botão do WhatsApp (ou do e-mail) já abre com este texto.</p>
              <button type="button" onClick={escreverIa} disabled={escrevendo} className="mt-2 text-sm font-bold underline">
                {escrevendo ? "Escrevendo…" : "Escrever outra"}
              </button>
            </>
          ) : (
            <button type="button" onClick={escreverIa} disabled={escrevendo} className="inline-flex items-center gap-2 font-bold">
              <Sparkles aria-hidden className="size-5" /> {escrevendo ? "A IA está escrevendo…" : "Escrever a mensagem com IA"}
            </button>
          )}
        </div>
      </section>

      {/* 2. resultado */}
      <section className="rounded-2xl border-2 border-contorno bg-superficie p-5">
        <h3 className="mb-1 font-titulo text-xl font-extrabold">2. Como foi?</h3>
        <p className="mb-3 flex items-center gap-1 text-sm text-tinta-suave">
          <AtSign aria-hidden className="size-4" /> pelo {canais.find((c) => c.k === canal)?.nome ?? "canal"} (toque em outro canal acima para trocar). Depois de marcar, vem o próximo lead.
        </p>
        {reuniao !== null ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">Reunião em:</span>
            <input type="datetime-local" value={reuniao} onChange={(e) => setReuniao(e.target.value)} className="rounded-xl border-2 border-contorno bg-superficie px-3 py-2" />
            <button type="button" disabled={gravando || !reuniao} onClick={() => gravar("agendou", reuniao)} className={`${grande} bg-acao text-acao-texto`}>
              Marcar reunião
            </button>
            <button type="button" onClick={() => setReuniao(null)} className="font-bold underline">
              cancelar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {BOTOES_POR_CANAL[canal].map((b) => {
              const bom = ["respondeu", "interessado", "agendou", "atendeu"].includes(b.resultado);
              const ruim = ["nao_interessado", "numero_invalido"].includes(b.resultado);
              return (
                <button
                  key={b.resultado}
                  type="button"
                  disabled={gravando}
                  onClick={() => (b.resultado === "agendou" ? setReuniao(amanha10h()) : gravar(b.resultado))}
                  className={`${grande} text-base ${bom ? "bg-ok/20" : ruim ? "bg-falha/15" : "bg-superficie"}`}
                >
                  {b.nome}
                </button>
              );
            })}
          </div>
        )}
        {gravando && <p className="mt-2 text-sm text-tinta-suave">Gravando…</p>}
        {aviso && <p className={`mt-2 text-sm font-bold ${aviso.erro ? "text-falha" : "text-ok"}`}>{aviso.erro ?? aviso.ok}</p>}
      </section>

      {/* tudo do lead, fechado */}
      <details className="rounded-2xl border-2 border-linha bg-superficie">
        <summary className="cursor-pointer px-5 py-3 font-extrabold">Ver tudo do lead (etapa, linha do tempo, mensagens prontas)</summary>
        <div className="border-t-2 border-dashed border-linha">{children}</div>
      </details>
      <button
        type="button"
        onClick={() =>
          comecarGravar(async () => {
            const r = await devolver([lead.id], "");
            if (r?.erro) return setAviso(r);
            router.push(proximo ?? "?");
            router.refresh();
          })
        }
        className="inline-flex items-center gap-1.5 text-sm font-bold text-tinta-suave hover:underline"
      >
        <Undo2 aria-hidden className="size-4" /> Devolver este lead ao monte (Triagem)
      </button>
    </div>
  );
}
