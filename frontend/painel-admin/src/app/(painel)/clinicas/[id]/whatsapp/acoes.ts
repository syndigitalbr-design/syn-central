"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirAdmin, exigirEscrita } from "@/lib/auth/sessao";
import {
  encerrarPareamento,
  estadoPareamento,
  iniciarPareamento,
  type EstadoPareamento,
  type Modo,
} from "@/lib/whatsapp-qr";
import { evolution } from "@/lib/integracoes/evolution";
import {
  conectarWhatsapp,
  desconectarWhatsapp,
  type FimDesconectar,
  vincularInstancia,
} from "@/lib/whatsapp";

const atualizar = (id: string) => revalidatePath(`/clinicas/${id}`, "layout");

export async function acaoConectar(
  id: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Instância criada. Escaneie o QR Code.", async () =>
    conectarWhatsapp(await db(), await evolution(), admin.id, id),
  );
  atualizar(id);
  return r;
}

export async function acaoVincular(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const nome = String(form.get("instancia") ?? "");
  const r = await tentar("Conexão ligada a este cliente.", async () => {
    const evo = await evolution();
    await vincularInstancia(await db(), evo, admin.id, id, nome);
    // já puxa a foto e o número, se estiver conectado
    const { atualizarPerfilWhatsapp } = await import("@/lib/whatsapp");
    await atualizarPerfilWhatsapp(await db(), evo, id).catch(() => undefined);
  });
  atualizar(id);
  return r;
}

const MENSAGEM_DESCONECTAR: Record<FimDesconectar, string> = {
  desconectado:
    "WhatsApp desconectado e aparelho tirado do celular. Confira: “Evolution API” deve sumir de Dispositivos conectados.",
  conexao_apagada:
    "WhatsApp desconectado. A Evolution tinha travado, então apagamos a conexão dela por completo: o aparelho sai do celular. Para conectar de novo, clique em “Conectar WhatsApp”.",
  so_no_painel:
    "WhatsApp desconectado do painel. A Evolution deu erro e não confirmou a saída do celular: se “Evolution API” ainda aparecer em Dispositivos conectados, toque nele e em Desconectar.",
  sem_conexao: "Este cliente já estava sem WhatsApp.",
};

export async function acaoDesconectar(
  id: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  let fim = "";
  const r = await tentar("", async () => {
    fim = await desconectarWhatsapp(
      await db(),
      await evolution(),
      admin.id,
      id,
    );
  });
  if (r?.ok !== undefined)
    r.ok =
      MENSAGEM_DESCONECTAR[fim as FimDesconectar] ??
      MENSAGEM_DESCONECTAR.desconectado;
  atualizar(id);
  return r;
}

/** Reconectar: desconecta o número e já abre o QR Code novo (para todos que estão na tela). */
export async function acaoReconectar(
  id: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(
    "Desconectado. QR Code novo aberto: escaneie com o celular da empresa.",
    async () => {
      const banco = await db();
      const evo = await evolution();
      await desconectarWhatsapp(banco, evo, admin.id, id);
      // se a Evolution travou e a conexão foi apagada, cria uma nova (se já existe, não faz nada)
      await conectarWhatsapp(banco, evo, admin.id, id);
      const e = await iniciarPareamento(
        banco,
        evo,
        id,
        "qr",
        primeiroNome(admin.nome),
      );
      if (e.erro) throw new Error(e.erro);
    },
  );
  atualizar(id);
  return r;
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] || "Alguém";

// ── Pareamento (QR Code / código): um só por cliente, todos veem o mesmo ──
export type { EstadoPareamento } from "@/lib/whatsapp-qr";

/**
 * Gera o QR Code ou o código (se alguém já gerou, devolve o mesmo). Por código, dá para mandar o
 * número da empresa junto (09/12/2026): ele é conferido e salvo antes de pedir o código.
 */
export async function acaoIniciarPareamento(
  id: string,
  modo: Modo,
  numero?: string,
): Promise<EstadoPareamento> {
  const admin = await exigirEscrita();
  try {
    if (modo === "codigo" && numero?.trim()) {
      const { trocarNumero } = await import("@/lib/numero-clinica");
      await trocarNumero(await db(), await evolution().catch(() => null), admin.id, id, numero);
      revalidatePath(`/clinicas/${id}/whatsapp`);
    }
    return await iniciarPareamento(
      await db(),
      await evolution(),
      id,
      modo,
      primeiroNome(admin.nome),
    );
  } catch (e) {
    return {
      status: "erro",
      ativo: false,
      temNumero: false,
      erro: e instanceof Error ? e.message : "Erro desconhecido.",
    };
  }
}

