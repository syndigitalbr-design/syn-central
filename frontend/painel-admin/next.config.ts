import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Painel interno: tudo é dinâmico e depende do login, então não usamos
  // Cache Components (pensado para páginas públicas com cache).
  // "standalone" gera uma pasta enxuta para rodar no servidor (Docker).
  output: "standalone",
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
