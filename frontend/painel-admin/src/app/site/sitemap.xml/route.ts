import { EMPRESA } from "@/lib/site/conteudo";

/** sitemap.xml do site: a página principal e as páginas legais. */
export function GET() {
  const paginas = ["/", "/privacidade", "/termos"];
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
