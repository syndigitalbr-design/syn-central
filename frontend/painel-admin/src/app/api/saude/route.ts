import { saudeAtendente } from "@/lib/ia-atendente-loop";
import { quantosOuvindo } from "@/lib/ao-vivo";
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
  const mb = (b: number) => Math.round(b / 1024 / 1024);
  const m = process.memoryUsage();
  return Response.json({
    ok: true,
    // 21/12/2026 ("está caindo toda hora"): há quanto tempo o painel está ligado (zerou = reiniciou) e
    // quanta memória usa (o serviço tem um limite no Easypanel; passou dele, o servidor reinicia o painel)
    processo: { ligadoHaSegundos: Math.round(process.uptime()), memoriaMb: mb(m.rss), heapMb: mb(m.heapUsed), heapTotalMb: mb(m.heapTotal), telasAbertas: quantosOuvindo() },
    atendente: { ligado: s.ligado, ultimaRodadaOkHaSegundos: ha(s.ultimaRodadaOk), ultimoErro: s.ultimoErro, erroHaSegundos: ha(s.erroEm), entrada: s.entrada },
    whatsapp: { ultimaChegadaHaSegundos: ha(s.webhookEm), oQueFez: s.webhookFeito },
    ia: { ultimoPuloHaSegundos: ha(s.puloEm), motivo: s.puloMotivo },
    // 11/12/2026: os últimos "digitando" pedidos à Evolution (tempo pedido × quanto ela demorou)
    digitando: diagnosticoDigitando(),
  });
}
