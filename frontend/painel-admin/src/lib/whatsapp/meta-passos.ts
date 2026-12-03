import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp, preferencias } from "@/db/schema";
import { registrarAuditoria } from "../auditoria";
import { avisarTelaMudou } from "../ao-vivo";
import { configMeta, criarMeta } from "../integracoes/meta";
import { lerSituacaoWebhookMeta } from "../meta-webhook";
import { listarModelos, MODELOS_PRONTOS } from "./meta-modelos";

/**
 * ASSISTENTE "SEM ABRIR A META" (03/12/2026, etapa 7 da API oficial).
 * Tudo o que dá, o painel faz pela API. O que SÓ a Meta faz (pagamento, verificação da empresa, gerar o
 * token, mostrar o App Secret) vira um passo curto: abrir o link → copiar/fazer uma coisa → voltar e
 * colar/confirmar. Cada passo é conferido sozinho quando dá; quando a Meta não deixa conferir, fica
 * um "Já fiz" que guarda quem confirmou e quando.
 */
export const BUSINESS_ID = "2111995446094582";
const CHAVE = "meta.passos.confirmados";

export type EstadoPasso = "ok" | "falta" | "conferir";
export type IdPasso =
  | "segredo"
  | "token"
  | "webhook"
  | "pagamento"
  | "verificacao"
  | "modelos"
  | "numeros"
  | "teste";
export type Passo = {
  id: IdPasso;
  titulo: string;
  estado: EstadoPasso;
  /** O que o painel viu (ou por que não deu para ver). */
  situacao: string;
  /** O passo a passo curto (só quando falta algo). */
  passos: string[];
  link?: { href: string; texto: string };
  /** Onde colar / o que apertar no painel. */
  noPainel?:
    | "colar-segredo"
    | "colar-token"
    | "ligar-tudo"
    | "criar-modelos"
    | "ver-clientes";
  /** Dá para marcar "Já fiz" (a Meta não deixa o painel conferir sozinho). */
  confirmavel?: boolean;
  confirmadoEm?: string;
};

type Confirmados = Partial<Record<IdPasso, { em: string; por: string | null }>>;

async function lerConfirmados(db: Db): Promise<Confirmados> {
  const [p] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, CHAVE));
  return (p?.valor as Confirmados | undefined) ?? {};
}

export async function confirmarPasso(
  db: Db,
  adminId: string | null,
  id: IdPasso,
  feito: boolean,
) {
  const c = await lerConfirmados(db);
  if (feito) c[id] = { em: new Date().toISOString(), por: adminId };
  else delete c[id];
  await db
    .insert(preferencias)
    .values({ chave: CHAVE, valor: c })
    .onConflictDoUpdate({
      target: preferencias.chave,
      set: { valor: c, atualizadoEm: new Date() },
    });
  await registrarAuditoria(db, {
    adminId,
    acao: "meta.passo.confirmar",
    alvo: id,
    depois: { feito },
    sucesso: true,
  });
  avisarTelaMudou();
}

const msg = (e: unknown) =>
  (e instanceof Error ? e.message : "erro").slice(0, 200);

