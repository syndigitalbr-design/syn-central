import type { Metadata, Viewport } from "next";
import { Figtree, Sora } from "next/font/google";
import { CONTATO, EMPRESA } from "@/lib/site/conteudo";
import "./site.css";

/** Títulos: Sora (geométrica e larga, conversa com as letras da logo). Texto: Figtree (aberta, boa no celular). */
const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const titulo = "SYN Group | Atendimento Inteligente com IA";
const descricao =
  "Transforme o atendimento da sua empresa com inteligência artificial. Conheça as soluções da SYN Group e automatize seu atendimento pelo WhatsApp.";

export const metadata: Metadata = {
  metadataBase: new URL(EMPRESA.site),
  title: titulo,
  description: descricao,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  applicationName: EMPRESA.nome,
  icons: {
    icon: [
      { url: "/marca/favicon.svg", type: "image/svg+xml" },
      { url: "/marca/icone-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/marca/icone-180.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: EMPRESA.nome,
    title: titulo,
    description: descricao,
    images: [
      {
        url: "/marca/og.png",
        width: 1200,
        height: 630,
        alt: `${EMPRESA.nome}: ${EMPRESA.slogan}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: titulo,
    description: descricao,
    images: ["/marca/og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

/** Dados da empresa para o Google (só o que é real: nome, site, logo e Instagram). */
const dadosEstruturados = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: EMPRESA.nome,
  url: EMPRESA.site,
  logo: `${EMPRESA.site}/marca/icone-512.png`,
  slogan: EMPRESA.slogan,
  sameAs: [CONTATO.instagram],
};

export default function LayoutSite({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`site-syn ${sora.variable} ${figtree.variable} min-h-dvh bg-white`}
    >
      {/* texto fixo nosso, sem nada vindo do usuário */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(dadosEstruturados).replace(/</g, "\\u003c"),
        }}
      />
      {children}
    </div>
  );
}
