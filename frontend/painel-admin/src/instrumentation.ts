/** Roda uma vez quando o servidor do painel sobe (Next.js). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { iniciarAtendente } = await import("./lib/ia-atendente-loop");
  await iniciarAtendente();
}
