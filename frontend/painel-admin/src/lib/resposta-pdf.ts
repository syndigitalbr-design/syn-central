/** Mostra um arquivo do banco no navegador, sem guardar cópia (só depois de conferir o login). */
export function respostaDoArquivo(a: { nome: string; tipo: string; dados: Buffer } | null) {
  if (!a) return new Response("Arquivo não encontrado.", { status: 404 });
  return new Response(new Uint8Array(a.dados), {
    headers: {
      "content-type": a.tipo,
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
