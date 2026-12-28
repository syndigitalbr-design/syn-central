import type { NextConfig } from "next";

/**
 * SEGURANÇA (01/12/2026, auditoria externa): cabeçalhos em todas as respostas dos três endereços
 * (site, painel do cliente e admin). O site não carrega nada de fora (fontes, scripts e imagens são
 * nossos); fotos do WhatsApp e do Google entram por https em img-src. A CSP com 'unsafe-inline' em
 * script é a que o Next aceita em páginas pré-montadas (o site); trocar por nonce deixaria todas as
 * páginas dinâmicas e mais lentas. Só em produção: no PC, o recarregar ao vivo usa ws://.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // o clima do Início vem do Open-Meteo, direto do navegador (03/12/2026: a regra estava bloqueando)
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
  "media-src 'self' blob: https:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");

const CABECALHOS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Content-Security-Policy", value: CSP },
];

const nextConfig: NextConfig = {
  // Painel interno: tudo é dinâmico e depende do login, então não usamos
  // Cache Components (pensado para páginas públicas com cache).
  // "standalone" gera uma pasta enxuta para rodar no servidor (Docker).
  output: "standalone",
  // não anuncia "X-Powered-By: Next.js"; mapas do código nunca vão para o navegador
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async headers() {
    if (process.env.NODE_ENV !== "production") return [];
    return [
      { source: "/:caminho*", headers: CABECALHOS },
      // o PDF da base de dados aparece dentro da própria tela do painel (28/12/2026); só PDF e imagem saem daqui
      ...["/api/clinicas/:id/base/:item", "/api/clinicas/:id/cardapio", "/api/portal/cardapio"].map((source) => ({
        source,
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      })),
    ];
  },
  // esconde o botão "N" do Next no modo de teste (no site publicado ele nunca aparece)
  devIndicators: false,
  // no PC, o painel do cliente abre em clientes.localhost (o mesmo servidor de teste)
  allowedDevOrigins: ["clientes.localhost", "site.localhost"],
  // o CRM do admin virou "Operação" (18/11/2026): links antigos continuam funcionando. No painel do
  // cliente (clientes.), /crm é o CRM do cliente (28/11/2026) e não desvia.
  async redirects() {
    const foraDoCliente = [{ type: "host" as const, value: "clientes\\..*" }];
    return [
      { source: "/crm", destination: "/operacao", permanent: false, missing: foraDoCliente },
      { source: "/crm/:caminho*", destination: "/operacao/:caminho*", permanent: false, missing: foraDoCliente },
    ];
  },
  // telas carregadas antes do clique (components/link-rapido.tsx) valem no máximo 30 s
  experimental: { staleTimes: { static: 30 } },
  serverExternalPackages: ["@electric-sql/pglite"],
  // a pasta do painel é a raiz (o build roda sempre de dentro dela)
  outputFileTracingRoot: process.cwd(),
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