/** Confere tudo e devolve a lista de passos, na ordem em que se faz. */
export async function conferirPassos(db: Db): Promise<Passo[]> {
  const c = await configMeta(db);
  const conf = await lerConfirmados(db);
  const meta = c.token
    ? criarMeta({
        token: c.token,
        appSecret: c.appSecret,
        versao: c.versao,
        timeoutMs: 15_000,
      })
    : null;
  const passos: Passo[] = [];

  // 1 — App Secret
  {
    let estado: EstadoPasso = "falta";
    let situacao = "O App Secret ainda não foi colado no painel.";
    if (c.appSecret) {
      try {
        await criarMeta({ token: "", versao: c.versao, timeoutMs: 15_000 }).app(
          c.appId,
          c.appSecret,
        );
        estado = "ok";
        situacao = "App Secret certo: a Meta reconheceu o app SYN IA.";
      } catch (e) {
        situacao = `A Meta não aceitou o App Secret: ${msg(e)}`;
      }
    }
    passos.push({
      id: "segredo",
      titulo: "Senha do app (App Secret)",
      estado,
      situacao,
      passos: [
        "Abra o link e entre com a conta do Facebook da SYN.",
        'Em "Chave secreta do app", clique em "Mostrar" e copie.',
        'Volte aqui e cole em Configurações → APIs → "App Secret".',
      ],
      link: {
        href: `https://developers.facebook.com/apps/${c.appId}/settings/basic/`,
        texto: "Abrir as configurações do app",
      },
      noPainel: "colar-segredo",
    });
  }

  // 2 — token permanente
  {
    let estado: EstadoPasso = "falta";
    let situacao = "O token da Meta ainda não foi colado no painel.";
    if (c.token && c.appSecret) {
      try {
        const t = await criarMeta({
          token: c.token,
          versao: c.versao,
          timeoutMs: 15_000,
        }).infoDoToken(c.appId, c.appSecret);
        if (!t.is_valid)
          situacao = "O token colado não vale mais (venceu ou foi apagado).";
        else if (t.expires_at && t.expires_at > 0)
          situacao = `O token é temporário: vence em ${new Date(t.expires_at * 1000).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}. Troque por um que nunca vence.`;
        else {
          estado = "ok";
          situacao = "Token permanente (nunca vence) e válido.";
        }
      } catch (e) {
        estado = "conferir";
        situacao = `Não deu para conferir o token: ${msg(e)}`;
      }
    } else if (c.token) {
      estado = "conferir";
      situacao =
        "Há um token, mas sem o App Secret o painel não consegue ver se ele vence.";
    }
    passos.push({
      id: "token",
      titulo: "Chave de acesso que nunca vence (token)",
      estado,
      situacao,
      passos: [
        'Abra o link: é a lista de "Usuários do sistema" da SYN.',
        'Clique no usuário do sistema (ou em "Adicionar", tipo Administrador) e depois em "Gerar novo token".',
        'Escolha o app "SYN IA", validade "Nunca", e marque whatsapp_business_management e whatsapp_business_messaging.',
        'Copie o token, volte aqui e cole em Configurações → APIs → "Token de acesso".',
      ],
      link: {
        href: `https://business.facebook.com/latest/settings/system_users?business_id=${BUSINESS_ID}`,
        texto: "Abrir os usuários do sistema",
      },
      noPainel: "colar-token",
    });
  }

  // 3 — webhook e conta ligados (o painel faz sozinho)
  {
    const s = await lerSituacaoWebhookMeta(db);
    let ligado = false;
    if (meta)
      ligado = (await meta.appsAssinados(c.wabaId).catch(() => [])).some(
        (a) => a.id === c.appId,
      );
    const estado: EstadoPasso =
      ligado && (s.verificadoEm || s.ultimaEm) ? "ok" : "falta";
    passos.push({
      id: "webhook",
      titulo: "Receber as mensagens no painel (webhook)",
      estado,
      situacao:
        estado === "ok"
          ? `Ligado. ${s.ultimaEm ? `Último aviso da Meta: ${new Date(s.ultimaEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}.` : "A Meta já conferiu o endereço."}`
          : "Ainda não ligado. É um clique: o painel configura tudo na Meta sozinho.",
      passos: [
        'Aperte "Ligar tudo automaticamente" (precisa do App Secret e do token colados antes).',
      ],
      noPainel: "ligar-tudo",
    });
  }

  // 4 — forma de pagamento (a Meta cobra os modelos)
  {
    let estado: EstadoPasso = conf.pagamento ? "ok" : "conferir";
    let situacao = conf.pagamento
      ? "Confirmado no painel."
      : "O painel não conseguiu ver se há cartão na conta.";
    if (meta) {
      try {
        const id = await meta.campo<string>(c.wabaId, "primary_funding_id");
        if (id) {
          estado = "ok";
          situacao = "Há uma forma de pagamento na conta do WhatsApp.";
        } else if (!conf.pagamento) {
          estado = "falta";
          situacao =
            "A conta do WhatsApp ainda não tem forma de pagamento: os modelos (lembrete, retomar) não saem.";
        }
      } catch {
        // a Meta não deixou ler: fica o "Já fiz"
      }
    }
    passos.push({
      id: "pagamento",
      titulo: "Cartão para a Meta cobrar",
      estado,
      situacao,
      passos: [
        "Abra o link (Central de cobrança da SYN).",
        'Clique em "Adicionar forma de pagamento", escolha cartão e salve.',
        'Volte aqui e aperte "Já fiz".',
      ],
      link: {
        href: `https://business.facebook.com/billing_hub/accounts?business_id=${BUSINESS_ID}`,
        texto: "Abrir a cobrança",
      },
      confirmavel: true,
      confirmadoEm: conf.pagamento?.em,
    });
  }

  // 5 — verificação da empresa (libera limites maiores e o nome nos números)
  {
    let estado: EstadoPasso = conf.verificacao ? "ok" : "conferir";
    let situacao = conf.verificacao
      ? "Confirmado no painel."
      : "O painel não conseguiu ver a verificação da empresa.";
    if (meta) {
      try {
        const v = await meta.campo<string>(BUSINESS_ID, "verification_status");
        if (v === "verified") {
          estado = "ok";
          situacao = "Empresa verificada pela Meta.";
        } else if (v) {
          estado = conf.verificacao ? "ok" : "falta";
          situacao =
            v === "pending_submission" || v === "not_verified"
              ? "A empresa ainda não foi verificada."
              : `Verificação: ${v} (em análise ou com pendência).`;
        }
      } catch {
        // sem permissão para ler: fica o "Já fiz"
      }
    }
    passos.push({
      id: "verificacao",
      titulo: "Verificação da empresa (CNPJ)",
      estado,
      situacao,
      passos: [
        "Abra o link (Central de segurança da SYN).",
        'Clique em "Iniciar verificação" e preencha com o CNPJ, o endereço e o site da SYN.',
        "Escolha receber o código por e-mail ou telefone e digite o código. A Meta responde em 1 a 3 dias.",
        'Volte aqui e aperte "Já fiz".',
      ],
      link: {
        href: `https://business.facebook.com/settings/security?business_id=${BUSINESS_ID}`,
        texto: "Abrir a verificação",
      },
      confirmavel: true,
      confirmadoEm: conf.verificacao?.em,
    });
  }

  // 6 — modelos prontos aprovados
  {
    let estado: EstadoPasso = "falta";
    let situacao = "Sem o token não dá para ver os modelos.";
    if (meta) {
      try {
        const lista = await listarModelos(db, true);
        const st = MODELOS_PRONTOS.map(
          (m) => lista.find((x) => x.nome === m.nome)?.status ?? "NAO_CRIADO",
        );
        if (st.every((s) => s === "APPROVED")) {
          estado = "ok";
          situacao = "Os modelos prontos da SYN estão aprovados.";
        } else if (st.includes("NAO_CRIADO"))
          situacao = "Ainda faltam criar modelos prontos da SYN (um clique).";
        else if (st.includes("REJECTED"))
          situacao =
            "Um modelo pronto foi recusado: veja o motivo em Modelos do WhatsApp.";
        else {
          estado = "conferir";
          situacao =
            "Os modelos estão em análise na Meta (de minutos a 1 dia).";
        }
      } catch (e) {
        situacao = `Não deu para ler os modelos: ${msg(e)}`;
      }
    }
    passos.push({
      id: "modelos",
      titulo: "Modelos para mandar depois de 24 horas",
      estado,
      situacao,
      passos: [
        'Aperte "Criar os modelos prontos". A Meta aprova sozinha, em geral em minutos.',
      ],
      noPainel: "criar-modelos",
    });
  }

  // 7 — números dos clientes (nome aprovado e ativos)
  {
    const lista = await db
      .select({
        nome: clinicas.nome,
        pnid: clinicaWhatsapp.metaPhoneNumberId,
        status: clinicaWhatsapp.metaStatus,
      })
      .from(clinicaWhatsapp)
      .innerJoin(clinicas, eq(clinicas.id, clinicaWhatsapp.clinicaId))
      .where(eq(clinicaWhatsapp.conexao, "meta"));
    const pendentes: string[] = [];
    for (const n of lista) {
      if (!n.pnid) {
        pendentes.push(`${n.nome}: sem número`);
        continue;
      }
      if (n.status !== "CONNECTED")
        pendentes.push(`${n.nome}: número ainda não ativado`);
      if (meta) {
        const ns = await meta
          .numero(n.pnid)
          .then((x) => x.name_status)
          .catch(() => undefined);
        if (ns && ns !== "APPROVED" && ns !== "AVAILABLE_WITHOUT_REVIEW")
          pendentes.push(
            `${n.nome}: nome de exibição ${ns === "PENDING_REVIEW" ? "em análise" : ns === "DECLINED" ? "recusado" : ns}`,
          );
      }
    }
    passos.push({
      id: "numeros",
      titulo: "Números dos clientes",
      estado:
        lista.length === 0 ? "conferir" : pendentes.length ? "falta" : "ok",
      situacao:
        lista.length === 0
          ? "Nenhum cliente na API oficial ainda."
          : pendentes.length
            ? pendentes.join(" · ")
            : `${lista.length} ${lista.length === 1 ? "número ativo" : "números ativos"}, com nome aprovado.`,
      passos: [
        'Na aba WhatsApp do cliente, escolha "API oficial (Meta)" e cadastre o número.',
        "O código chega por SMS no celular da clínica: vocês ou a própria clínica (no painel dela) digitam o código.",
      ],
      noPainel: "ver-clientes",
    });
  }
  // 8 — teste de verdade no celular (etapa 8): o roteiro; quem testou aperta "Já fiz"
  passos.push({
    id: "teste",
    titulo: "Teste no celular com o número de teste da Meta",
    estado: conf.teste ? "ok" : "conferir",
    situacao: conf.teste
      ? "Teste feito e confirmado."
      : "Falta testar no celular. O número de teste é +1 555 159 4932 (só manda para até 5 celulares cadastrados como destinatários de teste).",
    passos: [
      'Abra o link e, em "Para", cadastre o seu celular como destinatário de teste (a Meta manda um código pelo WhatsApp; digite lá).',
      'Crie um cliente de teste, escolha "API oficial (Meta)" na aba WhatsApp, aperte "Já tenho o número" e cole o Phone Number ID 1479077198622938.',
      'Na mesma aba, em "Testar o envio", mande para o seu celular: deve chegar o "Hello World".',
      'Responda pelo celular: a mensagem aparece em Conversas e a IA responde em segundos, com "digitando…".',
      "Nas Conversas, a resposta da IA ganha ✓✓ e depois ✓✓ azul quando você lê.",
      'Tudo certo? Aperte "Já fiz".',
    ],
    link: {
      href: `https://developers.facebook.com/apps/${c.appId}/whatsapp-business/wa-dev-console/`,
      texto: "Abrir o número de teste",
    },
    noPainel: "ver-clientes",
    confirmavel: true,
    confirmadoEm: conf.teste?.em,
  });
  return passos;
}
