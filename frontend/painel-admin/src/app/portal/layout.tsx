import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = { title: "SYN · Painel do cliente", robots: { index: false, follow: false } };

/**
 * PAINEL DO CLIENTE (app.syngroup.online). Visual próprio: classe .portal em globals.css
 * (cores e fonte diferentes do admin). O endereço app. é levado para cá pelo proxy.ts.
 */
export default function LayoutPortal({ children }: { children: React.ReactNode }) {
  return <div className={`portal ${jakarta.variable} min-h-dvh bg-p-fundo font-portal text-p-tinta`}>{children}</div>;
}
