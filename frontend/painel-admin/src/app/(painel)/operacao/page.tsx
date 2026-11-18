import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { ETAPAS_CRM } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { type Etapa, listarContatos, NOMES_ETAPA, resumoCrm, situacaoDasClinicas } from "@/lib/crm";
import { nomeStatus } from "@/lib/rotulos";
import { reais } from "@/lib/formato";
import { hojeBrasilia } from "@/lib/periodo";
import { QuadroOperacao } from "./quadro";

export default async function Operacao({ searchParams }: PageProps<"/operacao">) {
  await exigirAdmin();
  const { busca } = await searchParams;
  const termo = typeof busca === "string" ? busca : "";
  const banco = await db();
  const hoje = hojeBrasilia(new Date());
  const [contatos, r, situacoes] = await Promise.all([
    listarContatos(banco, { busca: termo }),
    resumoCrm(banco, hoje),
    situacaoDasClinicas(banco),
  ]);

  const numeros: [string, string, string][] = [
    ["Em negociação", String(r.emAberto), "bg-acao"],
    ["Valor em proposta", `${reais(r.valorEmProposta)}/mês`, "bg-[#ff9f43]"],
    ["Fechados", String(r.porEtapa.fechado.total), "bg-secundaria"],
    ["Conversão", r.conversao === null ? "—" : `${r.conversao}%`, "bg-[#9d8cf0]"],
    ["Contato atrasado", String(r.atrasados), r.atrasados ? "bg-falha" : "bg-apagado"],
  ];

  return (
    <>
      <Cabecalho
        titulo="Operação"
        descricao="Funil de vendas: do primeiro contato ao fechamento. Arraste os cartões entre as etapas."
        acoes={
          <Link href="/operacao/novo" className="botao botao-primario">
            <Plus aria-hidden className="size-4" strokeWidth={3} /> Novo contato
          </Link>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex w-full gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:w-auto sm:flex-wrap sm:overflow-visible">
        {numeros.map(([rotulo, valor, cor]) => (
          <div key={rotulo} className="flex shrink-0 items-center gap-2 rounded-full border-2 border-contorno bg-superficie py-1 pr-3 pl-1 text-sm shadow-[2px_2px_0_var(--sombra)]">
            <span className={`rounded-full border-2 border-contorno px-2 font-titulo font-extrabold text-[#211d3a] ${cor}`}>{valor}</span>
            <span className="font-bold whitespace-nowrap">{rotulo}</span>
          </div>
        ))}
        </div>
        <form method="get" className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <label className="relative w-full sm:w-auto">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
            <input
              name="busca"
              defaultValue={termo}
              placeholder="Buscar empresa, pessoa, cidade…"
              className="w-full rounded-full border-2 border-contorno bg-superficie py-1.5 pr-3 pl-9 text-sm sm:w-64"
              aria-label="Buscar"
            />
          </label>
        </form>
      </div>

      <QuadroOperacao
        etapas={ETAPAS_CRM}
        nomes={NOMES_ETAPA}
        hoje={hoje}
        contatos={contatos.map((c) => ({
          id: c.id,
          empresa: c.empresa,
          responsavel: c.responsavel,
          cidade: c.cidade,
          etapa: c.etapa as Etapa,
          valorMensalCentavos: c.valorMensalCentavos,
          proximoContato: c.proximoContato,
          clinicaId: c.clinicaId,
          situacaoClinica: c.clinicaId && situacoes[c.clinicaId] ? nomeStatus(situacoes[c.clinicaId]).toLowerCase() : null,
        }))}
      />
    </>
  );
}
