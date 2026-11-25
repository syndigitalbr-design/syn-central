"use client";

import { useContext, useState, useTransition } from "react";
import { Check, Copy, Mail, MessageCircle } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";

/** Telefone só com dígitos e 55 na frente (igual ao de lead.tsx, mas usável no navegador). */
const paraWhats = (tel: string) => {
  const d = tel.replace(/\D/g, "");
  return d.length === 10 || d.length === 11 ? `55${d}` : d;
};

/**
 * Botões de MENSAGEM PRONTA (etapa 6): abrem o WhatsApp ou o e-mail já com o texto, ou copiam o
 * texto (DM do Instagram, LinkedIn, roteiro de ligação). Nada é enviado sozinho.
 */
export function MensagemPronta({
  canal,
  texto,
  tel,
  email,
  pequeno = false,
}: {
  canal: string;
  texto: string;
  tel?: string | null;
  email?: string | null;
  pequeno?: boolean;
}) {
  const [copiado, setCopiado] = useState(false);
  const tam = pequeno ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm";
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* sem permissão de copiar: a pessoa seleciona o texto */
    }
  };
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {canal === "whatsapp" && tel && (
        <a href={`https://wa.me/${paraWhats(tel)}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className={`botao botao-secundario ${tam}`}>
          <MessageCircle aria-hidden className="size-3.5" /> WhatsApp com texto
        </a>
      )}
      {canal === "email" && email && (
        <a href={`mailto:${email}?body=${encodeURIComponent(texto)}`} className={`botao botao-secundario ${tam}`}>
          <Mail aria-hidden className="size-3.5" /> E-mail com texto
        </a>
      )}
      <button type="button" onClick={copiar} className={`botao botao-secundario ${tam}`} title={texto}>
        {copiado ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />} {copiado ? "Copiado!" : "Copiar texto"}
      </button>
    </span>
  );
}

/** Escolher uma cadência para um ou mais leads. */
export function ColocarNaCadencia({
  ids,
  cadencias,
  colocar,
  pequeno = false,
  aoTerminar,
}: {
  ids: string[];
  cadencias: { id: string; nome: string }[];
  colocar: (ids: string[], cadenciaId: string) => Promise<Resultado>;
  pequeno?: boolean;
  aoTerminar?: (r: Resultado) => void;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [r, setR] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  if (somenteLeitura || !cadencias.length) return null;
  return (
    <span className="inline-flex flex-col gap-1">
      <select
        defaultValue=""
        disabled={indo || !ids.length}
        aria-label="Colocar na cadência"
        className={`rounded-full border-2 border-contorno bg-superficie ${pequeno ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm"}`}
        onChange={(e) => {
          const id = e.target.value;
          e.target.value = "";
          if (!id) return;
          comecar(async () => {
            const x = await colocar(ids, id);
            if (aoTerminar) aoTerminar(x);
            else setR(x);
          });
        }}
      >
        <option value="">{indo ? "Colocando…" : "Colocar na cadência…"}</option>
        {cadencias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
    </span>
  );
}
