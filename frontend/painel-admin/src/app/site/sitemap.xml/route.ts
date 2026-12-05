import { EMPRESA } from "@/lib/site/conteudo";
import { NICHOS } from "@/lib/site/nichos";

/** sitemap.xml do site: a página principal, as dos nichos e as páginas legais. */
export function GET() {
  // + as páginas de cada nicho (04/12/2026)
  const paginas = ["/", ...NICHOS.map((n) => `/${n.slug}`), "/privacidade", "/termos"];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paginas.map((p) => `  <url><loc>${EMPRESA.site}${p === "/" ? "" : p}</loc></url>`).join("\n")}
</urlset>
`;
  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=86400",
    },
  });
}