/** Estado atual (a tela pergunta a cada 2 s). Liberado também para "só leitura": só olha. */
export async function acaoEstadoPareamento(
  id: string,
): Promise<EstadoPareamento> {
  await exigirAdmin();
  const banco = await db();
  const evo = await evolution().catch(() => null);
  try {
    return await estadoPareamento(banco, evo, id);
  } catch (e) {
    return {
      status: "erro",
      ativo: false,
      temNumero: false,
      erro: e instanceof Error ? e.message : "Erro desconhecido.",
    };
  }
}

/** Cancelar: fecha o QR/código para todos. */
export async function acaoCancelarPareamento(id: string): Promise<void> {
  await exigirEscrita();
  encerrarPareamento(id);
}

/** Troca o número que a clínica deve conectar (a Evolution confere de novo). */
export async function acaoTrocarNumero(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { trocarNumero } = await import("@/lib/numero-clinica");
  // salvou mas não deu para conferir (WhatsApp do Controle desconectado) NÃO é erro: avisa em verde
  let aviso = "Número salvo e conferido no WhatsApp.";
  const r = await tentar("", async () => {
    const evo = await evolution().catch(() => null);
    const c = await trocarNumero(
      await db(),
      evo,
      admin.id,
      id,
      String(form.get("numero") ?? ""),
    );
    if (c.estado === "nao_conferido")
      aviso = `Número salvo. Só não deu para conferir se ele tem WhatsApp agora: ${c.detalhe.replace(/^não deu para conferir /, "")}.`;
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r?.erro ? r : { ok: aviso };
}

// ── API oficial da Meta (03/12/2026, etapa 4): tudo pelo painel, sem abrir a Meta ──
const m = () => import("@/lib/whatsapp/meta-cliente");
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function acaoEscolherConexao(
  id: string,
  conexao: "evolution" | "meta",
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(
    conexao === "meta"
      ? "Pronto: este cliente usa a API oficial da Meta."
      : "Pronto: este cliente usa a Evolution (QR Code).",
    async () => (await m()).escolherConexao(await db(), admin.id, id, conexao),
  );
  atualizar(id);
  return r;
}

export async function acaoConferirNumeroMeta(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const pnid = texto(f, "phoneNumberId");
  const r = await tentar("Número conferido na Meta.", async () => {
    const n = await (
      await m()
    ).conferirNumeroMeta(
      await db(),
      admin.id,
      id,
      pnid || f.has("wabaId") || texto(f, "token")
        ? {
            phoneNumberId: pnid || undefined,
            wabaId: f.has("wabaId") ? texto(f, "wabaId") : undefined,
            token: texto(f, "token") || undefined,
          }
        : undefined,
    );
    return n;
  });
  atualizar(id);
  return r;
}

export async function acaoCadastrarNumeroMeta(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const metodo = texto(f, "metodo") === "VOICE" ? "VOICE" : "SMS";
  const r = await tentar(
    metodo === "SMS"
      ? "Número cadastrado. O código foi enviado por SMS: digite ele abaixo."
      : "Número cadastrado. A Meta vai ligar com o código: digite ele abaixo.",
    async () =>
      (await m()).cadastrarNumeroMeta(await db(), admin.id, id, {
        pais: texto(f, "pais") || "55",
        numero: texto(f, "numero"),
        nomeExibido: texto(f, "nome"),
        metodo,
      }),
  );
  atualizar(id);
  return r;
}

export async function acaoPedirCodigoMeta(
  id: string,
  metodo: "SMS" | "VOICE",
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  await exigirEscrita();
  return tentar(
    metodo === "SMS"
      ? "Código enviado de novo por SMS."
      : "A Meta vai ligar com o código.",
    async () => (await m()).pedirCodigoMeta(await db(), id, metodo),
  );
}

export async function acaoAtivarNumeroMeta(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(
    "Número ativado! Ele já pode mandar e receber mensagens.",
    async () =>
      (await m()).ativarNumeroMeta(
        await db(),
        admin.id,
        id,
        texto(f, "codigo"),
      ),
  );
  atualizar(id);
  return r;
}

export async function acaoSalvarPerfilMeta(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  return tentar("Perfil da empresa salvo no WhatsApp.", async () =>
    (await m()).salvarPerfilMeta(await db(), admin.id, id, {
      about: texto(f, "about"),
      description: texto(f, "description"),
      address: texto(f, "address"),
      email: texto(f, "email"),
      websites: [texto(f, "site1"), texto(f, "site2")].filter(Boolean),
      vertical: texto(f, "vertical"),
    }),
  );
}

export async function acaoTestarEnvioMeta(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  return tentar("Mensagem de teste enviada! Confira no celular.", async () =>
    (await m()).testarEnvioMeta(await db(), admin.id, id, texto(f, "para")),
  );
}

export async function acaoEscolherModeloMeta(
  id: string,
  tipo: "lembrete" | "followup",
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Modelo escolhido.", async () =>
    (await import("@/lib/whatsapp/meta-modelos")).escolherModelo(
      await db(),
      admin.id,
      id,
      tipo,
      texto(f, "modelo"),
    ),
  );
  atualizar(id);
  return r;
}
