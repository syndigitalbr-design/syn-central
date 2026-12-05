import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaWhatsapp } from "@/db/schema";
import { cifrar, decifrar } from "../seguranca/cripto";
import { registrarAuditoria } from "../auditoria";
import { avisarTelaMudou } from "../ao-vivo";
import { configMeta, criarMeta, type Meta } from "../integracoes/meta";

/**
 * API OFICIAL POR CLIENTE (03/12/2026, etapa 4). Tudo o que antes exigia abrir a Meta, feito pelo
 * painel (pedido do Matheus: "abrir 0 vezes a Meta"):
 * - escolher Evolution ou Meta;
 * - conferir um número que já existe (Phone Number ID) e guardar número exibido, nome, qualidade e limite;
 * - cadastrar um número NOVO na conta da SYN e ativar com o código do SMS (ou ligação) digitado no painel;
 * - perfil da empresa (descrição, endereço, e-mail, site, categoria);
 * - testar o envio (modelo hello_world).
 * Segredos (token próprio do cliente, PIN de duas etapas) ficam cifrados; nunca vão para a tela nem log.
 */
export type ConexaoTipo = "evolution" | "meta";

export async function metaDoCliente(
  db: Db,
  clinicaId: string,
): Promise<{ meta: Meta; wabaId: string; pnid: string | null }> {
  const [w] = await db
    .select()
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  const c = await configMeta(db);
  const token =
    (w?.metaTokenCifrado && decifrar(w.metaTokenCifrado)) || c.token;
  if (!token)
    throw new Error(
      "Falta o token da Meta em Configurações → APIs → WhatsApp oficial (Meta).",
    );
  return {
    meta: criarMeta({
      token,
      appSecret: c.appSecret,
      versao: c.versao,
      timeoutMs: 20_000,
    }),
    wabaId: w?.metaWabaId || c.wabaId,
    pnid: w?.metaPhoneNumberId ?? null,
  };
}

async function ehDaMeta(db: Db, clinicaId: string) {
  const [w] = await db
    .select({ conexao: clinicaWhatsapp.conexao })
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  return w?.conexao === "meta";
}

async function gravar(
  db: Db,
  clinicaId: string,
  dados: Partial<typeof clinicaWhatsapp.$inferInsert>,
) {
  await db
    .insert(clinicaWhatsapp)
    .values({ clinicaId, ...dados })
    .onConflictDoUpdate({
      target: clinicaWhatsapp.clinicaId,
      set: { ...dados, atualizadoEm: new Date() },
    });
  avisarTelaMudou();
}

/** Evolution (QR Code) ou API oficial (Meta). Não apaga nada do outro lado: dá para voltar. */
export async function escolherConexao(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  conexao: ConexaoTipo,
) {
  if (conexao !== "evolution" && conexao !== "meta")
    throw new Error("Escolha Evolution ou API oficial.");
  const [w] = await db
    .select()
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  await gravar(db, clinicaId, {
    conexao,
    // o status passa a seguir o lado escolhido (a Evolution confere de novo ao abrir a aba)
    status:
      conexao === "meta"
        ? w?.metaStatus === "CONNECTED"
          ? "conectado"
          : "desconectado"
        : w?.instancia
          ? "desconectado"
          : "sem_instancia",
  });
  await registrarAuditoria(db, {
    adminId,
    acao: "whatsapp.conexao",
    alvo: clinicaId,
    depois: { conexao },
    sucesso: true,
  });
}

