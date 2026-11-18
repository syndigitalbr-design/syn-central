import type { Db } from "@/db";
import { lerChave } from "./chaves";
import { chamarServico, IntegracaoIndisponivel } from "./http";

/** Uso da máquina inteira (a VPS). */
export type UsoMaquina = {
  nucleos: number;
  cpuPct: number;
  memTotalMb: number;
  memUsadaMb: number;
  memPct: number;
  discoTotalGb: number;
  discoUsadoGb: number;
  discoPct: number;
  /** Há quantos segundos a máquina está ligada sem reiniciar. */
  ligadoHaSeg: number;
};

/** Uso de cada serviço (cada "caixinha" do Easypanel). */
export type UsoServico = {
  projeto: string;
  servico: string;
  nome: string;
  explicacao: string;
  cpuPct: number;
  memMb: number;
  memPct: number;
  /** Espaço que os arquivos do serviço ocupam no disco (null = o Easypanel não informa). */
  discoMb: number | null;
};

export type UsoServidor = { maquina: UsoMaquina; servicos: UsoServico[] };

/** Nomes em português simples para os serviços conhecidos. */
const NOMES: Record<string, [string, string]> = {
  n8n: ["n8n", "Roda os fluxos de atendimento."],
  "n8n-db": ["Banco do n8n", "Guarda os fluxos e o histórico do n8n."],
  "n8n-runner": ["Executor do n8n", "Roda os trechos de código dos fluxos."],
  "evolution-api": ["Evolution", "Liga o sistema ao WhatsApp."],
  "evolution-api-db": ["Banco da Evolution", "Guarda conversas e conexões do WhatsApp."],
  "evolution-api-redis": ["Memória rápida da Evolution", "Cache: acelera a Evolution."],
  traefik: ["Porteiro (Traefik)", "Recebe os acessos e manda cada um ao serviço certo."],
  panel: ["Easypanel", "O painel que gerencia o servidor."],
  "painel-admin": ["SYN Central", "Esta central."],
  "painel-db": ["Banco da SYN Central", "Clínicas, acessos e finanças desta central."],
};

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number.parseFloat(v) : typeof v === "number" ? v : Number.NaN;
  return Number.isFinite(n) ? n : 0;
};
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const umaCasa = (n: number) => Math.round(n * 10) / 10;

/** Transforma as respostas cruas do Easypanel no formato da tela. */
export function montarUso(sistema: unknown, tabela: unknown, discos: unknown): UsoServidor {
  const s = obj(sistema);
  const cpu = obj(s.cpuInfo);
  const mem = obj(s.memInfo);
  const disco = obj(s.diskInfo);

  const espaco = new Map<string, number>();
  for (const d of Array.isArray(discos) ? discos : []) {
    const x = obj(d);
    const chave = `${x.projectName}/${x.serviceName}`;
    espaco.set(chave, (espaco.get(chave) ?? 0) + num(x.size));
  }

  const servicos = (Array.isArray(tabela) ? tabela : []).map((linha) => {
    const x = obj(linha);
    const st = obj(x.stats);
    const projeto = String(x.projectName ?? "");
    const servico = String(x.serviceName ?? "");
    const [nome, explicacao] = NOMES[servico] ?? [servico, `Serviço do projeto ${projeto}.`];
    const bytes = espaco.get(`${projeto}/${servico}`);
    return {
      projeto,
      servico,
      nome,
      explicacao,
      cpuPct: umaCasa(num(obj(st.cpu).percent)),
      memMb: Math.round(num(obj(st.memory).usage) / 1024 / 1024),
      memPct: umaCasa(num(obj(st.memory).percent)),
      discoMb: bytes === undefined ? null : umaCasa(bytes / 1024 / 1024),
    };
  });
  servicos.sort((a, b) => b.memMb - a.memMb);

  return {
    maquina: {
      nucleos: Math.max(1, Math.round(num(cpu.count))),
      cpuPct: umaCasa(num(cpu.usedPercentage)),
      memTotalMb: Math.round(num(mem.totalMemMb)),
      memUsadaMb: Math.round(num(mem.usedMemMb)),
      memPct: umaCasa(num(mem.usedMemPercentage)),
      discoTotalGb: umaCasa(num(disco.totalGb)),
      discoUsadoGb: umaCasa(num(disco.usedGb)),
      discoPct: umaCasa(num(disco.usedPercentage)),
      ligadoHaSeg: Math.round(num(s.uptime)),
    },
    servicos,
  };
}

/** Lê o uso do servidor no Easypanel (a chave vai no cabeçalho, nunca no endereço). */
export function criarEasypanel(cfg: { url: string; token: string; fetch?: typeof fetch; timeoutMs?: number }) {
  const base = cfg.url.replace(/\/+$/, "");
  const pedir = async (rota: string) => {
    const r = await chamarServico("Easypanel", `${base}/api/${rota}`, {
      cabecalhos: { authorization: `Bearer ${cfg.token}` },
      fetch: cfg.fetch,
      timeoutMs: cfg.timeoutMs ?? 5_000,
    });
    if (r.status === 401 || r.status === 403) throw new Error("O Easypanel recusou a chave. Confira em Configurações → APIs.");
    if (r.status !== 200) throw new IntegracaoIndisponivel("Easypanel", `erro ${r.status}`);
    return r.dados as unknown; // pode ser lista ou objeto: montarUso confere o formato
  };
  return {
    async uso(): Promise<UsoServidor> {
      const [sistema, tabela, discos] = await Promise.all([
        pedir("getLegacyMonitorSystemStats"),
        pedir("getMonitorTableData"),
        pedir("getStorageStats").catch(() => []), // o espaço por serviço é extra: sem ele a tela segue
      ]);
      return montarUso(sistema, tabela, discos);
    },
  };
}

/** Uso do servidor com as chaves salvas; null se o Easypanel ainda não foi configurado. */
export async function usoDoServidor(db: Db, deps: { fetch?: typeof fetch } = {}) {
  const [url, token] = await Promise.all([lerChave(db, "EASYPANEL_URL"), lerChave(db, "EASYPANEL_API_TOKEN")]);
  if (!url || !token) return null;
  return criarEasypanel({ url, token, fetch: deps.fetch }).uso();
}
