"use client";

import { QrCodeWhatsapp } from "@/components/whatsapp/qr-whatsapp";
import {
  acaoCancelarPareamento,
  acaoEstadoPareamento,
  acaoIniciarPareamento,
} from "./acoes";

/** QR Code / código no admin: só liga o componente reaproveitável às ações do admin. */
export function QrWhatsapp({ id }: { id: string }) {
  return (
    <QrCodeWhatsapp
      iniciar={(modo, numero) => acaoIniciarPareamento(id, modo, numero)}
      estado={() => acaoEstadoPareamento(id)}
      cancelar={() => acaoCancelarPareamento(id)}
    />
  );
}
