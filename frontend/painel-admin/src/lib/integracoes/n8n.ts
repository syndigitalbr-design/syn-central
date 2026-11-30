import { chamarServico } from "./http";

/**
 * Conversa com a API pública do n8n (/api/v1, cabeçalho X-N8N-API-KEY).
 * Fase 0 (18/11/2026): leituras, para descobrir o projeto e se a API tem pastas.
 * Fase 2 (19/11/2026): criar/renomear/apagar a pasta "Clínica — <nome>" e o fluxo "Lógica — <nome>".
 * O painel não edita o motor (WF 02). Única exceção, autorizada pelo Matheus em 24/11/2026: com
 * as mensagens chegando direto no painel, ele DESLIGA o WF 02 (que mandava a resposta fixa de
 * teste só para um número). Desligar não apaga: dá para religar no n8n.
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

/** Configurações de fluxo que a API pública aceita no PUT (outras dão erro 400). */
const CONFIG_ACEITAS = [
  "saveExecutionProgress", "saveManualExecutions", "saveDataErrorExecution", "saveDataSuccessExecution",
  "executionTimeout", "errorWorkflow", "timezone", "executionOrder", "callerPolicy", "callerIds",
];

/**
 * Modelo do fluxo "Lógica — <nome>": começa com "Quando chamado por outro fluxo" (o motor chama
 * pelo ID, mandando a mensagem e a config) e devolve `resposta`. Vazio = o motor usa o padrão.
 */
export function modeloFluxoLogica(nome: string) {
  return {
    name: nome,
    nodes: [
      {
        id: "a1b2c3d4-0000-4000-8000-000000000001",
        name: "Quando o motor chamar",
        type: "n8n-nodes-base.executeWorkflowTrigger",
        typeVersion: 1.1,
        position: [0, 0],
        parameters: { inputSource: "passthrough" },
      },
      {
        id: "a1b2c3d4-0000-4000-8000-000000000002",
        name: "Resposta",
        type: "n8n-nodes-base.set",
        typeVersion: 3.4,
        position: [260, 0],
        parameters: {
          includeOtherFields: true,
          assignments: {
            assignments: [
              { id: "a1b2c3d4-0000-4000-8000-000000000003", name: "resposta", value: "", type: "string" },
            ],
          },
        },
      },
    ],
    connections: { "Quando o motor chamar": { main: [[{ node: "Resposta", type: "main", index: 0 }]] } },
    settings: { executionOrder: "v1", saveDataSuccessExecution: "none" },
  };
}

/**
 * Fluxo "Avisos — <grupo>" (29/11/2026): o painel manda cada aviso pronto no webhook e envia no grupo o
 * que o fluxo devolver. Para mudar a mensagem, edite o nó "Mensagem do grupo"; `enviar` falso não
 * manda. Não há senha nenhuma aqui dentro: quem fala com o WhatsApp é o painel.
 */
export function modeloFluxoAvisos(nome: string, caminho: string) {
  return {
    name: nome,
    nodes: [
      {
        id: "b1b2c3d4-0000-4000-8000-000000000001",
        name: "Aviso do painel",
        type: "n8n-nodes-base.webhook",
        typeVersion: 2,
        position: [0, 0],
        webhookId: caminho,
        parameters: { httpMethod: "POST", path: caminho, responseMode: "lastNode", options: {} },
      },
      {
        id: "b1b2c3d4-0000-4000-8000-000000000002",
        name: "Mensagem do grupo",
        type: "n8n-nodes-base.set",
        typeVersion: 3.4,
        position: [280, 0],
        parameters: {
          assignments: {
            assignments: [
              { id: "b1b2c3d4-0000-4000-8000-000000000003", name: "enviar", value: "={{ true }}", type: "boolean" },
              { id: "b1b2c3d4-0000-4000-8000-000000000004", name: "texto", value: "={{ $json.body.texto }}", type: "string" },
            ],
          },
          options: {},
        },
      },
      {
        id: "b1b2c3d4-0000-4000-8000-000000000005",
        name: "Como usar",
        type: "n8n-nodes-base.stickyNote",
        typeVersion: 1,
        position: [0, -220],
        parameters: {
          width: 560,
          height: 180,
          content: "O painel manda cada aviso aqui (tipo, cliente, grupo, texto e dados) e envia no grupo o que este fluxo devolver.\n\nPara mudar a mensagem: edite o campo texto. Para não mandar: deixe enviar como falso (use body.tipo para escolher quais). Se este fluxo falhar, o painel manda o texto padrão.",
        },
      },
    ],
    connections: { "Aviso do painel": { main: [[{ node: "Mensagem do grupo", type: "main", index: 0 }]] } },
    settings: { executionOrder: "v1", saveDataSuccessExecution: "none" },
  };
}

