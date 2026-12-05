"use client";

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LocateFixed, MapPin, Search, X } from "lucide-react";

/**
 * FAIXA DE BOAS-VINDAS COM CLIMA (25/11/2026). O fundo muda com a hora do dia e com o tempo lá fora:
 * sol (de dia), céu estrelado (de noite), nuvens (cinza), chuva (gotas; mais forte se a chuva for
 * forte), tempestade (relâmpago). Clima do Open-Meteo (gratuito, sem chave), pedido pelo navegador.
 * A cidade fica guardada neste navegador; "Usar minha localização" pede permissão ao navegador.
 */

type Local = { nome: string; lat: number; lon: number; auto?: boolean };
type Clima = { temp: number; codigo: number; dia: boolean; chuvaMm: number };
type Ceu =
  | "limpo"
  | "poucas_nuvens"
  | "nublado"
  | "neblina"
  | "garoa"
  | "chuva"
  | "chuva_forte"
  | "tempestade"
  | "neve";

/** Emoji da saudação conforme o céu agora (null = sem clima: a saudação usa o da hora). */
const CeuAgora = createContext<string | null>(null);
export const useEmojiDoCeu = () => use(CeuAgora);
const EMOJI_CEU: Record<Ceu, string> = {
  limpo: "☀️",
  poucas_nuvens: "🌤️",
  nublado: "☁️",
  neblina: "🌫️",
  garoa: "🌦️",
  chuva: "🌧️",
  chuva_forte: "🌧️",
  tempestade: "⛈️",
  neve: "❄️",
};

const PADRAO: Local = { nome: "Sorocaba, SP", lat: -23.5015, lon: -47.4526 };
const CHAVE = "syn-clima-local";
const ATUALIZA_MS = 15 * 60_000;

/** Código do tempo (padrão WMO) → como está o céu e a frase. */
function ceuDe(codigo: number): [Ceu, string] {
  if (codigo === 0) return ["limpo", "Céu limpo"];
  if (codigo <= 2) return ["poucas_nuvens", "Algumas nuvens"];
  if (codigo === 3) return ["nublado", "Nublado"];
  if (codigo <= 48) return ["neblina", "Neblina"];
  if (codigo <= 57) return ["garoa", "Garoa"];
  if (codigo === 65 || codigo === 67 || codigo === 82)
    return ["chuva_forte", "Chuva forte"];
  if (codigo <= 67 || (codigo >= 80 && codigo <= 81)) return ["chuva", "Chuva"];
  if (codigo <= 77 || codigo === 85 || codigo === 86) return ["neve", "Neve"];
  return ["tempestade", "Tempestade"];
}

/** Fundo sem clima: muda com a hora (madrugada, manhã, tarde, pôr do sol, noite). */
function fundoDaHora(h: number) {
  if (h < 5)
    return "linear-gradient(120deg,#0b1030 0%,#1c1f4a 55%,#2b2463 100%)";
  if (h < 8)
    return "linear-gradient(120deg,#5b2a4a 0%,#8a3f3a 45%,#2c3a73 100%)";
  if (h < 12)
    return "linear-gradient(120deg,#7a4a12 0%,#a8661a 40%,#1f5d7a 100%)";
  if (h < 17)
    return "linear-gradient(120deg,#8a5a10 0%,#b07a1a 40%,#17607e 100%)";
  if (h < 19)
    return "linear-gradient(120deg,#7a2e1e 0%,#8c2f55 50%,#3b2a7a 100%)";
  return "linear-gradient(120deg,#0f1438 0%,#1d1b4f 55%,#3a2a6b 100%)";
}

