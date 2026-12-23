import { quantasVer, quantosContatos } from "@/lib/conversas";
import Link from "next/link";
import { PainelConversas } from "@/components/conversas/painel-conversas";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { recursosComConversas } from "@/lib/conversas";

const TIPO = { grupo_whatsapp: "Grupo WhatsApp", grupo_telegram: "Grupo Telegram", instancia: "Instância", automacao: "Automação" } as const;

/** Conversas do Controle: escolhe o recurso (ex.: grupo "SYN | Teste IA") e lê as mensagens. */
export default async function ConversasControle({ searchParams }: PageProps<"/controle">) {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const { r, c, ver, qt } = await searchParams;
  const recursos = await recursosComConversas(await db());
  // abre primeiro um grupo do WhatsApp (é onde as conversas do Controle acontecem)
  const ordenados = [...recursos].sort((a, b) => Number(b.tipo === "grupo_whatsapp") - Number(a.tipo === "grupo_whatsapp"));
  const atual = ordenados.find((x) => x.id === r) ?? ordenados[0];

  if (!atual) {
    return (
      <div className="cartao px-4 py-8 text-center text-tinta-suave">
        Nenhum recurso no Controle ainda. Os recursos ganham tela de cadastro na fase 4.
      </div>
    );
  }

  const escolha =
    ordenados.length > 1 ? (
      <nav aria-label="Recursos do Controle" className="flex flex-wrap gap-1.5">
        {ordenados.map((x) => (
          <Link
            key={x.id}
            href={`/controle?r=${x.id}`}
            aria-current={x.id === atual.id ? "page" : undefined}
            className="pilula text-sm"
          >
            {x.nome} <span className="opacity-60">· {TIPO[x.tipo]}</span>
          </Link>
        ))}
      </nav>
    ) : null;

  return (
    <div className="lg:h-full">
      <PainelConversas
        alturaFixa
        topo={escolha}
        dono={{ tipo: "recurso", id: atual.id }}
        nomeDono={atual.nome}
        selecionado={typeof c === "string" ? c : undefined}
        ver={quantasVer(ver)}
        qt={quantosContatos(qt)}
        hrefContato={(contato) => `/controle?r=${atual.id}&c=${contato}`}
        hrefLista={`/controle?r=${atual.id}`}
        avisoLigarGeral={`Ligar a IA em ${atual.nome}? Ela passa a responder sozinha nesse grupo/número do WhatsApp.`}
      />
    </div>
  );
}
