import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { integracoes } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { cifrar, decifrar } from "@/lib/seguranca/cripto";

/** As chaves que dá para configurar pela tela (Configurações → APIs). */
export const CHAVES = [
  {
    nome: "EVOLUTION_URL",
    grupo: "WhatsApp (Evolution)",
    rotulo: "Endereço da Evolution",
    secreta: false,
    exemplo: "https://evolution.syngroup.online",
  },
  {
    nome: "EVOLUTION_API_KEY",
    grupo: "WhatsApp (Evolution)",
    rotulo: "Chave global da Evolution",
    secreta: true,
    exemplo: "",
    onde: "https://painel.syngroup.online/projects/agenciadeia/app/evolution-api/environment",
    passo:
      "No Easypanel, serviço evolution-api → Environment: copie o valor de AUTHENTICATION_API_KEY.",
  },
  {
    nome: "N8N_WEBHOOK_WHATSAPP",
    grupo: "WhatsApp (Evolution)",
    rotulo: "Webhook do n8n para mensagens",
    secreta: false,
    exemplo: "https://webhook.syngroup.online/webhook/...",
    onde: "https://n8n.syngroup.online",
    passo:
      "No n8n, abra o fluxo do WhatsApp, clique no nó Webhook e copie a Production URL.",
  },
  // WhatsApp oficial (Meta Cloud API, 03/12/2026). App ID, WABA e versão não são segredo (têm padrão no código: integracoes/meta.ts).
  {
    nome: "META_APP_ID",
    grupo: "WhatsApp oficial (Meta)",
    rotulo: "App ID",
    secreta: false,
    exemplo: "1454851399613175 (padrão: app SYN IA)",
    onde: "https://developers.facebook.com/apps/1454851399613175/settings/basic/",
    passo:
      "developers.facebook.com → app SYN IA → Configurações do app → Básico: copie o ID do aplicativo.",
  },
  {
    nome: "META_APP_SECRET",
    grupo: "WhatsApp oficial (Meta)",
    rotulo: "App Secret (chave secreta do app)",
    secreta: true,
    exemplo: "",
    onde: "https://developers.facebook.com/apps/1454851399613175/settings/basic/",
    passo:
      "Na mesma tela (Configurações do app → Básico), em Chave secreta do aplicativo clique em Mostrar e copie.",
  },
  {
    nome: "META_TOKEN",
    grupo: "WhatsApp oficial (Meta)",
    rotulo: "Token de acesso permanente (usuário do sistema)",
    secreta: true,
    exemplo: "EAA...",
    onde: "https://business.facebook.com/settings/system-users",
    passo:
      "business.facebook.com → Configurações → Usuários do sistema → (admin) → Gerar token: app SYN IA, permissões whatsapp_business_messaging e whatsapp_business_management, validade Nunca.",
  },
  {
    nome: "META_WABA_ID",
    grupo: "WhatsApp oficial (Meta)",
    rotulo: "ID da conta do WhatsApp Business (WABA)",
    secreta: false,
    exemplo: "1416100513932277 (padrão)",
    onde: "https://business.facebook.com/wa/manage/home/",
    passo:
      "WhatsApp Manager → Visão geral da conta: copie o ID da conta do WhatsApp Business.",
  },
  {
    nome: "META_VERIFY_TOKEN",
    grupo: "WhatsApp oficial (Meta)",
    rotulo: "Verify token do webhook",
    secreta: true,
    exemplo: "Clique em Gerar",
    onde: "https://developers.facebook.com/apps/1454851399613175/whatsapp-business/wa-settings/",
    passo:
      "Não precisa mexer: o botão “Ligar tudo automaticamente” (no quadro Webhook, abaixo) cria e usa sozinho. Para trocar, use “Gerar um novo” e clique em Ligar tudo de novo.",
  },
  {
    nome: "META_GRAPH_VERSAO",
    grupo: "WhatsApp oficial (Meta)",
    rotulo: "Versão da Graph API",
    secreta: false,
    exemplo: "v25.0 (padrão)",
  },
  {
    nome: "TELEGRAM_BOT_TOKEN",
    grupo: "Telegram",
    rotulo: "Token do bot",
    secreta: true,
    exemplo: "123456:ABC...",
    onde: "https://t.me/BotFather",
    passo:
      "No Telegram, fale com o BotFather: /mybots → escolha o bot → API Token.",
  },
  {
    nome: "ANTHROPIC_API_KEY",
    grupo: "IA",
    rotulo: "Chave da Anthropic (Claude)",
    secreta: true,
    exemplo: "sk-ant-...",
    onde: "https://console.anthropic.com/settings/keys",
    passo:
      "Clique em Create Key, dê um nome (ex.: SYN) e copie a chave. Ela só aparece uma vez.",
  },
  {
    nome: "OPENAI_API_KEY",
    grupo: "IA",
    rotulo: "Chave da OpenAI (GPT)",
    secreta: true,
    exemplo: "sk-...",
    onde: "https://platform.openai.com/api-keys",
    passo:
      "Clique em Create new secret key e copie a chave. Ela só aparece uma vez.",
  },
  {
    nome: "GOOGLE_CLIENT_ID",
    grupo: "Google (Agenda e Meet)",
    rotulo: "ID do cliente OAuth",
    secreta: false,
    exemplo: "123456-abc.apps.googleusercontent.com",
    onde: "https://console.cloud.google.com/apis/credentials",
    passo:
      "No Google Cloud (projeto SYN Central), Credenciais → o ID do cliente OAuth (Aplicativo da Web) → copie o ID do cliente.",
  },
  {
    nome: "GOOGLE_CLIENT_SECRET",
    grupo: "Google (Agenda e Meet)",
    rotulo: "Chave secreta do cliente OAuth",
    secreta: true,
    exemplo: "GOCSPX-...",
    onde: "https://console.cloud.google.com/apis/credentials",
    passo:
      "Na mesma tela do ID do cliente, copie a Chave secreta do cliente (ou crie uma nova em Adicionar chave secreta).",
  },
  {
    nome: "N8N_URL",
    grupo: "n8n",
    rotulo: "Endereço do n8n",
    secreta: false,
    exemplo: "https://n8n.syngroup.online",
  },
  {
    nome: "N8N_API_KEY",
    grupo: "n8n",
    rotulo: "Chave da API do n8n",
    secreta: true,
    exemplo: "",
    onde: "https://n8n.syngroup.online/settings/api",
    passo:
      "Clique em Create an API key, dê um nome (ex.: SYN Central) e copie.",
  },
  {
    nome: "EASYPANEL_URL",
    grupo: "Easypanel (servidor)",
    rotulo: "Endereço do Easypanel",
    secreta: false,
    exemplo: "https://painel.syngroup.online",
  },
  {
    nome: "EASYPANEL_API_TOKEN",
    grupo: "Easypanel (servidor)",
    rotulo: "Chave da API do Easypanel",
    secreta: true,
    exemplo: "Cole aqui a API Key do Easypanel",
    onde: "https://painel.syngroup.online/settings",
    passo: "Em Settings → Users, clique em Generate API Key e copie o código.",
  },
] as const;