function fundoDoCeu(
  ceu: Ceu | null,
  dia: boolean,
  hora: number,
): { fundo: string; escuro: boolean } {
  if (!ceu) return { fundo: fundoDaHora(hora), escuro: true };
  if (!dia) {
    if (ceu === "limpo" || ceu === "poucas_nuvens")
      return {
        fundo: "linear-gradient(160deg,#060b26 0%,#141a4a 60%,#2b2463 100%)",
        escuro: true,
      };
    return {
      fundo: "linear-gradient(160deg,#1b2030 0%,#2a3042 60%,#3a4054 100%)",
      escuro: true,
    };
  }
  switch (ceu) {
    case "limpo":
      return {
        fundo: "linear-gradient(120deg,#8a5a10 0%,#b37a17 40%,#145f80 100%)",
        escuro: true,
      };
    case "poucas_nuvens":
      return {
        fundo: "linear-gradient(120deg,#6e5520 0%,#4b5a6e 50%,#1e5470 100%)",
        escuro: true,
      };
    case "nublado":
    case "neblina":
      return {
        fundo: "linear-gradient(120deg,#3a414d 0%,#4b5361 50%,#2e343e 100%)",
        escuro: true,
      };
    case "garoa":
    case "chuva":
      return {
        fundo: "linear-gradient(160deg,#2d3542 0%,#3c4553 55%,#252b35 100%)",
        escuro: true,
      };
    case "chuva_forte":
    case "tempestade":
      return {
        fundo: "linear-gradient(160deg,#1c222c 0%,#2a313d 55%,#141820 100%)",
        escuro: true,
      };
    case "neve":
      return {
        fundo: "linear-gradient(160deg,#2a3a55 0%,#3b4d6b 55%,#22304a 100%)",
        escuro: true,
      };
  }
}

/** Gotas, estrelas, nuvens ou sol, desenhados por cima do fundo (atrás do texto). */
function EfeitoDoCeu({ ceu, dia }: { ceu: Ceu | null; dia: boolean }) {
  // posições fixas (não mudam a cada atualização da tela)
  const pontos = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        x: (i * 37.7) % 100,
        y: (i * 61.3) % 100,
        d: (i % 10) / 10,
      })),
    [],
  );
  const ceuLimpo = !ceu || ceu === "limpo" || ceu === "poucas_nuvens";
  const chuva =
    ceu === "garoa" ||
    ceu === "chuva" ||
    ceu === "chuva_forte" ||
    ceu === "tempestade";
  const forte = ceu === "chuva_forte" || ceu === "tempestade";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {/* noite de céu aberto: estrelas piscando */}
      {!dia &&
        ceuLimpo &&
        pontos
          .slice(0, 60)
          .map((p, i) => (
            <span
              key={`e${i}`}
              className="estrela absolute rounded-full bg-white"
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: i % 7 ? 2 : 3,
                height: i % 7 ? 2 : 3,
                animationDelay: `${p.d * 3}s`,
              }}
            />
          ))}
      {/* dia de sol */}
      {dia && ceu && ceuLimpo && (
        <span className="sol absolute -top-16 right-1/4 size-56 rounded-full" />
      )}
      {/* nuvens: algumas (poucas nuvens) ou muitas (nublado, chuva) */}
      {ceu &&
        ceu !== "limpo" &&
        [0, 1, 2, 3]
          .slice(0, ceu === "poucas_nuvens" ? 1 : 4)
          .map((i) => (
            <span
              key={`n${i}`}
              className={`nuvem absolute rounded-full ${!dia ? "bg-slate-300/10" : chuva ? "bg-slate-300/15" : "bg-slate-200/25"}`}
              style={{
                top: `${8 + i * 18}%`,
                left: `${(i * 27) % 80}%`,
                width: 160 + i * 40,
                height: 44 + i * 8,
                animationDuration: `${40 + i * 12}s`,
              }}
            />
          ))}
      {ceu === "neve" &&
        pontos
          .slice(0, 50)
          .map((p, i) => (
            <span
              key={`s${i}`}
              className="neve absolute size-1.5 rounded-full bg-white"
              style={{ left: `${p.x}%`, animationDelay: `${p.d * 4}s` }}
            />
          ))}
      {/* chuva: mais gotas e mais rápidas quando é forte; relâmpago na tempestade */}
      {chuva &&
        pontos
          .slice(0, ceu === "garoa" ? 30 : forte ? 90 : 55)
          .map((p, i) => (
            <span
              key={`g${i}`}
              className="gota absolute w-px bg-white/70"
              style={{
                left: `${p.x}%`,
                height: forte ? 22 : 14,
                animationDelay: `${p.d * 1.2}s`,
                animationDuration: `${forte ? 0.45 : 0.8}s`,
              }}
            />
          ))}
      {ceu === "tempestade" && (
        <span className="relampago absolute inset-0 bg-white" />
      )}
    </div>
  );
}

