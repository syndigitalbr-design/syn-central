"use client";

import { QrCodeWhatsapp } from "@/components/whatsapp/qr-whatsapp";
import { conferirWhatsapp, gerarQr } from "./acoes";

/** QR Code no admin: só liga o componente reaproveitável às ações do admin. */
export function QrWhatsapp({ id, iniciar = false }: { id: string; iniciar?: boolean }) {
  return <QrCodeWhatsapp pedirQr={() => gerarQr(id)} conferir={() => conferirWhatsapp(id)} iniciar={iniciar} />;
}
