"use client";

import Link from "next/link";
import { useRef, useState, type ComponentProps } from "react";

/** Tempo com o mouse parado no link antes de começar a carregar (passar por cima não conta). */
const ESPERA_MS = 60;
/**
 * Telas que não se carregam antes do clique: abrir já marca como lido (contrato, formulário) ou
 * consulta serviços de fora (servidor) ou é pesada (conversas).
 */
const SO_NO_CLIQUE = /^\/(servidor|contratos\/[^/]+)|\/(contrato|formulario|conversas)(?:[/?]|$)/;

/**
 * Link que começa a carregar a tela quando o mouse chega nele (ou no toque, no celular), antes do
 * clique: a troca de tela fica imediata (26/12/2026, pedido do Matheus: "fluidez total"). O que foi
 * carregado vale 30 s (staleTimes no next.config) e é descartado quando alguém muda algo no painel.
 */
export function LinkRapido({ onPointerEnter, onPointerLeave, onTouchStart, onFocus, ...props }: ComponentProps<typeof Link>) {
  const [perto, setPerto] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pode = typeof props.href === "string" && !SO_NO_CLIQUE.test(props.href);
  return (
    <Link
      {...props}
      prefetch={pode && perto ? true : props.prefetch}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        clearTimeout(espera.current);
        if (e.pointerType === "mouse") espera.current = setTimeout(() => setPerto(true), ESPERA_MS);
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        clearTimeout(espera.current);
        // sai e volta depois: carrega de novo se já estiver velho
        setPerto(false);
      }}
      onTouchStart={(e) => {
        onTouchStart?.(e);
        setPerto(true);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        if (e.currentTarget.matches(":focus-visible")) setPerto(true);
      }}
    />
  );
}
