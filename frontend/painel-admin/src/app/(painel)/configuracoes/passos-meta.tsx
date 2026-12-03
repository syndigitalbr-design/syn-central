import Link from "next/link";
import {
  CheckCircle2,
  CircleAlert,
  CircleDashed,
  ExternalLink,
} from "lucide-react";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { conferirPassos, type EstadoPasso } from "@/lib/whatsapp/meta-passos";
import {
  acaoAssinarContaMeta,
  acaoConfirmarPassoMeta,
  acaoCriarModelosProntos,
} from "./acoes";

const VISUAL: Record<
  EstadoPasso,
  { nome: string; cor: string; Icone: typeof CheckCircle2 }
> = {
  ok: {
    nome: "Pronto",
    cor: "border-ok bg-ok/10 text-ok",
    Icone: CheckCircle2,
  },
  falta: {
    nome: "Falta fazer",
    cor: "border-falha bg-falha/10 text-falha",
    Icone: CircleAlert,
  },
  conferir: {
    nome: "Confira",
    cor: "border-[#f59e0b] bg-[#f59e0b]/10 text-[#c27803]",
    Icone: CircleDashed,
  },
};

/**
 * Configurações → WhatsApp oficial: passo a passo (03/12/2026, etapa 7). O painel confere cada item
 * sozinho; o que só a Meta faz vira link → copiar/fazer → voltar e colar ou apertar "Já fiz".
 */
export async function AbaPassosMeta() {
  const passos = await conferirPassos(await db());
  const prontos = passos.filter((p) => p.estado === "ok").length;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-contorno bg-superficie p-4">
        <p className="text-sm text-tinta-suave">
          Tudo o que dá, o painel faz sozinho. O que só a Meta faz vira um passo
          curto: <b>abrir o link → copiar ou fazer uma coisa → voltar aqui</b>.
          A tela confere cada item sozinha ao abrir.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-superficie-2">
            <div
              className="h-full rounded-full bg-ok transition-all"
              style={{ width: `${(prontos / passos.length) * 100}%` }}
            />
          </div>
          <b className="text-sm">
            {prontos} de {passos.length} prontos
          </b>
        </div>
      </div>

      <ol className="space-y-3">
        {passos.map((p, i) => {
          const v = VISUAL[p.estado];
          return (
            <li
              key={p.id}
              className={`rounded-xl border-2 bg-superficie p-4 ${p.estado === "ok" ? "border-contorno" : v.cor.split(" ")[0]}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-superficie-2 text-sm font-black">
                  {i + 1}
                </span>
                <h3 className="flex-1 font-bold">{p.titulo}</h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${v.cor}`}
                >
                  <v.Icone aria-hidden className="size-3.5" /> {v.nome}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-tinta-suave">{p.situacao}</p>
              {p.estado !== "ok" && (
                <div className="mt-3 space-y-3">
                  <ol className="list-decimal space-y-1 pl-5 text-sm">
                    {p.passos.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap items-center gap-2">
                    {p.link && (
                      <a
                        href={p.link.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border-2 border-contorno bg-acao px-3 py-1.5 text-sm font-bold text-acao-texto hover:bg-acao-escura"
                      >
                        {p.link.texto}{" "}
                        <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                    )}
                    {(p.noPainel === "colar-segredo" ||
                      p.noPainel === "colar-token") && (
                      <Link
                        href="/configuracoes?aba=apis"
                        className="rounded-full border-2 border-contorno px-3 py-1.5 text-sm font-bold hover:bg-superficie-2"
                      >
                        Colar em APIs
                      </Link>
                    )}
                    {p.noPainel === "ligar-tudo" && (
                      <Formulario
                        acao={acaoAssinarContaMeta}
                        textoBotao="Ligar tudo automaticamente"
                        textoEnviando="Ligando…"
                      />
                    )}
                    {p.noPainel === "criar-modelos" && (
                      <Formulario
                        acao={acaoCriarModelosProntos}
                        textoBotao="Criar os modelos prontos"
                        textoEnviando="Criando…"
                      />
                    )}
                    {p.noPainel === "ver-clientes" && (
                      <Link
                        href="/clinicas"
                        className="rounded-full border-2 border-contorno px-3 py-1.5 text-sm font-bold hover:bg-superficie-2"
                      >
                        Abrir Clientes
                      </Link>
                    )}
                    {p.confirmavel && (
                      <Formulario
                        acao={acaoConfirmarPassoMeta.bind(null, p.id, true)}
                        textoBotao="Já fiz"
                        variante="secundario"
                      />
                    )}
                  </div>
                </div>
              )}
              {p.estado === "ok" && p.confirmavel && p.confirmadoEm && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-tinta-suave">
                  Marcado como feito em{" "}
                  {new Date(p.confirmadoEm).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                  .
                  <Formulario
                    acao={acaoConfirmarPassoMeta.bind(null, p.id, false)}
                    textoBotao="Desfazer"
                    variante="discreto"
                    className="[&_button]:px-2 [&_button]:py-0.5 [&_button]:text-xs"
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
