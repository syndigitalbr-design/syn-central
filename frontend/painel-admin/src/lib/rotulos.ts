import type { EstadoSinal } from "@/components/ui";
import { NICHOS, STATUS_CLINICA } from "./clinicas";

export const nomeNicho = (v: string) => NICHOS.find(([k]) => k === v)?.[1] ?? v;
export const nomeStatus = (v: string) => STATUS_CLINICA.find(([k]) => k === v)?.[1] ?? v;

/** Modo de resposta da clínica → cor e texto do sinal (cartão, lista, Conversas). */
export const sinalModo: Record<string, [EstadoSinal, string]> = {
  desligado: ["apagado", "Atendimento desligado"],
  teste: ["atencao", "Modo teste"],
  ia: ["ok", "IA respondendo"],
};

export const sinalWhatsapp: Record<string, [EstadoSinal, string]> = {
  conectado: ["ok", "Conectado"],
  // a Evolution fica em "conectando" depois que alguém pede um QR Code, mesmo sem ninguém escanear
  conectando: ["falha", "Não conectado"],
  desconectado: ["falha", "Desconectado"],
  sem_instancia: ["apagado", "Não configurado"],
};
