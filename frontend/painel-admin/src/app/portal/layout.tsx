import type { Metadata } from "next";

export const metadata: Metadata = { title: "SYN · Painel do cliente", robots: { index: false, follow: false } };

/**
 * PAINEL DO CLIENTE (clientes.syngroup.online). Usa as MESMAS cores do admin (paleta e tema claro/escuro)
 * e o ESTILO escolhido no admin (Cartoon, Profissional, Simples, Suave: data-estilo, em cada tela).
 * O layout é próprio (menu no topo). O endereço clientes. é levado para cá pelo proxy.ts.
 */
export default function LayoutPortal({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-papel text-tinta">{children}</div>;
}
