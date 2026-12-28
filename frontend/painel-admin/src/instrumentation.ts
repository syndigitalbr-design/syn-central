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
    // 11/12/2026: o nicho "Mensagens picotadas" saiu; tira do catálogo e dos clientes (rodar de novo não muda nada)
    const { removerFormatoMensagens } = await import("./lib/formato-mensagens");
    await removerFormatoMensagens(await db());
    // 11/12/2026: subnicho "Na saudação e nos momentos importantes" no Uso do nome da pessoa
    const { instalarNomeSaudacao } = await import("./lib/comportamento-extras");
    await instalarNomeSaudacao(await db());
  } catch (e) {
    console.error("[comportamento da IA]", e instanceof Error ? e.message : e);
  }
  // 28/12/2026: o cardápio que a IA já mandava aparece anexado no painel do cliente e no admin
  try {
    const { db } = await import("./db");
    await (await import("./lib/cardapio")).adotarCardapios(await db());
  } catch (e) {
    console.error("[cardápio]", e instanceof Error ? e.message : e);
  }
  const { iniciarAtendente } = await import("./lib/ia-atendente-loop");
  await iniciarAtendente();
}
