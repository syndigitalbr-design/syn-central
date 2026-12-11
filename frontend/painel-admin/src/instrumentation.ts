/** Roda uma vez quando o servidor do painel sobe (Next.js). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // os nichos e subnichos prontos do Comportamento da IA (só na primeira vez); falhar aqui não derruba o painel
  try {
    const { db } = await import("./db");
    const { instalarCatalogo, instalarPrompts, instalarPromptsV2 } = await import("./lib/ia-contexto");
    await instalarCatalogo(await db());
    await instalarPrompts(await db());
    await instalarPromptsV2(await db());
    // 10/12/2026: nicho "Formato das mensagens (tudo junto ou picotada)"
    const { instalarFormatoMensagens } = await import("./lib/formato-mensagens");
    await instalarFormatoMensagens(await db());
    // 11/12/2026: subnicho "Na saudação e nos momentos importantes" no Uso do nome da pessoa
    const { instalarNomeSaudacao } = await import("./lib/comportamento-extras");
    await instalarNomeSaudacao(await db());
  } catch (e) {
    console.error("[comportamento da IA]", e instanceof Error ? e.message : e);
  }
  const { iniciarAtendente } = await import("./lib/ia-atendente-loop");
  await iniciarAtendente();
}
