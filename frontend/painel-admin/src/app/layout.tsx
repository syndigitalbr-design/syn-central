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
const scriptTema = `try{var t=localStorage.getItem("syn-tema");if(t==="claro")document.documentElement.dataset.theme="light";else if(t==="escuro")document.documentElement.dataset.theme="dark"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${baloo.variable} ${nunito.variable} antialiased`} suppressHydrationWarning>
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
