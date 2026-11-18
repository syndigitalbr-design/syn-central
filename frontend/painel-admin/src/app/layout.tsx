import type { Metadata } from "next";
import { Baloo_2, Nunito } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const baloo = Baloo_2({ variable: "--font-baloo", subsets: ["latin"], weight: ["600", "700", "800"] });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SYN Central",
  description: "Central de operação da SYN",
  robots: { index: false, follow: false },
};

/** Aplica o tema salvo antes de desenhar a página (evita piscar claro→escuro). */
const scriptTema = `try{if(localStorage.getItem("syn-tema")==="claro")document.documentElement.dataset.theme="light"}catch(e){}`;

/** Cores escolhidas em Configurações → Aparência (ou nada, se for o padrão SYN). */
async function cssPersonalizado(): Promise<string | null> {
  try {
    const { db } = await import("@/db");
    const { cssDasCores, lerCores } = await import("@/lib/tema");
    const cores = await lerCores(await db());
    return cores ? cssDasCores(cores) : null;
  } catch {
    return null; // sem banco (ex.: durante o build): usa as cores padrão
  }
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const css = await cssPersonalizado();
  return (
    <html lang="pt-BR" className={`${baloo.variable} ${nunito.variable} antialiased`} suppressHydrationWarning>
      <head>{css && <style id="cores-painel">{css}</style>}</head>
      <body className="min-h-dvh">
        {/* texto fixo nosso, sem nada vindo do usuário */}
        <Script id="tema" strategy="beforeInteractive">
          {scriptTema}
        </Script>
        {children}
      </body>
    </html>
  );
}