export function FaixaBoasVindas({
  hora,
  children,
  direita,
  acima,
}: {
  hora: number;
  children: ReactNode;
  direita: ReactNode;
  /** Em cima da temperatura (03/12/2026: o dólar). */
  acima?: ReactNode;
}) {
  const [local, setLocal] = useState<Local>(PADRAO);
  const [clima, setClima] = useState<Clima | null>(null);
  const [aberto, setAberto] = useState(false);

  // cidade guardada neste navegador
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(CHAVE);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê a cidade guardada só depois de montar
      if (salvo) setLocal(JSON.parse(salvo) as Local);
    } catch {
      // sem armazenamento: fica a cidade padrão
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    const buscar = async () => {
      try {
        const r = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${local.lat}&longitude=${local.lon}&current=temperature_2m,weather_code,is_day,precipitation&timezone=auto`,
        );
        const j = (await r.json()) as {
          current?: {
            temperature_2m: number;
            weather_code: number;
            is_day: number;
            precipitation: number;
          };
        };
        if (vivo && j.current)
          setClima({
            temp: j.current.temperature_2m,
            codigo: j.current.weather_code,
            dia: j.current.is_day === 1,
            chuvaMm: j.current.precipitation,
          });
      } catch {
        if (vivo) setClima(null);
      }
    };
    void buscar();
    const t = setInterval(buscar, ATUALIZA_MS);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [local]);

  const escolher = (l: Local) => {
    setLocal(l);
    setAberto(false);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(l));
    } catch {
      // ignora
    }
  };

  const [ceu, frase] = clima ? ceuDe(clima.codigo) : [null, ""];
  const dia = clima ? clima.dia : hora >= 6 && hora < 18;
  const { fundo, escuro } = fundoDoCeu(ceu, dia, hora);

  return (
    <header
      className={`faixa-boas-vindas @container relative overflow-hidden rounded-painel border-2 border-contorno px-5 py-7 shadow-[4px_4px_0_var(--sombra)] transition-[background] duration-1000 sm:px-8 sm:py-10 ${escuro ? "faixa-escura" : "faixa-clara"}`}
      style={{ background: fundo }}
    >
      <EfeitoDoCeu ceu={ceu} dia={dia} />
      <CeuAgora
        value={
          ceu
            ? !dia && (ceu === "limpo" || ceu === "poucas_nuvens")
              ? "🌙"
              : EMOJI_CEU[ceu]
            : null
        }
      >
        <div className="relative grid grid-cols-[auto_1fr] items-center gap-3 sm:gap-4 lg:flex lg:gap-5">
          {children}
          <div className="flex min-w-0 flex-col items-stretch gap-2 justify-self-end lg:order-last lg:shrink-0">
            {acima}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAberto((a) => !a)}
                className="vidro-escuro flex w-full items-center gap-2 rounded-2xl border-2 px-3 py-1.5 text-left shadow-[2px_2px_0_var(--sombra)] backdrop-blur-sm"
                title="Trocar a cidade do clima"
              >
                <span className="font-titulo text-2xl leading-none font-extrabold tabular-nums">
                  {clima ? `${Math.round(clima.temp)}°C` : "—°C"}
                </span>
                <span className="text-xs leading-tight">
                  <span className="block font-bold">
                    {clima ? frase : "Clima"}
                  </span>
                  <span className="flex items-center gap-0.5 text-tinta-suave">
                    <MapPin aria-hidden className="size-3" /> {local.nome}
                  </span>
                </span>
              </button>
              {aberto && (
                <EscolherLocal
                  atual={local}
                  aoEscolher={escolher}
                  aoFechar={() => setAberto(false)}
                />
              )}
            </div>
            {direita}
          </div>
        </div>
      </CeuAgora>
    </header>
  );
}

/** Escolher a cidade: minha localização (GPS do navegador) ou buscar pelo nome. */
function EscolherLocal({
  atual,
  aoEscolher,
  aoFechar,
}: {
  atual: Local;
  aoEscolher: (l: Local) => void;
  aoFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [achados, setAchados] = useState<Local[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const procurar = (texto: string) => {
    setBusca(texto);
    clearTimeout(espera.current);
    if (texto.trim().length < 2) return setAchados([]);
    espera.current = setTimeout(async () => {
      try {
        const r = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(texto.trim())}&count=6&language=pt&format=json`,
        );
        const j = (await r.json()) as {
          results?: {
            name: string;
            admin1?: string;
            country_code?: string;
            latitude: number;
            longitude: number;
          }[];
        };
        setAchados(
          (j.results ?? []).map((x) => ({
            nome: [x.name, x.country_code === "BR" ? x.admin1 : x.country_code]
              .filter(Boolean)
              .join(", "),
            lat: x.latitude,
            lon: x.longitude,
          })),
        );
      } catch {
        setAviso("Não deu para buscar agora.");
      }
    }, 300);
  };

  return (
    <div className="absolute top-full right-0 z-30 mt-2 w-72 space-y-2 rounded-2xl border-2 border-contorno bg-superficie p-3 text-sm text-tinta shadow-[3px_3px_0_var(--sombra)]">
      <div className="flex items-center justify-between">
        <p className="font-bold">Cidade do clima</p>
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Fechar"
          className="rounded-full p-1 hover:bg-superficie-2"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <button
        type="button"
        className="botao botao-secundario w-full justify-center px-3 py-1.5 text-sm"
        onClick={() => {
          setAviso(null);
          if (!navigator.geolocation)
            return setAviso("Este navegador não informa a localização.");
          navigator.geolocation.getCurrentPosition(
            (p) =>
              aoEscolher({
                nome: "Minha localização",
                lat: p.coords.latitude,
                lon: p.coords.longitude,
                auto: true,
              }),
            () =>
              setAviso(
                "Sem permissão de localização. Busque a cidade pelo nome.",
              ),
            { timeout: 10_000 },
          );
        }}
      >
        <LocateFixed aria-hidden className="size-4" /> Usar minha localização
      </button>
      <label className="relative block">
        <Search
          aria-hidden
          className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-tinta-suave"
        />
        <input
          autoFocus
          value={busca}
          onChange={(e) => procurar(e.target.value)}
          placeholder="Buscar cidade…"
          aria-label="Buscar cidade"
          className="w-full rounded-full border-2 border-contorno bg-superficie py-1.5 pr-3 pl-8"
        />
      </label>
      {achados.length > 0 && (
        <ul className="max-h-48 divide-y divide-linha overflow-y-auto">
          {achados.map((a) => (
            <li key={`${a.lat},${a.lon}`}>
              <button
                type="button"
                onClick={() => aoEscolher(a)}
                className="w-full px-2 py-1.5 text-left hover:bg-superficie-2"
              >
                {a.nome}
              </button>
            </li>
          ))}
        </ul>
      )}
      {aviso && <p className="text-xs font-semibold text-falha">{aviso}</p>}
      <p className="text-xs text-tinta-suave">
        Agora: {atual.nome}. Fica guardada neste navegador.
      </p>
    </div>
  );
}
