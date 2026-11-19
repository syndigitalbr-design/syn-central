import Link from "next/link";
import { Cabecalho, Sinal } from "@/components/ui";
import { db } from "@/db";
import { rotuloDaAcao } from "@/lib/acoes";
import {
  lerFiltroArquivo,
  listarArquivo,
  listarQuem,
  listarRecentes,
  RECENTES,
  totalNoArquivo,
  type LinhaAuditoria,
} from "@/lib/auditoria-lista";
import { exigirAdmin } from "@/lib/auth/sessao";
import { dataHora } from "@/lib/formato";
import { FiltroArquivo } from "./filtro";

const dataBr = (dia: string) => dia.split("-").reverse().join("/");

/**
 * Auditoria (item G da lista A–L): "Recentes" = os 100 últimos registros; "Arquivo" = o resto
 * (continua no banco), com filtros por semana, mês, dia, período e quem fez.
 */
export default async function Auditoria({ searchParams }: PageProps<"/auditoria">) {
  await exigirAdmin();
  const sp = await searchParams;
  const banco = await db();
  const arquivo = sp.ver === "arquivo";
  const [noArquivo, pessoas] = await Promise.all([totalNoArquivo(banco), listarQuem(banco)]);
  const filtro = lerFiltroArquivo(sp);
  const { linhas, temMais } = arquivo ? await listarArquivo(banco, filtro) : { linhas: await listarRecentes(banco), temMais: false };

  const linkPagina = (p: number) => {
    const q = new URLSearchParams({ ver: "arquivo", modo: filtro.modo, ...filtro.valores, p: String(p) });
    if (filtro.quem) q.set("quem", filtro.quem);
    return `/auditoria?${q}`;
  };

  return (
    <>
      <Cabecalho titulo="Auditoria" descricao="Tudo o que foi feito no painel, por quem e quando. Tentativas que falharam também aparecem." />

      <nav aria-label="Partes da Auditoria" className="mb-3 flex flex-wrap gap-1.5">
        <Link href="/auditoria" aria-current={arquivo ? undefined : "page"} className="pilula">
          Recentes ({RECENTES} últimos)
        </Link>
        <Link href="/auditoria?ver=arquivo" aria-current={arquivo ? "page" : undefined} className="pilula">
          Arquivo ({noArquivo.toLocaleString("pt-BR")})
        </Link>
      </nav>

      {arquivo && (
        <div className="cartao mb-3 space-y-2 px-4 py-3">
          <FiltroArquivo modo={filtro.modo} valores={filtro.valores} quem={filtro.quem} pessoas={pessoas} />
          <p className="text-sm text-tinta-suave">
            De {dataBr(filtro.periodo.de)} a {dataBr(filtro.periodo.ate)}
            {filtro.quem ? ` · feito por ${pessoas.find((p) => p.id === filtro.quem)?.nome ?? "?"}` : ""} · fora dos {RECENTES} recentes
            {filtro.pagina > 1 ? ` · página ${filtro.pagina}` : ""}
          </p>
        </div>
      )}

      <Tabela linhas={linhas} vazio={arquivo ? "Nada no arquivo nesse período." : "Nada feito no painel ainda."} />

      {arquivo && (filtro.pagina > 1 || temMais) && (
        <div className="mt-3 flex gap-2">
          {filtro.pagina > 1 && (
            <Link href={linkPagina(filtro.pagina - 1)} className="botao botao-secundario px-3 py-1 text-sm">
              ← Mais novos
            </Link>
          )}
          {temMais && (
            <Link href={linkPagina(filtro.pagina + 1)} className="botao botao-secundario px-3 py-1 text-sm">
              Mais antigos →
            </Link>
          )}
        </div>
      )}
    </>
  );
}

function Tabela({ linhas, vazio }: { linhas: LinhaAuditoria[]; vazio: string }) {
  if (linhas.length === 0) return <p className="cartao px-4 py-6 text-center text-tinta-suave">{vazio}</p>;
  return (
    <div className="cartao overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[15px]">
        <thead className="border-b-2 border-contorno text-sm text-tinta-suave">
          <tr>
            <th className="px-4 py-3 font-bold">Quando</th>
            <th className="px-4 py-3 font-bold">Quem</th>
            <th className="px-4 py-3 font-bold">O quê</th>
            <th className="px-4 py-3 font-bold">Onde</th>
            <th className="px-4 py-3 font-bold">Resultado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-linha">
          {linhas.map((l) => (
            <tr key={l.id} className="item-lista">
              <td className="whitespace-nowrap px-4 py-2.5 text-tinta-suave">{dataHora(l.criadoEm)}</td>
              <td className="px-4 py-2.5">{l.admin ?? "Sistema"}</td>
              <td className="px-4 py-2.5">{rotuloDaAcao(l.acao)}</td>
              <td className="px-4 py-2.5 text-tinta-suave">{l.clinica ?? (l.alvo?.includes("@") ? l.alvo : "")}</td>
              <td className="px-4 py-2.5">
                <Sinal estado={l.sucesso ? "ok" : "falha"} rotulo={l.sucesso ? "Feito" : "Falhou"} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
