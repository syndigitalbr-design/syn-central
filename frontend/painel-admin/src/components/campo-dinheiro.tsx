"use client";

import { useState, type ComponentProps } from "react";
import { formatarReais, lerReais, limparDigitacao } from "@/lib/dinheiro";
import { Campo } from "./ui";

/**
 * Campo de valor em R$. Começa vazio quando não há valor (nada de "0,00" para apagar),
 * aceita só números, vírgula e ponto, e ao sair do campo formata sozinho:
 * 500 → 500,00 · 1500 → 1.500,00 · 500,5 → 500,50.
 */
export function CampoDinheiro({
  rotulo,
  ajuda,
  ...props
}: Omit<ComponentProps<typeof Campo>, "type" | "inputMode" | "onChange" | "onBlur"> & { rotulo: string }) {
  const [erro, setErro] = useState<string>();

  return (
    <Campo
      {...props}
      rotulo={rotulo}
      ajuda={ajuda}
      erro={erro}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder={props.placeholder ?? "0,00"}
      aria-invalid={erro ? true : undefined}
      onChange={(e) => {
        const limpo = limparDigitacao(e.currentTarget.value);
        if (limpo !== e.currentTarget.value) e.currentTarget.value = limpo;
        setErro(undefined);
      }}
      onBlur={(e) => {
        const v = lerReais(e.currentTarget.value);
        if (v === null) return;
        if (Number.isNaN(v)) return setErro("Valor inválido. Exemplo: 500 ou 500,00.");
        e.currentTarget.value = formatarReais(v);
      }}
    />
  );
}
