import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { estadoNumeroSyn } from "@/lib/controle-whatsapp";
import { evolution } from "@/lib/integracoes/evolution";
import { acaoCodigoNumero, acaoEstadoNumero, acaoQrNumero } from "../whatsapp-acoes";
import { QrSyn } from "./qr-syn";

/** Controle → Número da SYN (24/11/2026): o WhatsApp da própria SYN, usado nos grupos. */
export default async function NumeroDaSyn() {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const estado = await estadoNumeroSyn(await db(), await evolution().catch(() => null));
  return (
    <div className="space-y-4 py-3">
      <Painel
        faixa="verde"
        titulo="Número da SYN"
        descricao="O WhatsApp da própria SYN (hoje, o 15 99189-6694). É por ele que o painel cria e fala nos grupos do Controle (alertas para os clientes, avisos…). Para cadastrar ou trocar, digite o número: aparece um código de 8 letras para colocar no WhatsApp desse celular (ou use o QR Code)."
      >
        <QrSyn inicial={estado} estado={acaoEstadoNumero} gerar={acaoQrNumero} gerarCodigo={acaoCodigoNumero} />
      </Painel>
    </div>
  );
}
