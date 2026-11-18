import type { EstadoSinal } from "@/components/ui";
import { NICHOS, STATUS_CLINICA } from "./clinicas";

export const nomeNicho = (v: string) => NICHOS.find(([k]) => k === v)?.[1] ?? v;
export const nomeStatus = (v: string) => STATUS_CLINICA.find(([k]) => k === v)?.[1] ?? v;

export const sinalWhatsapp: Record<string, [EstadoSinal, string]> = {
  conectado: ["ok", "Conectado"],
  conectando: ["atencao", "Aguardando QR Code"],
  desconectado: ["falha", "Desconectado"],
  sem_instancia: ["apagado", "Não configurado"],
};
