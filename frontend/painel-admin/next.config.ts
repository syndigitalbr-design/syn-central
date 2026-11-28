import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Painel interno: tudo é dinâmico e depende do login, então não usamos
  // Cache Components (pensado para páginas públicas com cache).
  // "standalone" gera uma pasta enxuta para rodar no servidor (Docker).
  output: "standalone",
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
