import { EMPRESA } from "@/lib/site/conteudo";

/** robots.txt do site (syngroup.online): tudo liberado para buscadores. */
export function GET() {
  return new Response(
    `User-agent: *\nAllow: /\n\nSitemap: ${EMPRESA.site}/sitemap.xml\n`,
    {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=86400",
      },
    },
  );
}
