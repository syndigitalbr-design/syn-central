"use client";

import { useSyncExternalStore } from "react";

const nada = () => () => {};
const abrir = (codigo: string) => {
  try {
    return atob(codigo.split("").reverse().join(""));
  } catch {
    return null;
  }
};

/**
 * E-mail do rodapé protegido de robôs que coletam endereços (01/12/2026): o HTML só leva o e-mail
 * embaralhado (base64 de trás para frente) e o navegador monta o link depois de abrir a página.
 */
export function EmailProtegido({ codigo, className }: { codigo: string; className?: string }) {
  // no servidor (HTML) fica só "E-mail"; o endereço aparece no navegador
  const email = useSyncExternalStore(nada, () => abrir(codigo), () => null);
  if (!email) return <span className={className}>E-mail</span>;
  return (
    <a href={`mailto:${email}`} className={className}>
      {email}
    </a>
  );
}

