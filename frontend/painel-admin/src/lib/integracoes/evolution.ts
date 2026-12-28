import { chamarServico } from "./http";
import { lidDe } from "../whatsapp/lid";

import { IntegracaoIndisponivel } from "./http";
export { IntegracaoIndisponivel };

export type StatusEvolution =
  "conectado" | "desconectado" | "conectando" | "inexistente";

type Config = {
  url: string;
  apiKey: string;
  /** Para onde a Evolution manda as mensagens recebidas (o n8n). */
  webhookUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

const ESTADOS: Record<string, StatusEvolution> = {
  open: "conectado",
  close: "desconectado",
  connecting: "conectando",
};

/**
 * DIAGNÓSTICO DO "DIGITANDO" (11/12/2026, bug: "no WhatsApp não aparece o digitando"). Guarda os
 * últimos envios com digitando: quanto tempo foi pedido, quanto a Evolution demorou para responder
 * (se ela fez a espera, demora o mesmo tempo), o status e o FORMATO do endereço (número, @lid ou
 * grupo). Sem número, sem texto, sem chave. Aparece em /api/saude.
 */
export type RegistroDigitando = {
  quando: string;
  tipo: "texto" | "so-digitando";
  pediuMs: number;
  demorouMs: number;
  status: number | null;
  erro: string | null;
  enviadoPara: string;
  evolutionMandouPara: string | null;
  /** 14/12/2026: o número ficou online antes de digitar? */
  online?: string;
  /** 14/12/2026: o "digitando" também foi para o endereço @lid do contato? */
  lid?: string;
};
const registrosDigitando: RegistroDigitando[] = ((globalThis as unknown as { __synRegistrosDigitando?: RegistroDigitando[] }).__synRegistrosDigitando ??= []);
const formatoDoEndereco = (j: unknown) => {
  const s = typeof j === "string" ? j : "";
  if (!s) return "?";
  if (s.endsWith("@lid")) return "@lid";
  if (s.endsWith("@g.us")) return "grupo";
  if (s.endsWith("@s.whatsapp.net")) return "número (@s.whatsapp.net)";
  return /^\d+$/.test(s) ? "número" : "outro";
};
function anotarDigitando(r: RegistroDigitando) {
  registrosDigitando.unshift(r);
  registrosDigitando.length = Math.min(registrosDigitando.length, 12);
}
/** Os últimos envios com "digitando" (para /api/saude). */
export function diagnosticoDigitando(): RegistroDigitando[] {
  return [...registrosDigitando];
}

/** Depois da última mensagem, quanto tempo o número continua online antes de voltar a offline. */
export const OFFLINE_DEPOIS_MS = 30_000;

export function criarEvolution(cfg: Config) {
  const base = cfg.url.replace(/\/+$/, "");
  const nome = (n: string) => encodeURIComponent(n);

  async function chamar(
    metodo: string,
    caminho: string,
    corpo?: unknown,
    timeoutMs?: number,
  ) {
    const r = await chamarServico("Evolution", `${base}${caminho}`, {
      metodo,
      cabecalhos: { apikey: cfg.apiKey },
      corpo,
      fetch: cfg.fetch,
      timeoutMs: timeoutMs ?? cfg.timeoutMs,
    });
    if (r.status === 401 || r.status === 403) {
      throw new Error(
        "A Evolution recusou a chave. Confira EVOLUTION_API_KEY no servidor.",
      );
    }
    return r;
  }

  // ── "DIGITANDO…" REFEITO (14/12/2026) ─────────────────────────────────────────────────────────
  // Prova de 14/12 (/api/saude): o painel pede o digitando, a Evolution aceita (201) e segura o tempo
  // certinho, mas o balão não aparece no celular. As duas causas que sobram, tratadas juntas:
  //  1. o WhatsApp ignora o "digitando" de quem está OFFLINE (a Evolution deixa o número offline para o
  //     celular da empresa receber notificação): o número fica online antes de digitar e só volta a
  //     offline 30 s depois da última mensagem. Sem corrida: o "offline" é esperado antes de um novo
  //     "online" (o erro da tentativa de 11/12 era o "offline" chegar depois do "online" seguinte).
  //  2. a conversa no celular do contato pode estar no endereço novo do WhatsApp (@lid): o "digitando"
  //     vai para o número (junto com o texto) e também para o @lid, ao mesmo tempo.
  type Online = { ativos: number; timer?: ReturnType<typeof setTimeout> };
  const global = globalThis as unknown as { __synOnline?: Map<string, Online>; __synSaindo?: Map<string, Promise<unknown>> };
  const onlineDe = (global.__synOnline ??= new Map());
  const saindo = (global.__synSaindo ??= new Map());

  async function ficarOnline(instancia: string): Promise<string> {
    const atual = onlineDe.get(instancia);
    if (atual) {
      if (atual.timer) clearTimeout(atual.timer);
      atual.timer = undefined;
      atual.ativos++;
      return "já estava online";
    }
    onlineDe.set(instancia, { ativos: 1 });
    await saindo.get(instancia)?.catch(() => undefined);
    try {
      const { status, dados } = await chamar("POST", `/instance/setPresence/${nome(instancia)}`, { presence: "available" });
      return status < 400 ? "ficou online" : `não ficou online (erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""})`;
    } catch (e) {
      return `não ficou online (${e instanceof Error ? e.message : String(e)})`;
    }
  }

  function soltarOnline(instancia: string) {
    const e = onlineDe.get(instancia);
    if (!e) return;
    e.ativos = Math.max(0, e.ativos - 1);
    if (e.ativos > 0) return;
    e.timer = setTimeout(() => {
      if (onlineDe.get(instancia) !== e || e.ativos > 0) return;
      onlineDe.delete(instancia);
      const p = chamar("POST", `/instance/setPresence/${nome(instancia)}`, { presence: "unavailable" }).catch(() => undefined);
      saindo.set(instancia, p);
      void p.finally(() => {
        if (saindo.get(instancia) === p) saindo.delete(instancia);
      });
    }, OFFLINE_DEPOIS_MS);
    (e.timer as { unref?: () => void }).unref?.();
  }

  /** "digitando" no endereço @lid do contato, se o painel souber qual é. */
  async function digitarNoLid(instancia: string, numero: string, ms: number): Promise<string> {
    const lid = lidDe(instancia, numero);
    if (!lid || ms <= 0) return "sem @lid conhecido";
    try {
      const { status, dados } = await chamar(
        "POST",
        `/chat/sendPresence/${nome(instancia)}`,
        { number: lid, presence: "composing", delay: ms },
        ms + 15_000,
      );
      return status < 400 ? "ok" : `erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}`;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }

  return {
    /** Cria a instância. Devolve a chave própria dela (o "hash" da resposta), se vier. */
    async criarInstancia(instancia: string, o: { qrcode?: boolean } = {}): Promise<string | null> {
      const { status, dados } = await chamar("POST", "/instance/create", {
        instanceName: instancia,
        integration: "WHATSAPP-BAILEYS",
        qrcode: o.qrcode ?? true,
        groupsIgnore: true,
        rejectCall: false,
        ...(cfg.webhookUrl
          ? {
              webhook: {
                url: cfg.webhookUrl,
                byEvents: false,
                base64: false,
                events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"],
              },
            }
          : {}),
      });
      if (status >= 400) {
        throw new Error(
          JSON.stringify(dados).includes("already in use")
            ? "Já existe uma instância com esse nome na Evolution."
            : `A Evolution recusou a criação (erro ${status}).`,
        );
      }
      const hash = dados.hash as unknown;
      if (typeof hash === "string" && hash) return hash;
      const apikey = (hash as { apikey?: unknown } | undefined)?.apikey;
      return typeof apikey === "string" && apikey ? apikey : null;
    },

    async status(instancia: string): Promise<StatusEvolution> {
      const { status, dados } = await chamar(
        "GET",
        `/instance/connectionState/${nome(instancia)}`,
      );
      if (status === 404) return "inexistente";
      const estado =
        (dados.instance as { state?: string } | undefined)?.state ?? "";
      return ESTADOS[estado] ?? "desconectado";
    },

    /**
     * Imagem do QR Code para escanear (ou null se já está conectado). Com o número, a Evolution
     * também devolve o CÓDIGO de 8 letras para "Conectar com número de telefone" no celular.
     */
    async qrCode(
      instancia: string,
      numero?: string,
    ): Promise<{ base64: string; codigo: string | null } | null> {
      const consulta = numero ? `?number=${encodeURIComponent(numero)}` : "";
      const { status, dados } = await chamar(
        "GET",
        `/instance/connect/${nome(instancia)}${consulta}`,
      );
      if (status === 404)
        throw new Error("Essa instância não existe mais na Evolution.");
      if (typeof dados.base64 !== "string") return null;
      const codigo =
        typeof dados.pairingCode === "string" && dados.pairingCode
          ? dados.pairingCode
          : null;
      return { base64: dados.base64, codigo };
    },

    /** O WhatsApp conhece este número? (usa uma instância já conectada para perguntar) */
    async numeroTemWhatsapp(
      instancia: string,
      numero: string,
    ): Promise<boolean> {
      const { status, dados } = await chamar(
        "POST",
        `/chat/whatsappNumbers/${nome(instancia)}`,
        { numbers: [numero] },
      );
      if (status >= 400)
        throw new Error(
          `A Evolution não conseguiu conferir o número (erro ${status}).`,
        );
      const lista = (Array.isArray(dados) ? dados : []) as {
        exists?: unknown;
      }[];
      return lista.some((x) => x.exists === true);
    },

    /** Confere endereço e chave: devolve quantas conexões (instâncias) existem. */
    async testar(): Promise<number> {
      const { status, dados } = await chamar("GET", "/instance/fetchInstances");
      if (status >= 400)
        throw new Error(`A Evolution respondeu erro ${status}.`);
      return Array.isArray(dados) ? dados.length : 0;
    },

    /**
     * Perfil do WhatsApp conectado: nome, número e endereço da foto (ou null).
     * Aceita os dois formatos que a Evolution já usou na resposta.
     */
    async perfil(instancia: string): Promise<PerfilWhatsapp | null> {
      const { status, dados } = await chamar(
        "GET",
        `/instance/fetchInstances?instanceName=${nome(instancia)}`,
      );
      if (status === 404) return null;
      const lista = (Array.isArray(dados) ? dados : [dados]) as Record<
        string,
        unknown
      >[];
      const bruto = lista
        .map((x) => (x.instance as Record<string, unknown> | undefined) ?? x)
        .find((x) => (x.instanceName ?? x.name) === instancia);
      if (!bruto) return null;
      const texto = (v: unknown) =>
        typeof v === "string" && v.trim() ? v : null;
      const dono = texto(bruto.ownerJid) ?? texto(bruto.owner);
      let fotoUrl =
        texto(bruto.profilePicUrl) ?? texto(bruto.profilePictureUrl);
      // alguns servidores não mandam a foto aqui: pergunta direto pelo número
      if (!fotoUrl && dono) {
        const r = await chamar(
          "POST",
          `/chat/fetchProfilePictureUrl/${nome(instancia)}`,
          { number: dono.split("@")[0] },
        );
        if (r.status < 400) fotoUrl = texto(r.dados.profilePictureUrl);
      }
      return {
        nome: texto(bruto.profileName),
        numero: dono ? dono.split("@")[0].split(":")[0] : null,
        fotoUrl: fotoUrl && fotoUrl.startsWith("https://") ? fotoUrl : null,
      };
    },

    /**
     * Cria um grupo no WhatsApp pelo número desta instância. Devolve o id do grupo (…@g.us).
     * POR ETAPAS (18/12/2026): um número recusado derrubava o grupo inteiro e o motivo sumia.
     *  1. tira quem não tem WhatsApp; 2. tenta com todos; 3. se recusar, cria com UMA pessoa e põe as
     *  outras depois; 4. a descrição vai separada (se falhar, o grupo continua valendo).
     * Antes de tentar de novo, confere se o grupo nasceu mesmo com o erro, para nunca criar dois.
     */
    async criarGrupo(instancia: string, nomeGrupo: string, participantes: string[], descricao?: string): Promise<string> {
      const pedir = async (pessoas: string[]): Promise<{ id: string } | { motivo: string }> => {
        let resposta: Awaited<ReturnType<typeof chamar>>;
        try {
          resposta = await chamar("POST", `/group/create/${nome(instancia)}`, { subject: nomeGrupo, participants: pessoas }, 30_000);
        } catch (e) {
          if (!(e instanceof IntegracaoIndisponivel)) throw e;
          console.error("[evolution] criar grupo", e.message);
          return { motivo: e.message };
        }
        const { status, dados } = resposta;
        if (status >= 400) {
          console.error("[evolution] criar grupo", status, motivoDe(dados));
          return { motivo: `erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}` };
        }
        const id = (dados.id ?? (dados.groupMetadata as { id?: unknown } | undefined)?.id) as unknown;
        if (typeof id !== "string" || !id.endsWith("@g.us")) throw new Error("O grupo foi pedido, mas o WhatsApp não devolveu o código dele. Confira no celular.");
        return { id };
      };
      /** Um grupo com este nome que acabou de nascer (a Evolution deu erro depois de criar). */
      const nasceu = async (desde: number, porque: string) => {
        const { status, dados } = await chamar("GET", `/group/fetchAllGroups/${nome(instancia)}?getParticipants=false`, undefined, 20_000).catch((e) => {
          if (!(e instanceof IntegracaoIndisponivel)) throw e;
          return { status: 599, dados: { message: e.message } as Record<string, unknown> };
        });
        if (status >= 400) {
          // 28/12/2026: os dois pedidos falharam. Mostra o motivo verdadeiro (antes sumia) e se o número caiu
          const lista = `${status === 599 ? "" : `erro ${status}: `}${motivoDe(dados) || "sem explicação"}`;
          console.error("[evolution] conferir grupo", lista);
          const estado = await this.status(instancia).catch(() => null);
          const detalhe = `Motivo ao criar: ${porque}. Ao listar os grupos: ${lista}.`;
          if (estado && estado !== "conectado") throw new Error(`O número que cria o grupo não está conectado ao WhatsApp. Reconecte e tente de novo. ${detalhe}`);
          throw new Error(`O WhatsApp recusou criar o grupo e também listar os grupos deste número. ${detalhe} Veja no celular se o grupo nasceu antes de tentar de novo.`);
        }
        const g = (Array.isArray(dados) ? dados : []).find((x: { subject?: unknown; creation?: unknown }) => x.subject === nomeGrupo && typeof x.creation === "number" && x.creation * 1000 >= desde) as { id?: unknown } | undefined;
        return typeof g?.id === "string" ? g.id : null;
      };
      const inicio = Date.now() - 60_000; // folga para relógios diferentes

      const tem = await Promise.all(participantes.map((n) => this.numeroTemWhatsapp(instancia, n).catch(() => true)));
      const pessoas = participantes.filter((_, i) => tem[i]);
      if (!pessoas.length) throw new Error(`O WhatsApp não reconhece ${participantes.length === 1 ? "este número" : "estes números"}: ${participantes.join(", ")}. Corrija em 👥 Quem entra (com DDD) e tente de novo.`);

      let id: string | null = null;
      let motivo = "";
      const r = await pedir(pessoas);
      if ("id" in r) id = r.id;
      else {
        motivo = r.motivo;
        id = await nasceu(inicio, motivo);
        // sem resposta clara (caiu ou demorou), não insiste: o grupo ainda pode nascer
        for (const p of pessoas.length > 1 && r.motivo.startsWith("erro 4") ? pessoas.slice(0, 4) : []) {
          if (id) break;
          const um = await pedir([p]);
          if ("id" in um) {
            id = um.id;
            for (const o of pessoas.filter((x) => x !== p)) await this.adicionarAoGrupo(instancia, id, [o]).catch((e) => console.error("[evolution] pôr no grupo", e instanceof Error ? e.message : e));
          } else id = await nasceu(inicio, um.motivo);
        }
      }
      if (!id)
        throw new Error(
          `O WhatsApp não criou o grupo (${motivo}). Dá para resolver assim: crie o grupo pelo celular, coloque nele o número da SYN e ligue em Clientes → Controle → Grupos → "Ligar um grupo que já existe".`,
        );
      if (descricao) {
        const jid = id;
        await chamar("POST", `/group/updateGroupDescription/${nome(instancia)}?groupJid=${encodeURIComponent(jid)}`, { groupJid: jid, description: descricao })
          .then(({ status, dados }) => status >= 400 && console.error("[evolution] descrição do grupo", status, motivoDe(dados)))
          .catch((e) => console.error("[evolution] descrição do grupo", e instanceof Error ? e.message : e));
      }
      return id;
    },

    /** O link de convite do grupo (para quem o WhatsApp não deixou colocar direto). */
    async conviteDoGrupo(instancia: string, grupoId: string): Promise<string | null> {
      const { status, dados } = await chamar("GET", `/group/inviteCode/${nome(instancia)}?groupJid=${encodeURIComponent(grupoId)}`);
      if (status >= 400) return null;
      const d = dados as { inviteUrl?: unknown; inviteCode?: unknown };
      return typeof d.inviteUrl === "string" ? d.inviteUrl : typeof d.inviteCode === "string" ? `https://chat.whatsapp.com/${d.inviteCode}` : null;
    },

    /** Torna estes números administradores do grupo (09/12/2026: o responsável do cliente). */
    async promoverAdmin(
      instancia: string,
      grupoId: string,
      numeros: string[],
    ): Promise<void> {
      const { status, dados } = await chamar(
        "POST",
        `/group/updateParticipant/${nome(instancia)}?groupJid=${encodeURIComponent(grupoId)}`,
        { action: "promote", participants: numeros },
      );
      if (status >= 400)
        throw new Error(
          `O WhatsApp não tornou o responsável administrador (erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}).`,
        );
    },

    /** Põe estes números num grupo que já existe (10/12/2026: quem foi cadastrado depois de criar o grupo). */
    async adicionarAoGrupo(
      instancia: string,
      grupoId: string,
      numeros: string[],
    ): Promise<void> {
      const { status, dados } = await chamar(
        "POST",
        `/group/updateParticipant/${nome(instancia)}?groupJid=${encodeURIComponent(grupoId)}`,
        { action: "add", participants: numeros },
      );
      if (status >= 400)
        throw new Error(
          `O WhatsApp não colocou a pessoa no grupo (erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}). Ela precisa ter o número da SYN salvo nos contatos, ou adicione pelo celular.`,
        );
    },

    /** Quem está no grupo (ids do WhatsApp, ex.: 5511…@s.whatsapp.net) — 10/12/2026, para apagar o grupo. */
    async participantesDoGrupo(instancia: string, grupoId: string): Promise<string[]> {
      const { status, dados } = await chamar("GET", `/group/participants/${nome(instancia)}?groupJid=${encodeURIComponent(grupoId)}`);
      if (status >= 400) throw new Error(`O WhatsApp não mostrou quem está no grupo (erro ${status}).`);
      const lista = (Array.isArray(dados.participants) ? dados.participants : []) as { id?: unknown }[];
      return lista.map((p) => p.id).filter((id): id is string => typeof id === "string");
    },

    /**
     * Quem está no grupo, com o telefone de verdade (23/12/2026, para marcar com @). O WhatsApp às vezes
     * usa um código interno ("…@lid") no lugar do número: a marcação tem de usar o endereço que está no grupo.
     */
    async pessoasDoGrupo(instancia: string, grupoId: string): Promise<PessoaDoGrupo[]> {
      const { status, dados } = await chamar("GET", `/group/participants/${nome(instancia)}?groupJid=${encodeURIComponent(grupoId)}`);
      if (status >= 400) throw new Error(`O WhatsApp não mostrou quem está no grupo (erro ${status}).`);
      return lerPessoasDoGrupo(dados.participants);
    },

    /** Tira estas pessoas do grupo (o número precisa ser administrador). */
    async removerDoGrupo(instancia: string, grupoId: string, participantes: string[]): Promise<void> {
      const { status, dados } = await chamar("POST", `/group/updateParticipant/${nome(instancia)}?groupJid=${encodeURIComponent(grupoId)}`, { action: "remove", participants: participantes });
      if (status >= 400) throw new Error(`O WhatsApp não tirou a pessoa do grupo (erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}).`);
    },

    /** Este número sai do grupo. */
    async sairDoGrupo(instancia: string, grupoId: string): Promise<void> {
      const { status, dados } = await chamar("DELETE", `/group/leaveGroup/${nome(instancia)}?groupJid=${encodeURIComponent(grupoId)}`);
      if (status >= 400) throw new Error(`O número não saiu do grupo (erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}).`);
    },

    /** Baixa a mídia de uma mensagem (áudio do contato) em base64. */
    async baixarMidia(
      instancia: string,
      chave: { id: string; remoteJid?: string; fromMe?: boolean },
      mensagem?: Record<string, unknown>,
    ): Promise<{ base64: string; mimetype: string } | null> {
      // 03/12/2026: tenta só com a chave e, se não vier, com a mensagem inteira (versões da Evolution diferem)
      const tentativas = [
        { message: { key: chave }, convertToMp4: false },
        ...(mensagem
          ? [
              {
                message: { key: chave, message: mensagem },
                convertToMp4: false,
              },
            ]
          : []),
      ];
      let ultimo = "";
      for (const corpo of tentativas) {
        const { status, dados } = await chamar(
          "POST",
          `/chat/getBase64FromMediaMessage/${nome(instancia)}`,
          corpo,
          30_000,
        );
        if (status < 400 && typeof dados.base64 === "string" && dados.base64) {
          return {
            base64: dados.base64,
            mimetype:
              typeof dados.mimetype === "string" ? dados.mimetype : "audio/ogg",
          };
        }
        ultimo = `erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}`;
      }
      throw new Error(`a Evolution não entregou o áudio (${ultimo})`);
    },

    /** Grupos de que este número participa (para ligar um grupo que já existe). */
    async listarGrupos(
      instancia: string,
    ): Promise<{ id: string; nome: string; membros: number | null }[]> {
      const { status, dados } = await chamar(
        "GET",
        `/group/fetchAllGroups/${nome(instancia)}?getParticipants=false`,
        undefined,
        8_000,
      );
      if (status >= 400)
        throw new Error(`O WhatsApp não listou os grupos (erro ${status}).`);
      const lista = (Array.isArray(dados) ? dados : []) as Record<
        string,
        unknown
      >[];
      return lista
        .filter(
          (g) => typeof g.id === "string" && (g.id as string).endsWith("@g.us"),
        )
        .map((g) => ({
          id: g.id as string,
          nome: typeof g.subject === "string" ? g.subject : "(sem nome)",
          membros: typeof g.size === "number" ? g.size : null,
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    },

    /** Endereço da foto de perfil de um contato (null = sem foto ou escondida pela privacidade). */
    async fotoDoContato(
      instancia: string,
      numero: string,
    ): Promise<string | null> {
      const { status, dados } = await chamar(
        "POST",
        `/chat/fetchProfilePictureUrl/${nome(instancia)}`,
        { number: numero },
      );
      if (status >= 400) return null;
      const url = dados.profilePictureUrl;
      return typeof url === "string" && url.startsWith("https://") ? url : null;
    },

    /**
     * Logout: pede à Evolution para tirar o aparelho do WhatsApp (some de "Dispositivos conectados"
     * no celular). Devolve o que ela respondeu, SEM esconder erro: 400 "not connected" quer dizer
     * que a sessão dela caiu por dentro e o logout NÃO chegou ao celular (bug de 23/11/2026).
     */
    async logout(
      instancia: string,
    ): Promise<{ ok: boolean; status: number; motivo: string }> {
      try {
        const { status, dados } = await chamar(
          "DELETE",
          `/instance/logout/${nome(instancia)}`,
        );
        return { ok: status < 300, status, motivo: motivoDe(dados) };
      } catch (e) {
        // 5xx / sem conexão: devolve como falha, com a frase segura
        return {
          ok: false,
          status: 0,
          motivo: e instanceof Error ? e.message : "sem resposta",
        };
      }
    },

    /**
     * Manda texto no WhatsApp. `atrasoMs` mostra "digitando…" para o contato antes de mandar
     * (regra de segurança contra bloqueio: nunca responder instantâneo). Devolve o id da mensagem.
     */
    /** Manda foto, áudio, vídeo ou documento por um link (03/12/2026, porta única de envio). */
    async enviarMidia(
      instancia: string,
      numero: string,
      m: {
        tipo: "image" | "audio" | "document" | "video";
        /** Link público ou, no lugar dele, o arquivo em base64 (18/12/2026). */
        url?: string;
        base64?: string;
        mimetype?: string;
        legenda?: string;
        nomeArquivo?: string;
      },
    ): Promise<string | null> {
      const { status, dados } = await chamar(
        "POST",
        `/message/sendMedia/${nome(instancia)}`,
        {
          number: numero,
          mediatype: m.tipo,
          media: m.base64 ?? m.url,
          ...(m.mimetype ? { mimetype: m.mimetype } : {}),
          ...(m.legenda ? { caption: m.legenda } : {}),
          ...(m.nomeArquivo ? { fileName: m.nomeArquivo } : {}),
        },
        30_000,
      );
      if (status >= 400)
        throw new Error(
          `A Evolution não mandou o arquivo (erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}).`,
        );
      const key = dados.key as { id?: unknown } | undefined;
      return typeof key?.id === "string" ? key.id : null;
    },

    async enviarTexto(
      instancia: string,
      numero: string,
      texto: string,
      atrasoMs = 1500,
      /** Endereços do WhatsApp a marcar; o texto precisa ter o "@código" de cada um (23/12/2026). */
      marcados: string[] = [],
    ): Promise<string | null> {
      // "digitando" refeito em 14/12/2026: ver o bloco "DIGITANDO… REFEITO" acima
      const comDigitando = atrasoMs > 0;
      const t0 = Date.now();
      const online = comDigitando ? await ficarOnline(instancia) : undefined;
      let lid: string | undefined;
      const registro = (status: number | null, erro: string | null, dados?: Record<string, unknown>) =>
        comDigitando &&
        anotarDigitando({
          quando: new Date().toISOString(),
          tipo: "texto",
          pediuMs: atrasoMs,
          demorouMs: Date.now() - t0,
          status,
          erro,
          enviadoPara: formatoDoEndereco(numero),
          evolutionMandouPara: dados ? formatoDoEndereco((dados.key as { remoteJid?: unknown } | undefined)?.remoteJid) : null,
          online,
          lid,
        });
      try {
        // o "digitando" segura a resposta da Evolution: o tempo limite acompanha
        const [{ status, dados }, noLid] = await Promise.all([
          chamar(
            "POST",
            `/message/sendText/${nome(instancia)}`,
            { number: numero, text: texto, delay: atrasoMs, ...(marcados.length ? { mentioned: marcados } : {}) },
            atrasoMs + 15_000,
          ).catch((e: unknown) => {
            registro(null, e instanceof Error ? e.message : String(e));
            throw e;
          }),
          comDigitando ? digitarNoLid(instancia, numero, atrasoMs) : Promise.resolve(undefined),
        ]);
        lid = noLid;
        registro(status, status >= 400 ? motivoDe(dados) || `erro ${status}` : null, dados);
        if (status >= 400)
          throw new Error(
            `A Evolution não mandou a mensagem (erro ${status}${motivoDe(dados) ? `: ${motivoDe(dados)}` : ""}).`,
          );
        const key = dados.key as { id?: unknown } | undefined;
        return typeof key?.id === "string" ? key.id : null;
      } finally {
        if (comDigitando) soltarOnline(instancia);
      }
    },

    /**
     * Só o "digitando…", sem mandar nada (enquanto a IA pensa a resposta, o contato já vê alguém
     * digitando). Digita `ms` e para (a Evolution manda "paused" sozinha no fim). Refeito em 14/12/2026.
     */
    async digitando(instancia: string, numero: string, ms: number): Promise<void> {
      const t0 = Date.now();
      const online = await ficarOnline(instancia);
      try {
        const [r, lid] = await Promise.all([
          chamar(
            "POST",
            `/chat/sendPresence/${nome(instancia)}`,
            { number: numero, presence: "composing", delay: ms },
            ms + 15_000,
          ).catch((e: unknown) => ({ status: null as number | null, dados: {} as Record<string, unknown>, falha: e instanceof Error ? e.message : String(e) })),
          digitarNoLid(instancia, numero, ms),
        ]);
        const falha = "falha" in r ? r.falha : null;
        const erro = falha ?? (r.status !== null && r.status >= 400 ? motivoDe(r.dados) || `erro ${r.status}` : null);
        anotarDigitando({
          quando: new Date().toISOString(),
          tipo: "so-digitando",
          pediuMs: ms,
          demorouMs: Date.now() - t0,
          status: r.status,
          erro,
          enviadoPara: formatoDoEndereco(numero),
          evolutionMandouPara: null,
          online,
          lid,
        });
        if (erro) throw new Error(`A Evolution não mostrou o digitando (${erro}).`);
      } finally {
        soltarOnline(instancia);
      }
    },

    /** Reabre a sessão salva (para dar para fazer o logout de verdade). Não gera QR com número. */
    async reabrir(instancia: string): Promise<void> {
      await chamar("GET", `/instance/connect/${nome(instancia)}`).catch(
        () => undefined,
      );
    },

    /**
     * Reinicia a sessão na Evolution (destrava quando ela fica dizendo "conectado" depois que o
     * aparelho já saiu do celular: ao reiniciar, ela percebe e passa para "close"). v2 = POST.
     */
    async reiniciar(instancia: string): Promise<boolean> {
      try {
        let { status } = await chamar(
          "POST",
          `/instance/restart/${nome(instancia)}`,
        );
        if (status === 404 || status === 405)
          ({ status } = await chamar(
            "PUT",
            `/instance/restart/${nome(instancia)}`,
          ));
        return status < 300;
      } catch {
        return false;
      }
    },

    /** Fecha a conexão sem se importar com o resultado (usado antes de gerar um QR novo). */
    async desconectar(instancia: string): Promise<void> {
      await chamar("DELETE", `/instance/logout/${nome(instancia)}`).catch(
        () => undefined,
      );
    },

    /**
     * Faz a instância ENTREGAR as mensagens de grupo (22/12/2026: toda instância nasce com "ignorar
     * grupos", e o grupo Anotar reservas nunca chegava ao painel). Vale na hora, sem reconectar. A
     * Evolution troca TODAS as opções de uma vez, então lê as atuais e muda só esta. Quem descarta os
     * grupos que não são do painel é a entrada (whatsapp-entrada.ts). Devolve true se precisou ligar.
     */
    async ouvirGrupos(instancia: string): Promise<boolean> {
      const { status, dados } = await chamar("GET", `/settings/find/${nome(instancia)}`);
      if (status >= 400) throw new Error(`A Evolution não mostrou as opções do número (erro ${status}).`);
      const s = (dados ?? {}) as Record<string, unknown>;
      if (s.groupsIgnore === false) return false;
      const texto = (v: unknown) => (typeof v === "string" && v ? v : undefined);
      const r = await chamar("POST", `/settings/set/${nome(instancia)}`, {
        rejectCall: s.rejectCall === true,
        msgCall: texto(s.msgCall),
        groupsIgnore: false,
        alwaysOnline: s.alwaysOnline === true,
        readMessages: s.readMessages === true,
        readStatus: s.readStatus === true,
        syncFullHistory: s.syncFullHistory === true,
        wavoipToken: texto(s.wavoipToken),
      });
      if (r.status >= 400) throw new Error(`A Evolution não ligou as mensagens de grupo (erro ${r.status}).`);
      return true;
    },

    /** Para onde a instância manda as mensagens (null = sem webhook ou instância inexistente). */
    async webhook(instancia: string): Promise<WebhookEvolution | null> {
      const { status, dados } = await chamar(
        "GET",
        `/webhook/find/${nome(instancia)}`,
      );
      if (status >= 400 || !dados || typeof dados.url !== "string") return null;
      return {
        ativo: dados.enabled === true,
        url: dados.url,
        eventos: Array.isArray(dados.events) ? dados.events.map(String) : [],
      };
    },

    /** Aponta o webhook da instância para o motor do n8n, só com MESSAGES_UPSERT. */
    async definirWebhook(instancia: string, url: string): Promise<void> {
      const { status } = await chamar(
        "POST",
        `/webhook/set/${nome(instancia)}`,
        {
          webhook: {
            enabled: true,
            url,
            byEvents: false,
            base64: false,
            events: ["MESSAGES_UPSERT"],
          },
        },
      );
      if (status === 404)
        throw new Error("A instância não existe na Evolution.");
      if (status >= 400)
        throw new Error(`A Evolution recusou o webhook (erro ${status}).`);
    },

    /** Apaga a instância. false = ela já não existia (conta como feito). */
    async apagar(instancia: string): Promise<boolean> {
      const { status } = await chamar(
        "DELETE",
        `/instance/delete/${nome(instancia)}`,
      );
      if (status === 404) return false;
      if (status >= 400)
        throw new Error(
          `A Evolution recusou apagar a instância (erro ${status}).`,
        );
      return true;
    },
  };
}

/** Mensagem de erro da Evolution (vem em formatos diferentes conforme a versão). */
function motivoDe(dados: Record<string, unknown>): string {
  const r = dados.response as { message?: unknown } | undefined;
  const m = r?.message ?? dados.message ?? dados.error;
  const texto = Array.isArray(m)
    ? m.map(String).join("; ")
    : typeof m === "string"
      ? m
      : "";
  return texto.slice(0, 200);
}

export type WebhookEvolution = {
  ativo: boolean;
  url: string;
  eventos: string[];
};

/** O webhook já manda as mensagens para o motor? */
export const webhookNoMotor = (w: WebhookEvolution | null, motor: string) =>
  !!w && w.ativo && w.url === motor && w.eventos.includes("MESSAGES_UPSERT");

export type PerfilWhatsapp = {
  nome: string | null;
  numero: string | null;
  fotoUrl: string | null;
};

export type Evolution = ReturnType<typeof criarEvolution>;

/** Evolution com as chaves de Configurações → APIs (ou do servidor). */
export async function evolution(): Promise<Evolution> {
  const { db } = await import("@/db");
  const { lerChave } = await import("./chaves");
  const banco = await db();
  const { destinoDoWebhook } = await import("../whatsapp-entrada");
  const [url, apiKey, webhookUrl] = await Promise.all([
    lerChave(banco, "EVOLUTION_URL"),
    lerChave(banco, "EVOLUTION_API_KEY"),
    destinoDoWebhook(banco),
  ]);
  if (!url || !apiKey) {
    throw new Error(
      "A Evolution ainda não foi configurada. Cadastre o endereço e a chave em Configurações → APIs.",
    );
  }
  return criarEvolution({ url, apiKey, webhookUrl: webhookUrl || undefined });
}

export type PessoaDoGrupo = { id: string; telefone: string | null };
/** Lê a lista de participantes: o número pode vir no próprio id ou ao lado, quando o id é "…@lid". */
export function lerPessoasDoGrupo(lista: unknown): PessoaDoGrupo[] {
  return (Array.isArray(lista) ? (lista as Record<string, unknown>[]) : []).flatMap((p) => {
    if (typeof p?.id !== "string") return [];
    const numero = [p.id, p.phoneNumber, p.jid].find((x): x is string => typeof x === "string" && /^\d+(:\d+)?@s\.whatsapp\.net$/.test(x));
    return [{ id: p.id, telefone: numero ? numero.split(/[@:]/)[0] : null }];
  });
}