/** Motivo que o n8n mandou no erro (": request/query must NOT have…"), curto, para a tela. */
const motivo = (dados: Record<string, unknown>) =>
  typeof dados.message === "string" && dados.message ? `: ${dados.message.slice(0, 120)}` : "";

export type Pasta = { id: string; nome: string };
export type Fluxo = { id: string; nome: string; arquivado: boolean };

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

    /** ID do projeto onde ficam as pastas (o pessoal do dono da chave). */
    async projetoId(): Promise<string> {
      const p = await this.projetos();
      const projeto = p.projetos.find((x) => x.tipo === "personal") ?? p.projetos[0] ?? (await this.projetoPorFluxo());
      if (!projeto) throw new Error("Não achei o projeto do n8n (a chave da API vê algum fluxo?).");
      return projeto.id;
    },

    async pastas(projeto: string): Promise<Pasta[]> {
      const { status, dados } = await chamar(`/projects/${projeto}/folders`);
      if (status !== 200) throw new Error(`O n8n não listou as pastas (erro ${status}${motivo(dados)}).`);
      return lista(dados).map((p) => ({ id: String(p.id), nome: String(p.name ?? "") }));
    },

    async criarPasta(projeto: string, nome: string): Promise<string> {
      const { status, dados } = await chamar(`/projects/${projeto}/folders`, "POST", { name: nome });
      if (status >= 400 || !dados.id) throw new Error(`O n8n recusou criar a pasta (erro ${status}${motivo(dados)}).`);
      return String(dados.id);
    },

    async renomearPasta(projeto: string, id: string, nome: string): Promise<void> {
      const { status } = await chamar(`/projects/${projeto}/folders/${id}`, "PATCH", { name: nome });
      if (status >= 400) throw new Error(`O n8n recusou renomear a pasta (erro ${status}).`);
    },

    /** Apaga a pasta. false = já não existia. */
    async apagarPasta(projeto: string, id: string): Promise<boolean> {
      const { status } = await chamar(`/projects/${projeto}/folders/${id}`, "DELETE");
      if (status === 404) return false;
      if (status >= 400) throw new Error(`O n8n recusou apagar a pasta (erro ${status}).`);
      return true;
    },

    /** Fluxo pelo ID (null = não existe). */
    async fluxo(id: string): Promise<(Fluxo & { bruto: Record<string, unknown> }) | null> {
      const { status, dados } = await chamar(`/workflows/${encodeURIComponent(id)}`);
      if (status === 404 || status === 400) return null;
      if (status >= 400) throw new Error(`O n8n não mostrou o fluxo (erro ${status}).`);
      return { id: String(dados.id), nome: String(dados.name ?? ""), arquivado: dados.isArchived === true, bruto: dados };
    },

    /** Fluxos com exatamente este nome (para não criar repetido). */
    async fluxosComNome(nome: string): Promise<Fluxo[]> {
      const { status, dados } = await chamar(`/workflows?name=${encodeURIComponent(nome)}&limit=50`);
      if (status !== 200) throw new Error(`O n8n não listou os fluxos (erro ${status}).`);
      return lista(dados)
        .map((w) => ({ id: String(w.id), nome: String(w.name ?? ""), arquivado: w.isArchived === true }))
        .filter((w) => w.nome === nome && !w.arquivado);
    },

    /** Cria "Lógica — <nome>" do modelo, dentro da pasta. */
    async criarFluxo(nome: string, pastaId: string | null): Promise<string> {
      const corpo = { ...modeloFluxoLogica(nome), ...(pastaId ? { parentFolderId: pastaId } : {}) };
      const { status, dados } = await chamar("/workflows", "POST", corpo);
      if (status >= 400 || !dados.id) throw new Error(`O n8n recusou criar o fluxo (erro ${status}${motivo(dados)}).`);
      return String(dados.id);
    },

    /** Cria "Avisos — <grupo>" do modelo, dentro da pasta do grupo. */
    async criarFluxoAvisos(nome: string, pastaId: string | null, caminho: string): Promise<string> {
      const corpo = { ...modeloFluxoAvisos(nome, caminho), ...(pastaId ? { parentFolderId: pastaId } : {}) };
      const { status, dados } = await chamar("/workflows", "POST", corpo);
      if (status >= 400 || !dados.id) throw new Error(`O n8n recusou criar o fluxo de avisos (erro ${status}${motivo(dados)}).`);
      return String(dados.id);
    },

    /** Liga (publica) o fluxo. Já ligado = não faz nada. */
    async ativarFluxo(id: string): Promise<void> {
      const atual = await this.fluxo(id);
      if (atual?.bruto.active === true) return;
      const { status, dados } = await chamar(`/workflows/${encodeURIComponent(id)}/activate`, "POST");
      if (status >= 400) throw new Error(`O n8n recusou ligar o fluxo (erro ${status}${motivo(dados)}).`);
    },

    /** Troca o nome mantendo nós e ligações (o PUT da API exige o fluxo inteiro). */
    async renomearFluxo(id: string, nome: string): Promise<void> {
      const atual = await this.fluxo(id);
      if (!atual) throw new Error("O fluxo não existe mais no n8n.");
      const cfgAtual = (atual.bruto.settings ?? {}) as Record<string, unknown>;
      const settings = Object.fromEntries(Object.entries(cfgAtual).filter(([k]) => CONFIG_ACEITAS.includes(k)));
      const { status } = await chamar(`/workflows/${encodeURIComponent(id)}`, "PUT", {
        name: nome,
        nodes: atual.bruto.nodes ?? [],
        connections: atual.bruto.connections ?? {},
        settings,
      });
      if (status >= 400) throw new Error(`O n8n recusou renomear o fluxo (erro ${status}).`);
    },

    /** Desliga (despublica) o fluxo. Devolve true se estava ligado e foi desligado agora. */
    async desativarFluxo(id: string): Promise<boolean> {
      const atual = await this.fluxo(id);
      if (!atual || atual.bruto.active !== true) return false;
      const { status } = await chamar(`/workflows/${encodeURIComponent(id)}/deactivate`, "POST");
      if (status >= 400) throw new Error(`O n8n recusou desligar o fluxo (erro ${status}).`);
      return true;
    },

    /** Apaga o fluxo. false = já não existia. */
    async apagarFluxo(id: string): Promise<boolean> {
      const { status } = await chamar(`/workflows/${encodeURIComponent(id)}`, "DELETE");
      if (status === 404 || status === 400) return false;
      if (status >= 400) throw new Error(`O n8n recusou apagar o fluxo (erro ${status}).`);
      return true;
    },
  };
}

export type N8n = ReturnType<typeof criarN8n>;

/** n8n com as chaves de Configurações → APIs (ou do servidor). */
export async function n8n(): Promise<N8n> {
  const { db } = await import("@/db");
  const { lerChave } = await import("./chaves");
  const banco = await db();
  const [url, chave] = await Promise.all([lerChave(banco, "N8N_URL"), lerChave(banco, "N8N_API_KEY")]);
  if (!url || !chave) {
    throw new Error("O n8n ainda não foi configurado. Cadastre o endereço e a chave em Configurações → APIs.");
  }
  return criarN8n({ url, chave, timeoutMs: 15_000 });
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
