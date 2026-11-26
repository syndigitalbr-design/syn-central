"use client";

import { QrCodeWhatsapp } from "@/components/whatsapp/qr-whatsapp";
import { acaoCancelarPareamentoCliente, acaoEstadoPareamentoCliente, acaoIniciarPareamentoCliente } from "./acoes";

/** O mesmo QR do admin, ligado às ações do login da clínica. */
export function QrCliente() {
  return (
    <QrCodeWhatsapp
      iniciar={acaoIniciarPareamentoCliente}
      estado={acaoEstadoPareamentoCliente}
      cancelar={acaoCancelarPareamentoCliente}
      textoSemNumero="Para conectar por código (sem câmera), peça para a SYN cadastrar o número da empresa. Pelo QR Code funciona sempre."
      textoParado="Seu WhatsApp está desconectado. Gere o QR Code e escaneie com o celular da empresa (WhatsApp → Aparelhos conectados → Conectar um aparelho) em até 1 minuto."
    />
  );
}
