/** Datas da Agenda da Operação (horário de Brasília, UTC−3 fixo). Serve ao servidor e ao navegador. */
export const FUSO_MS = 3 * 3600_000;
export type Vista = "dia" | "semana" | "mes";
export type TipoTarefa = "followup" | "ligacao" | "reuniao" | "tarefa";
export const NOMES_TIPO_TAREFA: Record<TipoTarefa, string> = { followup: "Follow-up", ligacao: "Ligação", reuniao: "Reunião", tarefa: "Tarefa" };

/** "2026-11-25" → meia-noite de Brasília desse dia (como Date em UTC). */
export function diaParaData(dia: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + FUSO_MS);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date → "2026-11-25" (dia em Brasília). */
export function dataParaDia(d: Date): string {
  return new Date(d.getTime() - FUSO_MS).toISOString().slice(0, 10);
}

/** Soma dias a um "AAAA-MM-DD". */
export function somarDias(dia: string, n: number): string {
  const d = diaParaData(dia)!;
  return dataParaDia(new Date(d.getTime() + n * 86_400_000));
}

/**
 * Período que a vista mostra: dia = 1 dia; semana = segunda a domingo; mês = semanas inteiras
 * (segunda a domingo) que cobrem o mês. `dias` lista cada dia mostrado ("AAAA-MM-DD").
 */
export function periodoDaVista(vista: Vista, dia: string) {
  const ref = diaParaData(dia) ?? diaParaData(dataParaDia(new Date()))!;
  const refDia = dataParaDia(ref);
  const semanaDe = (d: string) => {
    const dow = new Date(diaParaData(d)!.getTime() - FUSO_MS).getUTCDay(); // 0 = domingo
    return somarDias(d, -((dow + 6) % 7));
  };
  let primeiro: string;
  let n: number;
  if (vista === "dia") {
    primeiro = refDia;
    n = 1;
  } else if (vista === "semana") {
    primeiro = semanaDe(refDia);
    n = 7;
  } else {
    const inicioMes = `${refDia.slice(0, 8)}01`;
    primeiro = semanaDe(inicioMes);
    const [a, m] = refDia.split("-").map(Number);
    const fimMes = dataParaDia(new Date(Date.UTC(a, m, 0) + FUSO_MS)); // último dia do mês
    const ultimo = somarDias(semanaDe(fimMes), 6);
    n = Math.round((diaParaData(ultimo)!.getTime() - diaParaData(primeiro)!.getTime()) / 86_400_000) + 1;
  }
  const dias = Array.from({ length: n }, (_, i) => somarDias(primeiro, i));
  return { dias, inicio: diaParaData(dias[0])!, fim: diaParaData(somarDias(dias[n - 1], 1))!, referencia: refDia };
}
