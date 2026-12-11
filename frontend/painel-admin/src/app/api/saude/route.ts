import { saudeAtendente } from "@/lib/ia-atendente-loop";
import { diagnosticoDigitando } from "@/lib/integracoes/evolution";

/**
 * Usado pelo Easypanel para saber se o painel está de pé. Sem senha nem dado de cliente.
 * 05/12/2026: também diz se o atendente do WhatsApp está rodando (há quantos segundos foi a última
 * rodada boa e o último erro), para achar na hora quando "nenhum contato a IA responde".
 */
export const dynamic = "force-dynamic";

export function GET() {
  const s = saudeAtendente();
  const ha = (t: number | null) => (t ? Math.round((Date.now() - t) / 1000) : null);
  return Response.json({
    ok: true,
    atendente: { ligado: s.ligado, ultimaRodadaOkHaSegundos: ha(s.ultimaRodadaOk), ultimoErro: s.ultimoErro, erroHaSegundos: ha(s.erroEm), entrada: s.entrada },
    whatsapp: { ultimaChegadaHaSegundos: ha(s.webhookEm), oQueFez: s.webhookFeito },
    ia: { ultimoPuloHaSegundos: ha(s.puloEm), motivo: s.puloMotivo },
    // 11/12/2026: os últimos "digitando" pedidos à Evolution (tempo pedido × quanto ela demorou)
    digitando: diagnosticoDigitando(),
  });
}
