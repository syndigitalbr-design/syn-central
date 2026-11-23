import type { Evolution, WebhookEvolution } from "./integracoes/evolution";
import type { N8n } from "./integracoes/n8n";
import type { Dependencias } from "./orquestracao";

/**
 * Evolution e n8n de mentira, só em memória, para os testes da montagem.
 * `falhar` faz a próxima chamada daquele nome dar erro (ex.: "criarPasta").
 */
export function depsFalsas(opcoes: { motor?: string | undefined } = {}) {
  const instancias = new Map<string, { webhook: WebhookEvolution | null; conectada: boolean }>();
  const pastas = new Map<string, string>();
  const fluxos = new Map<string, { nome: string; pasta: string | null }>();
  const chamadas: string[] = [];
  const falhar = new Set<string>();
  let n = 0;

  const registrar = (nome: string, arg = "") => {
    chamadas.push(arg ? `${nome}:${arg}` : nome);
    if (falhar.delete(nome)) throw new Error(`${nome} falhou de mentira`);
  };

  const evo = {
    async status(i: string) {
      registrar("status", i);
      const x = instancias.get(i);
      return !x ? "inexistente" : x.conectada ? "conectado" : "desconectado";
    },
    async criarInstancia(i: string) {
      registrar("criarInstancia", i);
      instancias.set(i, { webhook: null, conectada: false });
      return `chave-${i}`;
    },
    async webhook(i: string) {
      registrar("webhook", i);
      return instancias.get(i)?.webhook ?? null;
    },
    async definirWebhook(i: string, url: string) {
      registrar("definirWebhook", i);
      const x = instancias.get(i);
      if (!x) throw new Error("A instância não existe na Evolution.");
      x.webhook = { ativo: true, url, eventos: ["MESSAGES_UPSERT"] };
    },
    async logout(i: string) {
      registrar("desconectar", i);
      const x = instancias.get(i);
      if (x) x.conectada = false;
      return { ok: true, status: 200, motivo: "" };
    },
    async desconectar(i: string) {
      registrar("desconectar", i);
      const x = instancias.get(i);
      if (x) x.conectada = false;
    },
    async apagar(i: string) {
      registrar("apagar", i);
      return instancias.delete(i);
    },
  } as unknown as Evolution;

  const n8n = {
    async projetoId() {
      registrar("projetoId");
      return "proj1";
    },
    async pastas() {
      registrar("pastas");
      return [...pastas].map(([id, nome]) => ({ id, nome }));
    },
    async criarPasta(_p: string, nome: string) {
      registrar("criarPasta", nome);
      const id = `pasta${++n}`;
      pastas.set(id, nome);
      return id;
    },
    async renomearPasta(_p: string, id: string, nome: string) {
      registrar("renomearPasta", nome);
      pastas.set(id, nome);
    },
    async apagarPasta(_p: string, id: string) {
      registrar("apagarPasta", id);
      return pastas.delete(id);
    },
    async fluxo(id: string) {
      registrar("fluxo", id);
      const f = fluxos.get(id);
      return f ? { id, nome: f.nome, arquivado: false, bruto: {} } : null;
    },
    async fluxosComNome(nome: string) {
      registrar("fluxosComNome", nome);
      return [...fluxos].filter(([, f]) => f.nome === nome).map(([id, f]) => ({ id, nome: f.nome, arquivado: false }));
    },
    async criarFluxo(nome: string, pasta: string | null) {
      registrar("criarFluxo", nome);
      const id = `fluxo${++n}`;
      fluxos.set(id, { nome, pasta });
      return id;
    },
    async renomearFluxo(id: string, nome: string) {
      registrar("renomearFluxo", nome);
      fluxos.get(id)!.nome = nome;
    },
    async apagarFluxo(id: string) {
      registrar("apagarFluxo", id);
      return fluxos.delete(id);
    },
  } as unknown as N8n;

  const motor = "motor" in opcoes ? opcoes.motor : "https://webhook.teste/motor";
  const deps: Dependencias = { evo: async () => evo, n8n: async () => n8n, motor: async () => motor };
  return { deps, instancias, pastas, fluxos, chamadas, falhar };
}
