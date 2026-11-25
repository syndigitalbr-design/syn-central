import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { FotoClinica } from "@/components/foto-clinica";
import { Cabecalho, Sinal } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import {
  filtrarClinicas,
  listarClinicas,
  STATUS_CLINICA,
} from "@/lib/clinicas";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { limparLixeiraDeVezEmQuando } from "@/lib/orquestracao";
import { reais, telefone } from "@/lib/formato";
import { nomeStatus, sinalModo, sinalWhatsapp } from "@/lib/rotulos";
import { contarIasLigadas, desligadasNaEmergencia } from "@/lib/ia";
import { acaoDesligarTodasIas, acaoReligarDesligadas, acaoSalvarOrdem } from "./acoes";
import { CartaoControle } from "./cartao-controle";
import { DesligarTodasIas } from "./desligar-todas";
import { ListaArrastavel } from "./arrastar";
import { FiltrosClinicas } from "./filtros";

const COR_STATUS: Record<string, string> = {
  ativa: "bg-secundaria",
  implantacao: "bg-acao",
  pausada: "bg-apagado",
};

export default async function Clinicas({
  searchParams,
}: PageProps<"/clinicas">) {
  await exigirAdmin();
  const sp = await searchParams;
  const texto = (v: unknown) => (typeof v === "string" ? v : undefined);
  const banco = await db();
  const nomes = await nomesDasOpcoes(banco);
  const nomeNicho = nomes.area;
  limparLixeiraDeVezEmQuando(banco);
  const todas = await listarClinicas(banco);
  const lista = filtrarClinicas(todas, {
    busca: texto(sp.busca),
    status: texto(sp.status),
    nicho: texto(sp.nicho),
    whatsapp: texto(sp.whatsapp),
    ia: texto(sp.ia),
    ordem: texto(sp.ordem),
  });

  return (
    <>
      <Cabecalho
        titulo="Clientes"
        descricao={`${todas.length} ${todas.length === 1 ? "cliente" : "clientes"}. Verde é funcionando.`}
        acoes={
          <div className="flex flex-wrap items-start justify-end gap-2">
            <DesligarTodasIas
              ligadas={await contarIasLigadas(banco)}
              desligadas={await desligadasNaEmergencia(banco).then((d) => (d ? d.clientes.length + d.recursos.length : 0))}
              desligar={acaoDesligarTodasIas}
              religar={acaoReligarDesligadas}
            />
            <Link href="/clinicas/nova" className="botao botao-primario">
              <Plus aria-hidden className="size-4" strokeWidth={3} /> Novo
              cliente
            </Link>
          </div>
        }
      />

      {/* Controle: área interna da SYN, sempre fixa no topo */}
      <CartaoControle />

      {todas.length > 0 && (
        <Suspense>
          <FiltrosClinicas
            nichos={nomes.da("area").map((o) => [o.valor, o.nome])}
            status={STATUS_CLINICA.map(([v, t]) => [v, t])}
          />
        </Suspense>
      )}

      {todas.length === 0 ? (
        <div className="rounded-painel border-2 border-dashed border-linha-forte bg-superficie/60 px-6 py-14 text-center">
          <p className="font-titulo text-lg font-semibold">
            Nenhum cliente ainda
          </p>
          <p className="mx-auto mt-1 max-w-sm text-tinta-suave">
            Cadastre o primeiro cliente para conectar o WhatsApp dele e ligar a
            IA.
          </p>
        </div>
      ) : lista.length === 0 ? (
        <div className="rounded-painel border-2 border-dashed border-linha-forte bg-superficie/60 px-6 py-10 text-center text-tinta-suave">
          Nenhum cliente com esses filtros.
        </div>
      ) : (
        <>
          {lista.length !== todas.length && (
            <p className="mb-2 text-sm text-tinta-suave">
              Mostrando {lista.length} de {todas.length}.
            </p>
          )}
          {/* @container: a linha se ajusta à largura da LISTA (o menu lateral também ocupa espaço) */}
          <ListaArrastavel
            ativo={
              !["busca", "status", "nicho", "whatsapp", "ia", "ordem"].some(
                (k) => texto(sp[k]),
              )
            }
            salvar={acaoSalvarOrdem}
            itens={lista.map((c) => {
              const [estadoWa, textoWa] = sinalWhatsapp[c.whatsapp];
              return {
                id: c.id,
                nome: c.nome,
                conteudo: (
                  <Link
                    href={`/clinicas/${c.id}`}
                    className="item-lista flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 @4xl:flex-nowrap"
                  >
                    <FotoClinica
                      nome={c.nome}
                      foto={c.foto}
                      tamanho="size-11"
                      texto="text-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-titulo text-lg font-bold">
                          {c.nome}
                        </span>
                        <span
                          className={`whitespace-nowrap rounded-full border-2 border-contorno px-2 text-xs font-bold text-[#211d3a] ${COR_STATUS[c.status]}`}
                        >
                          {nomeStatus(c.status)}
                        </span>
                      </p>
                      <p className="truncate text-sm text-tinta-suave">
                        {[
                          nomeNicho(c.nicho),
                          c.responsavel,
                          c.numeroWhatsapp ? telefone(c.numeroWhatsapp) : null,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                        {c.mensalidade > 0 && (
                          <span className="font-bold text-tinta">
                            {" "}
                            {reais(c.mensalidade)}/mês
                          </span>
                        )}
                      </p>
                    </div>
                    {/* lista estreita: os sinais descem para baixo do nome; larga: ficam à direita */}
                    <div className="flex w-full flex-wrap gap-x-5 gap-y-1 @md:pl-[60px] @4xl:w-auto @4xl:shrink-0 @4xl:pl-0">
                      <Sinal
                        estado={estadoWa}
                        rotulo={`WhatsApp: ${textoWa.toLowerCase()}`}
                      />
                      <Sinal
                        estado={c.telegram ? "ok" : "apagado"}
                        rotulo={c.telegram ? "Telegram" : "Sem Telegram"}
                      />
                      <Sinal
                        estado={sinalModo[c.modo][0]}
                        rotulo={sinalModo[c.modo][1]}
                      />
                    </div>
                  </Link>
                ),
              };
            })}
          />
        </>
      )}
    </>
  );
}
