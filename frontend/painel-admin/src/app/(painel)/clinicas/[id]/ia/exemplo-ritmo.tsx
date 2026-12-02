"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Exemplo ao vivo do ritmo (03/12/2026, pedido do Matheus: "não entendi o que cada número faz"):
 * lê os números que estão sendo digitados no formulário e conta, em português, quanto tempo a IA
 * leva para responder uma mensagem comum. Mesma conta do WhatsApp (src/lib/ritmo-ia.ts).
 */
const LETRAS_EXEMPLO = 120; // uma resposta comum, tipo "Temos sim! Amanhã às 9h ou às 10h30. Qual fica melhor?"
const PENSAR_S = 2; // a IA leva uns 2 s para escrever a resposta

const s = (n: number) => `${Math.round(n * 10) / 10}`.replace(".", ",");

export function ExemploRitmo({ prefixo }: { prefixo: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [v, setV] = useState<{
    juntar: number;
    silencio: number;
    letras: number;
    max: number;
  } | null>(null);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const ler = () => {
      const n = (nome: string) =>
        Number(
          String(
            (form.elements.namedItem(nome) as HTMLInputElement | null)?.value ??
              "",
          ).replace(",", "."),
        );
      setV({
        juntar: n(`${prefixo}_juntar`),
        silencio: n(`${prefixo}_silencio`),
        letras: n(`${prefixo}_letras`),
        max: n(`${prefixo}_max`),
      });
    };
    ler();
    form.addEventListener("input", ler);
    return () => form.removeEventListener("input", ler);
  }, [prefixo]);

  if (
    !v ||
    ![v.juntar, v.silencio, v.letras, v.max].every((x) => Number.isFinite(x)) ||
    v.letras <= 0
  ) {
    return <p ref={ref} className="text-xs text-tinta-suave" />;
  }
  const digitar = Math.min(v.max, Math.max(1.5, LETRAS_EXEMPLO / v.letras));
  const comecaDigitar = Math.max(v.juntar + PENSAR_S, v.silencio);
  const chega = comecaDigitar + digitar;
  return (
    <p
      ref={ref}
      className="rounded-xl border-2 border-dashed border-linha p-2.5 text-xs leading-relaxed"
    >
      <b>Exemplo:</b> o contato manda “Oi, tem horário amanhã?”. A IA espera{" "}
      <b>{s(v.juntar)} s</b> para ver se vem mais alguma mensagem, escreve a
      resposta (uns {PENSAR_S} s), mostra “digitando…” por <b>{s(digitar)} s</b>{" "}
      e a resposta chega uns <b>{s(chega)} segundos</b> depois da mensagem do
      contato.
    </p>
  );
}