export type NomeChave = (typeof CHAVES)[number]["nome"];
const nomes = new Set<string>(CHAVES.map((c) => c.nome));

/** Valor da chave: o que foi salvo na tela vale mais que a variável de ambiente do servidor. */
export async function lerChave(
  db: Db,
  nome: NomeChave,
): Promise<string | undefined> {
  const [l] = await db
    .select()
    .from(integracoes)
    .where(eq(integracoes.nome, nome));
  if (l) return decifrar(l.valorCifrado);
  const doServidor = process.env[nome];
  return doServidor ? doServidor : undefined;
}

/** Salva (cifrada). Valor vazio apaga e volta a valer a variável do servidor. */
export async function salvarChave(
  db: Db,
  adminId: string | null,
  nome: string,
  valor: string,
): Promise<void> {
  if (!nomes.has(nome)) throw new Error("Chave desconhecida.");
  const v = valor.trim();
  const def = CHAVES.find((c) => c.nome === nome)!;
  if (
    v &&
    !def.secreta &&
    /URL|WEBHOOK/.test(nome) &&
    !/^https?:\/\/\S+$/.test(v)
  ) {
    throw new Error(`${def.rotulo}: use um endereço começando com https://`);
  }
  if (v.length > 2000) throw new Error("Valor grande demais.");
  // Meta (03/12/2026): IDs só com números; versão no formato v25.0
  if (
    v &&
    (nome === "META_APP_ID" || nome === "META_WABA_ID") &&
    !/^\d{5,30}$/.test(v)
  )
    throw new Error(`${def.rotulo}: só números.`);
  if (v && nome === "META_GRAPH_VERSAO" && !/^v\d{1,3}\.\d$/.test(v))
    throw new Error("Versão da Graph API: use o formato v25.0.");
  if (v && nome === "META_VERIFY_TOKEN" && v.length < 20)
    throw new Error("Verify token curto demais: use o botão Gerar.");
  if (!v) {
    await db.delete(integracoes).where(eq(integracoes.nome, nome));
  } else {
    await db
      .insert(integracoes)
      .values({ nome, valorCifrado: cifrar(v), atualizadoPor: adminId })
      .onConflictDoUpdate({
        target: integracoes.nome,
        set: {
          valorCifrado: cifrar(v),
          atualizadoPor: adminId,
          atualizadoEm: new Date(),
        },
      });
  }
  // nunca gravar o valor na auditoria
  await registrarAuditoria(db, {
    adminId,
    acao: v ? "api.salvar" : "api.remover",
    alvo: nome,
    sucesso: true,
  });
}

/** O que a tela pode mostrar: segredo só com o final (••••1234). */
export async function resumoChaves(db: Db) {
  const salvas = await db.select().from(integracoes);
  return CHAVES.map((c) => {
    const l = salvas.find((s) => s.nome === c.nome);
    const valor = l ? decifrar(l.valorCifrado) : process.env[c.nome] || "";
    const visivel = !valor ? "" : c.secreta ? `••••${valor.slice(-4)}` : valor;
    return {
      ...c,
      origem: l ? ("painel" as const) : valor ? ("servidor" as const) : null,
      visivel,
      atualizadoEm: l?.atualizadoEm ?? null,
    };
  });
}
