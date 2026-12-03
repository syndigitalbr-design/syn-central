"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { COOKIE_SESSAO, exigirAdmin, exigirEscrita } from "@/lib/auth/sessao";
import { atualizarPerfil, trocarSenha } from "@/lib/auth/servico";
import {
  criarAcesso,
  definirAreas,
  mudarPapel,
  redefinirSenhaDeOutro,
  removerAcesso,
} from "@/lib/auth/acessos";

export async function acaoCriarAcesso(
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const r = await tentar(
    `Acesso criado para ${email}. Passe a senha para a pessoa por um canal seguro.`,
    async () =>
      criarAcesso(await db(), admin.id, {
        nome: String(form.get("nome") ?? ""),
        email,
        emailConfirmacao: String(form.get("emailConfirmacao") ?? ""),
        senha: String(form.get("senha") ?? ""),
        senhaConfirmacao: String(form.get("senhaConfirmacao") ?? ""),
        papel: String(form.get("papel") ?? "total"),
      }),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoDefinirAreas(
  alvoId: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { AREAS } = await import("@/lib/auth/areas");
  const liberadas = f.getAll("area").map(String);
  const r = await tentar(
    "Áreas salvas. Vale na próxima tela que a pessoa abrir.",
    async () =>
      definirAreas(
        await db(),
        admin.id,
        alvoId,
        AREAS.map(([a]) => a).filter((a) => !liberadas.includes(a)),
      ),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoMudarPapel(
  alvoId: string,
  papel: "total" | "leitura",
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(
    papel === "leitura" ? "Agora é só leitura." : "Agora tem acesso total.",
    async () => mudarPapel(await db(), admin.id, alvoId, papel),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoSenhaDeOutro(
  alvoId: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  return tentar(
    "Senha trocada. A pessoa foi desconectada e entra com a senha nova.",
    async () =>
      redefinirSenhaDeOutro(
        await db(),
        admin.id,
        alvoId,
        String(form.get("senha") ?? ""),
        String(form.get("senhaConfirmacao") ?? ""),
      ),
  );
}

export async function acaoRemoverAcesso(
  alvoId: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Acesso removido.", async () =>
    removerAcesso(
      await db(),
      admin.id,
      alvoId,
      String(form.get("confirmacao") ?? ""),
    ),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoSalvarPerfil(
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirAdmin();
  const foto = String(form.get("foto") ?? "");
  const r = await tentar("Perfil salvo.", async () =>
    atualizarPerfil(await db(), admin.id, {
      nome: String(form.get("nome") ?? ""),
      // "manter" = não mexeu na foto; "" = tirou a foto
      fotoUrl: foto === "manter" ? admin.fotoUrl : foto || null,
      aniversario: String(form.get("aniversario") ?? ""),
    }),
  );
  revalidatePath("/", "layout");
  return r;
}

export async function acaoTrocarSenha(
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirAdmin();
  const nova = String(form.get("nova") ?? "");
  if (nova !== String(form.get("repetir") ?? ""))
    return { erro: "A nova senha e a repetição não conferem." };
  const token = (await cookies()).get(COOKIE_SESSAO)?.value ?? "";
  return tentar(
    "Senha trocada. Outras sessões abertas foram encerradas.",
    async () =>
      trocarSenha(
        await db(),
        admin.id,
        token,
        String(form.get("atual") ?? ""),
        nova,
      ),
  );
}

export async function acaoSairOutros(
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirAdmin();
  const token = (await cookies()).get(COOKIE_SESSAO)?.value ?? "";
  const { encerrarOutrasSessoes } = await import("@/lib/auth/servico");
  const n = await encerrarOutrasSessoes(await db(), admin.id, token);
  return {
    ok: n
      ? `Pronto: ${n} ${n === 1 ? "aparelho saiu" : "aparelhos saíram"}.`
      : "Não havia outros aparelhos.",
  };
}

export async function acaoSalvarApi(
  nome: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarChave } = await import("@/lib/integracoes/chaves");
  const { grupoDaChave, verificarGrupo } =
    await import("@/lib/integracoes/verificar");
  const remover = form.get("remover") === "1";
  const banco = await db();
  try {
    await salvarChave(
      banco,
      admin.id,
      nome,
      remover ? "" : String(form.get("valor") ?? ""),
    );
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para salvar." };
  }
  // confere na hora se a chave funciona
  const grupo = grupoDaChave(nome);
  const resultado = grupo
    ? (await verificarGrupo(banco, grupo)).find((v) => v.nome === nome)
    : undefined;
  revalidatePath("/configuracoes");
  if (remover) return { ok: "Removida." };
  if (!resultado) return { ok: "Salva." };
  if (resultado.ok === true)
    return { ok: `Salva e válida. ${resultado.detalhe}` };
  if (resultado.ok === false)
    return { erro: `Salva, mas inválida: ${resultado.detalhe}` };
  return { ok: `Salva. ${resultado.detalhe}` };
}

/**
 * WhatsApp oficial (Meta, 03/12/2026): gera um verify token novo, salva cifrado e mostra UMA vez na
 * tela para colar no app da Meta (depois aparece só o final, como as outras chaves).
 */
export async function acaoGerarVerifyToken(
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarChave } = await import("@/lib/integracoes/chaves");
  const { novoVerifyToken } = await import("@/lib/integracoes/meta");
  const { verificarGrupo } = await import("@/lib/integracoes/verificar");
  const token = novoVerifyToken();
  const banco = await db();
  await salvarChave(banco, admin.id, "META_VERIFY_TOKEN", token);
  await verificarGrupo(banco, "WhatsApp oficial (Meta)");
  revalidatePath("/configuracoes");
  return {
    ok: `Novo verify token: ${token} — agora clique em “Ligar tudo automaticamente” (no quadro Webhook) para a Meta passar a usar este. Depois ele só aparece com o final.`,
  };
}

export async function acaoVerificarGrupo(
  grupo: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  await exigirEscrita();
  const { verificarGrupo } = await import("@/lib/integracoes/verificar");
  const r = await verificarGrupo(await db(), grupo);
  revalidatePath("/configuracoes");
  if (r.length === 0) return { erro: "Nenhuma chave preenchida neste grupo." };
  const ruins = r.filter((v) => v.ok === false).length;
  return ruins
    ? {
        erro: `${ruins} ${ruins === 1 ? "chave com problema" : "chaves com problema"}. Veja ao lado de cada uma.`,
      }
    : { ok: "Tudo certo." };
}

export async function acaoSalvarCores(
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarCores } = await import("@/lib/tema");
  const padrao = form.get("padrao") === "1";
  const r = await tentar(
    padrao ? "Cores do padrão SYN de volta." : "Cores salvas.",
    async () =>
      salvarCores(await db(), admin.id, padrao ? null : coresDoForm(form)),
  );
  revalidatePath("/", "layout");
  return r;
}

// ── Nichos e categorias (áreas das clínicas, categorias de receita e despesa) ──
export async function acaoAdicionarOpcao(
  lista: "area" | "receita" | "despesa",
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { adicionarOpcao } = await import("@/lib/opcoes");
  const r = await tentar("Adicionado.", async () =>
    adicionarOpcao(await db(), admin.id, lista, String(form.get("nome") ?? "")),
  );
  revalidatePath("/", "layout");
  return r;
}

export async function acaoRenomearOpcao(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { renomearOpcao } = await import("@/lib/opcoes");
  const r = await tentar("Nome salvo.", async () =>
    renomearOpcao(await db(), admin.id, id, String(form.get("nome") ?? "")),
  );
  revalidatePath("/", "layout");
  return r;
}

export async function acaoRemoverOpcao(
  id: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { removerOpcao } = await import("@/lib/opcoes");
  const r = await tentar("Removido.", async () =>
    removerOpcao(await db(), admin.id, id),
  );
  revalidatePath("/", "layout");
  return r;
}

export async function acaoMoverOpcao(
  id: string,
  direcao: -1 | 1,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { moverOpcao } = await import("@/lib/opcoes");
  const r = await tentar("", async () =>
    moverOpcao(await db(), admin.id, id, direcao),
  );
  revalidatePath("/", "layout");
  return r?.erro ? r : null;
}

// ── Comportamento da IA: nichos e subnichos ──
function comportamentoMudou() {
  revalidatePath("/configuracoes");
  revalidatePath("/clinicas", "layout");
}

export async function acaoSalvarCategoria(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarCategoria } = await import("@/lib/ia-contexto");
  const r = await tentar(
    "Salvo. Vale a partir da próxima resposta da IA.",
    async () =>
      salvarCategoria(await db(), admin.id, id, {
        nome: String(form.get("nome") ?? ""),
        texto: String(form.get("texto") ?? ""),
        ativo: form.get("ativo") === "on",
        ...(form.has("descricao")
          ? { descricao: String(form.get("descricao")) }
          : {}),
        ...(form.has("escolha")
          ? {
              escolha:
                form.get("escolha") === "uma"
                  ? ("uma" as const)
                  : ("varias" as const),
            }
          : {}),
      }),
  );
  comportamentoMudou();
  return r;
}

/** Sem nicho = cria um nicho; com nicho = cria um subnicho dentro dele. */
export async function acaoAdicionarCategoria(
  nichoId: string | null,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { adicionarCategoria } = await import("@/lib/ia-contexto");
  const r = await tentar(
    nichoId
      ? "Subnicho criado."
      : "Nicho criado. Agora adicione os subnichos dele.",
    async () =>
      adicionarCategoria(await db(), admin.id, {
        nome: String(form.get("nome") ?? ""),
        texto: String(form.get("texto") ?? ""),
        ...(nichoId
          ? {
              nichoId,
              ativo: form.get("ativo") === "on",
              descricao: String(form.get("descricao") ?? ""),
            }
          : {
              escolha:
                form.get("escolha") === "uma"
                  ? ("uma" as const)
                  : ("varias" as const),
            }),
      }),
  );
  comportamentoMudou();
  return r;
}

export async function acaoMoverCategoria(
  id: string,
  sentido: -1 | 1,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { moverCategoria } = await import("@/lib/ia-contexto");
  const r = await tentar("", async () =>
    moverCategoria(await db(), admin.id, id, sentido),
  );
  comportamentoMudou();
  return r?.erro ? r : null;
}

export async function acaoRemoverCategoria(
  id: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { removerCategoria } = await import("@/lib/ia-contexto");
  const r = await tentar("Removido.", async () =>
    removerCategoria(await db(), admin.id, id),
  );
  comportamentoMudou();
  return r;
}

/** Cor de quem está logado no "equipe ao vivo" (ponteiro e borda no menu). */
export async function acaoSalvarCor(
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirAdmin();
  const { salvarMinhaCor } = await import("@/lib/cursores");
  const r = await tentar(
    "Cor salva. Os outros já veem a sua seta nesta cor.",
    async () =>
      salvarMinhaCor(await db(), admin.id, String(form.get("cor") ?? "")),
  );
  revalidatePath("/configuracoes");
  return r;
}

/** Desconecta o Google da SYN ("syn") ou o seu ("pessoa"). */
export async function acaoDesconectarGoogle(
  para: "syn" | "pessoa",
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { desconectar } = await import("@/lib/integracoes/google");
  const r = await tentar("Google desconectado.", async () =>
    desconectar(await db(), admin.id, para === "syn" ? "syn" : admin.id),
  );
  revalidatePath("/configuracoes");
  return r;
}

function coresDoForm(form: FormData) {
  // opcionais (03/12/2026): vazio = automático
  const extra = (k: string) => {
    const v = String(form.get(k) ?? "").trim();
    return v ? { [k]: v } : {};
  };
  return {
    fundo: String(form.get("fundo") ?? ""),
    principal: String(form.get("principal") ?? ""),
    destaque: String(form.get("destaque") ?? ""),
    secundaria: String(form.get("secundaria") ?? ""),
    ...extra("texto"),
    ...extra("menu"),
    ...extra("contorno"),
    ...extra("ok"),
    ...extra("falha"),
    ...extra("atencao"),
  };
}

/** Cria (sem id) ou atualiza (nome e cores) uma paleta. */
export async function acaoSalvarPaleta(
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarPaleta } = await import("@/lib/tema");
  const id = String(form.get("id") ?? "") || undefined;
  const r = await tentar(
    id ? "Paleta atualizada." : "Paleta salva.",
    async () => {
      await salvarPaleta(await db(), admin.id, {
        id,
        nome: String(form.get("nome") ?? ""),
        cores: coresDoForm(form),
      });
    },
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoApagarPaleta(
  id: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { apagarPaleta } = await import("@/lib/tema");
  const r = await tentar("Paleta apagada.", async () =>
    apagarPaleta(await db(), admin.id, id),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoPaletasProntas(
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { adicionarPaletasProntas } = await import("@/lib/tema");
  let n = 0;
  const r = await tentar("", async () => {
    n = await adicionarPaletasProntas(await db(), admin.id);
  });
  revalidatePath("/configuracoes");
  return r?.erro
    ? r
    : {
        ok: n
          ? `${n} ${n === 1 ? "paleta pronta entrou" : "paletas prontas entraram"} na lista.`
          : "Todas as paletas prontas já estão na lista.",
      };
}

/** WhatsApp oficial (Meta, etapa 2): liga o app SYN IA na conta do WhatsApp (subscribed_apps). */
/** WhatsApp oficial (Meta): liga o webhook do app e a conta, tudo pela API (sem abrir a Meta). */
export async function acaoAssinarContaMeta(
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { ligarTudoNaMeta } = await import("@/lib/meta-webhook");
  try {
    const r = await ligarTudoNaMeta(await db(), admin.id);
    revalidatePath("/configuracoes");
    return {
      ok: `Pronto! O webhook do app e a conta ${r.wabaId} estão ligados: as mensagens já vêm para o painel.${r.tokenNovo ? " (Criei o verify token também; não precisa colar em lugar nenhum.)" : ""}`,
    };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para ligar." };
  }
}

// ── Modelos do WhatsApp (API oficial, etapa 5) ──
export async function acaoCriarModelosProntos(
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarModelosProntos } = await import("@/lib/whatsapp/meta-modelos");
  const r = await tentar(
    "Modelos mandados para a aprovação da Meta.",
    async () => criarModelosProntos(await db(), admin.id),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoCriarModeloMeta(
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarModelo } = await import("@/lib/whatsapp/meta-modelos");
  const r = await tentar("Modelo mandado para a aprovação da Meta.", async () =>
    criarModelo(await db(), admin.id, {
      nome: String(f.get("nome") ?? ""),
      categoria:
        String(f.get("categoria")) === "MARKETING" ? "MARKETING" : "UTILITY",
      texto: String(f.get("texto") ?? ""),
      exemplo: String(f.get("exemplo") ?? "").split(","),
    }),
  );
  revalidatePath("/configuracoes");
  return r;
}

export async function acaoApagarModeloMeta(
  nome: string,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { apagarModelo } = await import("@/lib/whatsapp/meta-modelos");
  const r = await tentar("Modelo apagado na Meta.", async () =>
    apagarModelo(await db(), admin.id, nome),
  );
  revalidatePath("/configuracoes");
  return r;
}

// ── WhatsApp oficial: passo a passo (etapa 7) ──
export async function acaoConfirmarPassoMeta(
  id: import("@/lib/whatsapp/meta-passos").IdPasso,
  feito: boolean,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { confirmarPasso } = await import("@/lib/whatsapp/meta-passos");
  const r = await tentar(
    feito ? "Marcado como feito." : "Desmarcado.",
    async () => confirmarPasso(await db(), admin.id, id, feito),
  );
  revalidatePath("/configuracoes");
  return r;
}
