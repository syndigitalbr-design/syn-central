import { asc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { MessageCircle, Send, Smartphone, Workflow } from "lucide-react";
import { Painel, Sinal } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { clinicas, clinicaWhatsapp, recursosControle } from "@/db/schema";
import { configMeta, criarMeta } from "@/lib/integracoes/meta";
import { listarModelos } from "@/lib/whatsapp/meta-modelos";
import { digitos } from "@/lib/whatsapp/meta-gastos";

const TIPO = {
  instancia: { nome: "Instância", Icone: Smartphone },
  grupo_whatsapp: { nome: "Grupo WhatsApp", Icone: MessageCircle },
  grupo_telegram: { nome: "Grupo Telegram", Icone: Send },
  automacao: { nome: "Automação", Icone: Workflow },
} as const;

/** Recursos do Controle (só leitura por enquanto: criar/editar chega na fase 4). */
export default async function RecursosControle() {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const lista = await (
    await db()
  )
    .select()
    .from(recursosControle)
    .where(isNull(recursosControle.excluidoEm))
    .orderBy(asc(recursosControle.tipo), asc(recursosControle.nome));
  const nomePorId = new Map(lista.map((r) => [r.id, r.nome]));
  const meta = await recursosMeta();

  return (
    <div className="space-y-6">
      <Painel
        faixa="verde"
        titulo="Recursos"
        descricao="O que é interno da SYN. Criar e editar por aqui chega na próxima etapa do Controle."
      >
        <ul className="divide-y-2 divide-dashed divide-linha">
          {lista.map((r) => {
            const { nome, Icone } = TIPO[r.tipo];
            const detalhe =
              r.tipo === "instancia"
                ? `Evolution: ${r.instancia}${(r.config as { provisoria?: boolean }).provisoria ? " (provisória, até chegar o chip da SYN)" : ""}`
                : r.tipo === "grupo_whatsapp"
                  ? `${r.whatsappGrupoId ?? "grupo não ligado"}${r.recursoInstanciaId ? ` · fala pela ${nomePorId.get(r.recursoInstanciaId) ?? "instância"}` : ""}`
                  : r.tipo === "grupo_telegram"
                    ? (r.telegramChatId ?? "grupo não ligado")
                    : "";
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno bg-secundaria text-[#211d3a]"
                >
                  <Icone className="size-4.5" strokeWidth={2.5} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    {r.nome}{" "}
                    <span className="text-sm font-semibold text-tinta-suave">
                      · {nome}
                    </span>
                  </p>
                  <p className="truncate text-sm text-tinta-suave">{detalhe}</p>
                </div>
                <Sinal
                  estado={r.iaLigada ? "ok" : "apagado"}
                  rotulo={r.iaLigada ? "IA ligada" : "IA desligada"}
                />
              </li>
            );
          })}
        </ul>
      </Painel>
      <Painel
        titulo="WhatsApp oficial (Meta)"
        descricao="Os números da conta da SYN na Meta, de qual cliente é cada um, e os modelos de mensagem."
      >
        {meta.erro ? (
          <p className="text-sm text-tinta-suave">{meta.erro}</p>
        ) : (
          <div className="space-y-4">
            <ul className="divide-y-2 divide-dashed divide-linha">
              {meta.numeros.map((n) => (
                <li
                  key={n.id}
                  className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0"
                >
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno bg-secundaria text-[#211d3a]"
                  >
                    <Smartphone className="size-4.5" strokeWidth={2.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">
                      {n.display_phone_number ?? n.id}{" "}
                      <span className="text-sm font-semibold text-tinta-suave">
                        · {n.verified_name ?? "sem nome"}
                      </span>
                    </p>
                    <p className="text-sm text-tinta-suave">
                      {n.cliente ? (
                        <Link
                          href={`/clinicas/${n.cliente.id}/whatsapp`}
                          className="font-bold underline"
                        >
                          {n.cliente.nome}
                        </Link>
                      ) : (
                        "sem cliente (teste ou livre)"
                      )}{" "}
                      · Phone Number ID {n.id}
                    </p>
                  </div>
                  <Sinal
                    estado={
                      n.quality_rating === "GREEN"
                        ? "ok"
                        : n.quality_rating === "YELLOW"
                          ? "atencao"
                          : n.quality_rating === "RED"
                            ? "falha"
                            : "apagado"
                    }
                    rotulo={
                      n.quality_rating === "GREEN"
                        ? "Qualidade alta"
                        : n.quality_rating === "YELLOW"
                          ? "Qualidade média"
                          : n.quality_rating === "RED"
                            ? "Qualidade baixa"
                            : "Sem nota"
                    }
                  />
                </li>
              ))}
              {meta.numeros.length === 0 && (
                <li className="py-2 text-sm text-tinta-suave">
                  Nenhum número na conta.
                </li>
              )}
            </ul>
            <p className="text-sm">
              <b>Modelos de mensagem:</b> {meta.modelos.aprovados} aprovados ·{" "}
              {meta.modelos.analise} em análise · {meta.modelos.recusados}{" "}
              recusados ·{" "}
              <Link
                href="/configuracoes?aba=modelos-whatsapp"
                className="font-bold underline"
              >
                ver os modelos
              </Link>
            </p>
          </div>
        )}
      </Painel>
    </div>
  );
}

/** Números e modelos da conta da SYN na Meta (tolerante: sem token, só avisa). */
async function recursosMeta() {
  const banco = await db();
  const c = await configMeta(banco);
  if (!c.token)
    return {
      erro: "A Meta ainda não está ligada (falta o token em Configurações → APIs).",
      numeros: [],
      modelos: { aprovados: 0, analise: 0, recusados: 0 },
    };
  try {
    const meta = criarMeta({
      token: c.token,
      appSecret: c.appSecret,
      versao: c.versao,
    });
    const [numeros, modelos, donos] = await Promise.all([
      meta.numeros(c.wabaId),
      listarModelos(banco).catch(() => []),
      banco
        .select({
          id: clinicas.id,
          nome: clinicas.nome,
          pnid: clinicaWhatsapp.metaPhoneNumberId,
          numero: clinicaWhatsapp.metaNumero,
        })
        .from(clinicaWhatsapp)
        .innerJoin(clinicas, eq(clinicas.id, clinicaWhatsapp.clinicaId)),
    ]);
    return {
      erro: null,
      numeros: numeros.map((n) => ({
        ...n,
        cliente:
          donos.find(
            (d) =>
              d.pnid === n.id ||
              (d.numero &&
                digitos(d.numero) === digitos(n.display_phone_number)),
          ) ?? null,
      })),
      modelos: {
        aprovados: modelos.filter((m) => m.status === "APPROVED").length,
        analise: modelos.filter((m) => m.status === "PENDING").length,
        recusados: modelos.filter((m) => m.status === "REJECTED").length,
      },
    };
  } catch (e) {
    return {
      erro: `Não deu para ler a conta na Meta: ${e instanceof Error ? e.message : "erro"}`,
      numeros: [],
      modelos: { aprovados: 0, analise: 0, recusados: 0 },
    };
  }
}
