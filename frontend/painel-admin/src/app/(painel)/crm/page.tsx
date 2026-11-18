import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { ETAPAS_CRM } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { type Etapa, listarContatos, NOMES_ETAPA, resumoCrm, situacaoDasClinicas } from "@/lib/crm";
import { nomeStatus } from "@/lib/rotulos";
import { reais } from "@/lib/formato";
import { hojeBrasilia } from "@/lib/periodo";
import { acaoMoverEtapa } from "./acoes";

const COR_ETAPA: Record<Etapa, string> = {
  novo: "bg-[#9d8cf0]",
  conversando: "bg-acao",
  proposta: "bg-[#ff9f43]",
  fechado: "bg-secundaria",
  perdido: "bg-apagado",
};

export default async function Crm({ searchParams }: PageProps<"/crm">) {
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
        titulo="CRM"
        descricao="Clínicas que podem virar clientes, do primeiro contato ao fechamento."
        acoes={
          <Link href="/crm/novo" className="botao botao-primario">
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

      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 xl:grid xl:grid-cols-5 xl:overflow-visible">
        {ETAPAS_CRM.map((etapa, i) => {
          const daEtapa = contatos.filter((c) => c.etapa === etapa);
          return (
            <section key={etapa} className="w-[80vw] shrink-0 snap-start rounded-painel border-2 border-contorno bg-superficie/60 sm:w-64 xl:w-auto">
              <header className="flex items-center justify-between gap-2 border-b-2 border-contorno px-3 py-2">
                <span className="flex items-center gap-2 font-titulo font-extrabold">
                  <span className={`size-3 rounded-full border-2 border-contorno ${COR_ETAPA[etapa]}`} aria-hidden />
                  {NOMES_ETAPA[etapa]}
                </span>
                <span className="rounded-full bg-superficie-2 px-2 text-sm font-bold tabular-nums">{daEtapa.length}</span>
              </header>
              <ul className="max-h-[60dvh] space-y-2 overflow-y-auto p-2">
                {daEtapa.length === 0 && <li className="px-1 py-3 text-center text-sm text-tinta-suave">Vazio</li>}
                {daEtapa.map((c) => {
                  const atrasado = c.proximoContato && c.proximoContato < hoje && etapa !== "fechado" && etapa !== "perdido";
                  return (
                    <li key={c.id} className="rounded-xl border-2 border-contorno bg-superficie shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5">
                      <Link href={`/crm/${c.id}`} className="block px-3 pt-2 pb-1">
                        <p className="truncate font-bold">{c.empresa}</p>
                        <p className="truncate text-xs text-tinta-suave">
                          {[c.responsavel, c.cidade].filter(Boolean).join(", ") || "Sem responsável"}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                          {c.valorMensalCentavos > 0 && (
                            <span className="rounded-full bg-secundaria/25 px-1.5 font-bold">{reais(c.valorMensalCentavos)}</span>
                          )}
                          {c.proximoContato && (
                            <span className={`rounded-full px-1.5 font-bold ${atrasado ? "bg-falha/25 text-falha" : "bg-acao/25"}`}>
                              {atrasado ? "Atrasado: " : ""}
                              {c.proximoContato.split("-").reverse().slice(0, 2).join("/")}
                            </span>
                          )}
                        </p>
                      </Link>
                      {c.clinicaId && (
                        <Link
                          href={`/clinicas/${c.clinicaId}`}
                          className="mx-3 mb-1 inline-flex items-center gap-1 rounded-full bg-secundaria/25 px-2 text-xs font-bold hover:bg-secundaria/50"
                        >
                          Clínica: {situacoes[c.clinicaId] ? nomeStatus(situacoes[c.clinicaId]).toLowerCase() : "apagada"}
                        </Link>
                      )}
                      <div className="flex justify-between px-1 pb-1">
                        {i > 0 ? (
                          <form action={acaoMoverEtapa.bind(null, c.id, ETAPAS_CRM[i - 1])}>
                            <button title={`Voltar para ${NOMES_ETAPA[ETAPAS_CRM[i - 1]]}`} className="grid size-7 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2 hover:text-tinta">
                              <ChevronLeft aria-hidden className="size-4" strokeWidth={3} />
                            </button>
                          </form>
                        ) : (
                          <span />
                        )}
                        {i < ETAPAS_CRM.length - 1 && (
                          <form action={acaoMoverEtapa.bind(null, c.id, ETAPAS_CRM[i + 1])}>
                            <button title={`Avançar para ${NOMES_ETAPA[ETAPAS_CRM[i + 1]]}`} className="grid size-7 place-items-center rounded-full text-tinta-suave hover:bg-acao hover:text-[#211d3a]">
                              <ChevronRight aria-hidden className="size-4" strokeWidth={3} />
                            </button>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
