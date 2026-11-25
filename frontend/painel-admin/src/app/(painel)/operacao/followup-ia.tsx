"use client";

import { useContext, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";
import { MensagemPronta } from "./mensagens";

const CANAIS: [string, string][] = [
  ["whatsapp", "WhatsApp"],
  ["dm_instagram", "DM no Instagram"],
  ["email", "E-mail"],
  ["msg_linkedin", "LinkedIn"],
];

/**
 * Follow-up com IA (leads da SYN): a IA escreve a mensagem a partir da ficha e da linha do tempo.
 * Dá para ajustar o texto antes; os botões abrem o WhatsApp/e-mail com ele ou copiam. Nada vai sozinho.
 */
export function FollowupIa({
  contatoId,
  tel,
  email,
  escrever,
  canalInicial = "whatsapp",
}: {
  contatoId: string;
  tel: string | null;
  email: string | null;
  escrever: (contatoId: string, canal: string, instrucao: string) => Promise<Resultado>;
  canalInicial?: string;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [canal, setCanal] = useState(CANAIS.some(([c]) => c === canalInicial) ? canalInicial : "whatsapp");
  const [instrucao, setInstrucao] = useState("");
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [indo, comecar] = useTransition();
  if (somenteLeitura) return null;
  const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";
  return (
    <div className="space-y-2 rounded-xl border-2 border-linha p-3">
      <p className="flex items-center gap-1.5 font-extrabold">
        <Sparkles aria-hidden className="size-4" /> Follow-up com IA
      </p>
      <div className="flex flex-wrap gap-2">
        <select value={canal} onChange={(e) => setCanal(e.target.value)} aria-label="Canal" className={campo}>
          {CANAIS.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <input
          value={instrucao}
          onChange={(e) => setInstrucao(e.target.value)}
          maxLength={500}
          placeholder="Pedido extra (opcional): ex. lembrar da proposta"
          aria-label="Pedido extra para a IA"
          className={`${campo} min-w-40 flex-1`}
        />
        <button
          type="button"
          disabled={indo}
          onClick={() =>
            comecar(async () => {
              setErro("");
              const r = await escrever(contatoId, canal, instrucao);
              if (r?.ok) setTexto(r.ok);
              else setErro(r?.erro ?? "Não deu certo.");
            })
          }
          className="botao botao-primario px-3 py-1.5 text-sm"
        >
          {indo ? "Escrevendo…" : texto ? "Escrever outra" : "Escrever com IA"}
        </button>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {texto && (
        <>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} aria-label="Mensagem escrita pela IA" className={`${campo} w-full`} />
          <MensagemPronta canal={canal} texto={texto} tel={tel} email={email} pequeno />
          <p className="text-xs text-tinta-suave">Confira e ajuste antes de enviar. Depois, registre o contato para ele entrar na linha do tempo.</p>
        </>
      )}
    </div>
  );
}