/** Confere o número na Meta e guarda o que ela devolve (número, nome, qualidade, limite, situação). */
export async function conferirNumeroMeta(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  d?: { phoneNumberId?: string; wabaId?: string; token?: string },
) {
  if (
    d?.phoneNumberId !== undefined &&
    !/^\d{6,30}$/.test(d.phoneNumberId.trim())
  )
    throw new Error("O Phone Number ID tem só números.");
  if (d?.wabaId && !/^\d{6,30}$/.test(d.wabaId.trim()))
    throw new Error("O ID da conta (WABA) tem só números.");
  if (d) {
    await gravar(db, clinicaId, {
      ...(d.phoneNumberId !== undefined
        ? { metaPhoneNumberId: d.phoneNumberId.trim() }
        : {}),
      ...(d.wabaId !== undefined
        ? { metaWabaId: d.wabaId.trim() || null }
        : {}),
      ...(d.token ? { metaTokenCifrado: cifrar(d.token.trim()) } : {}),
    });
  }
  const { meta, pnid } = await metaDoCliente(db, clinicaId);
  if (!pnid)
    throw new Error("Informe o Phone Number ID ou cadastre um número novo.");
  try {
    const n = await meta.numero(pnid);
    const [antes] = await db.select({ numero: clinicaWhatsapp.numero }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
    const numeroNovo = (n.display_phone_number ?? "").replace(/\D/g, "") || null;
    await gravar(db, clinicaId, {
      metaNumero: n.display_phone_number ?? null,
      metaNome: n.verified_name ?? null,
      metaQualidade: n.quality_rating ?? null,
      metaLimite: n.messaging_limit_tier ?? null,
      metaStatus:
        n.status ??
        (n.code_verification_status === "VERIFIED"
          ? "CONNECTED"
          : (n.code_verification_status ?? null)),
      metaConferidoEm: new Date(),
      metaErro: null,
      // número ativo na Meta = WhatsApp conectado para o painel (Início, lista, painel do cliente)
      ...((await ehDaMeta(db, clinicaId))
        ? {
            status:
              n.status === "CONNECTED" ||
              n.code_verification_status === "VERIFIED"
                ? ("conectado" as const)
                : ("desconectado" as const),
            numero: numeroNovo,
            nomePerfil: n.verified_name ?? null,
            // número diferente do que estava: o painel do cliente começa do zero (04/12/2026)
            ...(antes?.numero && numeroNovo && antes.numero !== numeroNovo ? { conectadoEm: new Date() } : {}),
          }
        : {}),
    });
    await registrarAuditoria(db, {
      adminId,
      acao: "whatsapp.meta.conferir",
      alvo: clinicaId,
      depois: { numero: n.display_phone_number },
      sucesso: true,
    });
    return n;
  } catch (e) {
    const motivo = e instanceof Error ? e.message : "erro";
    await gravar(db, clinicaId, {
      metaErro: motivo.slice(0, 300),
      metaConferidoEm: new Date(),
    });
    await registrarAuditoria(db, {
      adminId,
      acao: "whatsapp.meta.conferir",
      alvo: clinicaId,
      sucesso: false,
    });
    throw e;
  }
}

/** Cadastra um número NOVO na conta da SYN (ou na do cliente) e já pede o código por SMS. */
export async function cadastrarNumeroMeta(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  d: {
    pais: string;
    numero: string;
    nomeExibido: string;
    metodo?: "SMS" | "VOICE";
  },
) {
  const pais = d.pais.replace(/\D/g, "");
  const numero = d.numero.replace(/\D/g, "");
  const nome = d.nomeExibido.trim();
  if (!pais || numero.length < 8)
    throw new Error("Confira o número: DDI (ex.: 55) e o número com DDD.");
  if (nome.length < 3)
    throw new Error(
      "Escreva o nome que vai aparecer no WhatsApp (o nome da empresa).",
    );
  const { meta, wabaId } = await metaDoCliente(db, clinicaId);
  const r = await meta.criarNumero(wabaId, pais, numero, nome);
  await gravar(db, clinicaId, {
    metaPhoneNumberId: r.id,
    metaStatus: "PENDENTE_CODIGO",
    metaNome: nome,
    metaNumero: `+${pais} ${numero}`,
    metaErro: null,
  });
  await meta.pedirCodigo(r.id, d.metodo ?? "SMS");
  await registrarAuditoria(db, {
    adminId,
    acao: "whatsapp.meta.cadastrar",
    alvo: clinicaId,
    depois: { numero: `+${pais}${numero}`, nome },
    sucesso: true,
  });
  return r.id;
}

/** Pede o código de novo (SMS ou ligação). */
export async function pedirCodigoMeta(
  db: Db,
  clinicaId: string,
  metodo: "SMS" | "VOICE",
) {
  const { meta, pnid } = await metaDoCliente(db, clinicaId);
  if (!pnid) throw new Error("Cadastre o número antes.");
  await meta.pedirCodigo(pnid, metodo);
}

/**
 * Confere o código digitado no painel e ATIVA o número (register), com um PIN de duas etapas criado
 * pelo painel e guardado cifrado. Depois o número fica pronto para mandar e receber.
 */
export async function ativarNumeroMeta(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  codigo: string,
) {
  const c = codigo.replace(/\D/g, "");
  if (c.length < 4)
    throw new Error("Digite o código que chegou por SMS (ou ligação).");
  const { meta, pnid } = await metaDoCliente(db, clinicaId);
  if (!pnid) throw new Error("Cadastre o número antes.");
  await meta.verificarCodigo(pnid, c);
  const [w] = await db
    .select({ pin: clinicaWhatsapp.metaPinCifrado })
    .from(clinicaWhatsapp)
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  const pin =
    (w?.pin && decifrar(w.pin)) ||
    String(randomInt(0, 1_000_000)).padStart(6, "0");
  await meta.registrar(pnid, pin);
  await gravar(db, clinicaId, {
    metaPinCifrado: cifrar(pin),
    metaStatus: "CONNECTED",
    metaErro: null,
  });
  await registrarAuditoria(db, {
    adminId,
    acao: "whatsapp.meta.ativar",
    alvo: clinicaId,
    sucesso: true,
  });
  return conferirNumeroMeta(db, adminId, clinicaId).catch(() => null);
}

export type PerfilEmpresa = {
  about?: string;
  description?: string;
  address?: string;
  email?: string;
  websites?: string[];
  vertical?: string;
};

export async function lerPerfilMeta(
  db: Db,
  clinicaId: string,
): Promise<PerfilEmpresa | null> {
  const { meta, pnid } = await metaDoCliente(db, clinicaId);
  return pnid ? meta.perfil(pnid) : null;
}

/** Salva o perfil do WhatsApp da empresa (o que aparece para quem abre o contato). */
export async function salvarPerfilMeta(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  p: PerfilEmpresa,
) {
  const { meta, pnid } = await metaDoCliente(db, clinicaId);
  if (!pnid) throw new Error("Cadastre ou confira o número antes.");
  const limpo: PerfilEmpresa = {
    about: p.about?.trim().slice(0, 139),
    description: p.description?.trim().slice(0, 512),
    address: p.address?.trim().slice(0, 256),
    email: p.email?.trim().slice(0, 128),
    websites: (p.websites ?? [])
      .map((s) => s.trim())
      .filter((s) => /^https?:\/\//.test(s))
      .slice(0, 2),
    vertical: p.vertical || undefined,
  };
  if (limpo.email && !/^\S+@\S+\.\S+$/.test(limpo.email))
    throw new Error("Confira o e-mail.");
  await meta.salvarPerfil(pnid, limpo);
  await registrarAuditoria(db, {
    adminId,
    acao: "whatsapp.meta.perfil",
    alvo: clinicaId,
    sucesso: true,
  });
}

/** Manda o modelo "hello_world" (aprovado por padrão na Meta) para um número, para testar. */
export async function testarEnvioMeta(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  para: string,
) {
  const numero = para.replace(/\D/g, "");
  if (numero.length < 10)
    throw new Error("Digite o número com DDI e DDD (ex.: 5511999990000).");
  const { meta, pnid } = await metaDoCliente(db, clinicaId);
  if (!pnid) throw new Error("Cadastre ou confira o número antes.");
  const id = await meta.enviar(pnid, {
    to: numero,
    type: "template",
    template: { name: "hello_world", language: { code: "en_US" } },
  });
  await registrarAuditoria(db, {
    adminId,
    acao: "whatsapp.meta.teste",
    alvo: clinicaId,
    sucesso: true,
  });
  return id;
}

/** Categorias do perfil da empresa que a Meta aceita (as mais comuns para os clientes da SYN). */
export const CATEGORIAS_META: { id: string; nome: string }[] = [
  { id: "HEALTH", nome: "Saúde" },
  { id: "BEAUTY", nome: "Beleza, estética e cuidados" },
  { id: "RESTAURANT", nome: "Restaurante" },
  { id: "RETAIL", nome: "Loja / varejo" },
  { id: "EDU", nome: "Educação" },
  { id: "PROF_SERVICES", nome: "Serviços profissionais" },
  { id: "AUTO", nome: "Automotivo" },
  { id: "FINANCE", nome: "Finanças" },
  { id: "TRAVEL", nome: "Viagens" },
  { id: "OTHER", nome: "Outro" },
];
