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
  /** Tipo em português (Aplicativo, Banco de dados…). */
  tipo: string;
  /** Está rodando agora (aparece no monitor do Easypanel). */
  rodando: boolean;
  /** Página do serviço no Easypanel (null = serviço interno do próprio Easypanel). */
  link: string | null;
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
  "painel-db": ["Banco da SYN Central", "Clientes, acessos e finanças desta central."],
  "syn-central": ["SYN Central", "Esta central."],
  "syn-central-db": ["Banco da SYN Central", "Clientes, acessos e finanças desta central."],
};

const TIPOS: Record<string, string> = {
  app: "Aplicativo",
  postgres: "Banco de dados",
  mysql: "Banco de dados",
  mariadb: "Banco de dados",
  mongo: "Banco de dados",
  redis: "Cache",
  compose: "Conjunto",
  wordpress: "Site WordPress",
  box: "Caixa",
};

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number.parseFloat(v) : typeof v === "number" ? v : Number.NaN;
  return Number.isFinite(n) ? n : 0;
};
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const umaCasa = (n: number) => Math.round(n * 10) / 10;

/**
 * Transforma as respostas cruas do Easypanel no formato da tela.
 * `lista` (opcional) é a lista de todos os serviços: entra só nome, projeto, tipo; senhas e
 * variáveis que vêm junto são ignoradas aqui e nunca saem do servidor.
 */
export function montarUso(sistema: unknown, tabela: unknown, discos: unknown, lista?: unknown, base = ""): UsoServidor {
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

  const cadastrados = new Map<string, string>();
  for (const x of Array.isArray(obj(lista).services) ? (obj(lista).services as unknown[]) : []) {
    const sv = obj(x);
    if (sv.name && sv.projectName) cadastrados.set(`${sv.projectName}/${sv.name}`, String(sv.type ?? ""));
  }
  const ehDoSistema = (projeto: string) => projeto === "easypanel";
  const linkDe = (projeto: string, servico: string, tipo: string) =>
    base && !ehDoSistema(projeto) && tipo ? `${base}/projects/${encodeURIComponent(projeto)}/${tipo}/${encodeURIComponent(servico)}` : null;
  const extra = (projeto: string, servico: string, rodando: boolean) => {
    const t = cadastrados.get(`${projeto}/${servico}`) ?? "";
    return {
      tipo: ehDoSistema(projeto) ? "Sistema" : (TIPOS[t] ?? (t || "Serviço")),
      rodando,
      link: linkDe(projeto, servico, t),
    };
  };
  const nomeDe = (projeto: string, servico: string) => NOMES[servico] ?? [servico, `Serviço do projeto ${projeto}.`];

  const servicos: UsoServico[] = (Array.isArray(tabela) ? tabela : []).map((linha) => {
    const x = obj(linha);
    const st = obj(x.stats);
    const projeto = String(x.projectName ?? "");
    const servico = String(x.serviceName ?? "");
    const [nome, explicacao] = nomeDe(projeto, servico);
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
      ...extra(projeto, servico, true),
    };
  });
  // serviços cadastrados que não estão rodando (parados ou recém-criados)
  const rodando = new Set(servicos.map((s) => `${s.projeto}/${s.servico}`));
  for (const chave of cadastrados.keys()) {
    if (rodando.has(chave)) continue;
    const [projeto, servico] = chave.split("/");
    const [nome, explicacao] = nomeDe(projeto, servico);
    const bytes = espaco.get(chave);
    servicos.push({
      projeto,
      servico,
      nome,
      explicacao,
      cpuPct: 0,
      memMb: 0,
      memPct: 0,
      discoMb: bytes === undefined ? null : umaCasa(bytes / 1024 / 1024),
      ...extra(projeto, servico, false),
    });
  }
  servicos.sort((a, b) => Number(b.rodando) - Number(a.rodando) || b.memMb - a.memMb || a.nome.localeCompare(b.nome));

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
      const [sistema, tabela, discos, lista] = await Promise.all([
        pedir("getLegacyMonitorSystemStats"),
        pedir("getMonitorTableData"),
        pedir("getStorageStats").catch(() => []), // extras: sem eles a tela segue
        pedir("listProjectsAndServices").catch(() => null),
      ]);
      return montarUso(sistema, tabela, discos, lista, base);
    },
  };
}

/** Uso do servidor com as chaves salvas; null se o Easypanel ainda não foi configurado. */
export async function usoDoServidor(db: Db, deps: { fetch?: typeof fetch } = {}) {
  const [url, token] = await Promise.all([lerChave(db, "EASYPANEL_URL"), lerChave(db, "EASYPANEL_API_TOKEN")]);
  if (!url || !token) return null;
  return criarEasypanel({ url, token, fetch: deps.fetch }).uso();
}
