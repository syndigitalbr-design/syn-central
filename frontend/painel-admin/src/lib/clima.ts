/** Como está o céu, a partir dos dados do Open-Meteo (faixa do Início). */

export type Ceu =
  | "limpo"
  | "poucas_nuvens"
  | "nublado"
  | "neblina"
  | "garoa"
  | "chuva"
  | "chuva_forte"
  | "tempestade"
  | "neve";

/** O que pedir em `current=`. */
export const CAMPOS_CLIMA =
  "temperature_2m,weather_code,is_day,cloud_cover_low,cloud_cover_mid,cloud_cover_high,shortwave_radiation,direct_radiation";

export type Clima = {
  temp: number;
  codigo: number;
  dia: boolean;
  /** % de nuvem baixa, média e alta. */
  nuvens?: { baixa: number; media: number; alta: number };
  /** Parte da luz que vem direto do sol (0 a 1); com o céu fechado fica perto de 0. */
  solDireto?: number;
};

type Atual = Record<string, number | null | undefined>;

export function lerClima(c: Atual): Clima {
  const [baixa, media, alta] = [c.cloud_cover_low, c.cloud_cover_mid, c.cloud_cover_high];
  const luz = c.shortwave_radiation ?? 0;
  return {
    temp: c.temperature_2m ?? 0,
    codigo: c.weather_code ?? 0,
    dia: c.is_day === 1,
    nuvens: baixa != null && media != null && alta != null ? { baixa, media, alta } : undefined,
    // com pouca luz (sol nascendo ou se pondo) a conta não diz nada
    solDireto: c.direct_radiation != null && luz >= 150 ? c.direct_radiation / luz : undefined,
  };
}

/** Quanto as nuvens tapam de verdade (0 a 1). A alta é um véu fino: o sol passa por ela. */
function tapado({ baixa, media, alta }: NonNullable<Clima["nuvens"]>): number {
  return 1 - (1 - baixa / 100) * (1 - (0.8 * media) / 100) * (1 - (0.35 * alta) / 100);
}

/**
 * Código do tempo (padrão WMO) → como está o céu e a frase. Sem chuva nem neblina (0 a 3), o código
 * conta véu alto como nuvem comum e dava "Nublado" com sol forte (26/12/2026, Porto Feliz): aí quem
 * decide é o tipo de nuvem e o sol que chega ao chão.
 */
export function ceuDe({ codigo, dia, nuvens, solDireto }: Clima): [Ceu, string] {
  if (codigo <= 3) {
    const parte = dia ? "Parcialmente ensolarado" : "Parcialmente nublado";
    if (!nuvens) {
      if (codigo === 0) return ["limpo", "Céu limpo"];
      if (codigo === 3) return ["nublado", "Nublado"];
      return ["poucas_nuvens", codigo === 1 ? "Algumas nuvens" : parte];
    }
    const t = tapado(nuvens);
    if (t < 0.12) return ["limpo", "Céu limpo"];
    if (t < 0.25) return ["poucas_nuvens", "Algumas nuvens"];
    if (t < 0.7 || (solDireto ?? 0) >= 0.5) return ["poucas_nuvens", parte];
    return ["nublado", "Nublado"];
  }
  if (codigo <= 48) return ["neblina", "Neblina"];
  if (codigo <= 57) return ["garoa", "Garoa"];
  if (codigo === 65 || codigo === 67 || codigo === 82) return ["chuva_forte", "Chuva forte"];
  if (codigo <= 67 || (codigo >= 80 && codigo <= 81)) return ["chuva", "Chuva"];
  if (codigo <= 77 || codigo === 85 || codigo === 86) return ["neve", "Neve"];
  return ["tempestade", "Tempestade"];
}
