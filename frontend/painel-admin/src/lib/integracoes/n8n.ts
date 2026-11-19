import { chamarServico } from "./http";

/**
 * Conversa com a API pública do n8n (/api/v1, cabeçalho X-N8N-API-KEY).
 * Fase 0 (18/11/2026): só leituras, para descobrir o projeto e se a API tem pastas.
 * As fases seguintes acrescentam criar/renomear/apagar pastas e fluxos "Lógica — <nome>".
 */

type Cfg = { url: string; chave: string; fetch?: typeof fetch; timeoutMs?: number };

export type Projeto = { id: string; nome: string; tipo: string };

/** Resultado da sondagem: dá para usar pastas pela API? Por qual caminho? */
export type SondagemPastas = {
  projeto: Projeto | null;
  /** De onde veio o projeto: a lista de projetos ou o dono de um fluxo que já existe. */
  projetoVeioDe: "projetos" | "fluxo" | null;
  /** Caminho que funcionou para listar pastas (null = nenhum). */
  rota: string | null;
  quantasPastas: number | null;
  /** Status de cada tentativa, para diagnóstico (ex.: { "/projects": 403 }). */
  tentativas: Record<string, number>;
};

const lista = (dados: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(dados.data) ? (dados.data as Record<string, unknown>[]) : Array.isArray(dados) ? (dados as unknown as Record<string, unknown>[]) : [];

export function criarN8n(cfg: Cfg) {
  const base = `${cfg.url.replace(/\/+$/, "")}/api/v1`;
  const chamar = (caminho: string, metodo = "GET", corpo?: unknown) =>
    chamarServico("n8n", `${base}${caminho}`, {
      metodo,
      corpo,
      cabecalhos: { "X-N8N-API-KEY": cfg.chave, accept: "application/json" },
      fetch: cfg.fetch,
      timeoutMs: cfg.timeoutMs,
    });

  return {
    /** Projetos visíveis para a chave (a versão gratuita pode recusar com 403). */
    async projetos(): Promise<{ status: number; projetos: Projeto[] }> {
      const { status, dados } = await chamar("/projects?limit=50");
      const projetos = status === 200 ? lista(dados).map((p) => ({ id: String(p.id), nome: String(p.name ?? ""), tipo: String(p.type ?? "") })) : [];
      return { status, projetos };
    },

    /** Projeto dono de um fluxo que já existe (plano B quando a lista de projetos é recusada). */
    async projetoPorFluxo(): Promise<Projeto | null> {
      const { status, dados } = await chamar("/workflows?limit=1");
      const wf = status === 200 ? lista(dados)[0] : undefined;
      const compartilhado = Array.isArray(wf?.shared) ? (wf.shared as Record<string, unknown>[])[0] : undefined;
      const projeto = (compartilhado?.project ?? null) as Record<string, unknown> | null;
      const id = compartilhado?.projectId ?? projeto?.id;
      return id ? { id: String(id), nome: String(projeto?.name ?? ""), tipo: String(projeto?.type ?? "") } : null;
    },

    /** Fase 0: descobre o projeto e qual caminho de pastas a API instalada aceita. Só leituras. */
    async sondarPastas(): Promise<SondagemPastas> {
      const tentativas: Record<string, number> = {};
      const p = await this.projetos();
      tentativas["/projects"] = p.status;
      // preferir o projeto pessoal (é onde os fluxos de vocês estão hoje)
      let projeto: Projeto | null = p.projetos.find((x) => x.tipo === "personal") ?? p.projetos[0] ?? null;
      let projetoVeioDe: SondagemPastas["projetoVeioDe"] = projeto ? "projetos" : null;
      if (!projeto) {
        projeto = await this.projetoPorFluxo();
        projetoVeioDe = projeto ? "fluxo" : null;
      }
      if (!projeto) return { projeto: null, projetoVeioDe, rota: null, quantasPastas: null, tentativas };

      const candidatos = [`/projects/${projeto.id}/folders`, `/folders?projectId=${projeto.id}`];
      for (const caminho of candidatos) {
        const { status, dados } = await chamar(caminho);
        tentativas[caminho.replace(projeto.id, ":projeto")] = status;
        if (status === 200) return { projeto, projetoVeioDe, rota: caminho.replace(projeto.id, ":projeto"), quantasPastas: lista(dados).length, tentativas };
      }
      return { projeto, projetoVeioDe, rota: null, quantasPastas: null, tentativas };
    },
  };
}

/** Frase curta para a tela de APIs. */
export function resumoSondagem(s: SondagemPastas): string {
  const codigos = Object.entries(s.tentativas)
    .map(([c, st]) => `${c} → ${st}`)
    .join("; ");
  if (!s.projeto) return `Não achei o projeto do n8n (${codigos}).`;
  const de = s.projetoVeioDe === "fluxo" ? " (pelo dono de um fluxo)" : "";
  return s.rota
    ? `Pastas pela API: sim (${s.rota}, ${s.quantasPastas} pasta${s.quantasPastas === 1 ? "" : "s"} no projeto${de}).`
    : `Pastas pela API: não encontrei a rota (${codigos}). Plano B: fluxos com nome + etiqueta, sem pasta.`;
}
