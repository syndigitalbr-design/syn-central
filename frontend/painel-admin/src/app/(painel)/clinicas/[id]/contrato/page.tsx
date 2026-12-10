import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { marcarContratosVistos } from "@/lib/pendencias-cliente";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { contratosDoCliente, listarModelos, podeContratos } from "@/lib/contratos/contratos";
import { acaoCriarContrato } from "../../../contratos/acoes";
import { dataHora, SemAcesso, SeloStatus } from "../../../contratos/comum";

/** Aba Contrato do cliente (03/12/2026): os contratos dele e o botão de criar a partir de um modelo. */
export default async function AbaContrato({ params }: PageProps<"/clinicas/[id]/contrato">) {
  const admin = await exigirAdmin();
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const banco = await db();
  if (!(await podeContratos(banco, admin.id))) return <SemAcesso />;
  const [lista, modelos] = await Promise.all([contratosDoCliente(banco, id), listarModelos(banco)]);
  // 10/12/2026: abriu a aba com o contrato assinado → deixa de ficar vermelha
  const assinados = lista.filter((x) => x.status === "assinado").map((x) => x.id);
  if (assinados.length) await marcarContratosVistos(banco, admin.id, assinados).catch(() => undefined);
  const ativos = modelos.filter((m) => m.ativo);
  const sugerido = ativos.find((m) => m.plano && m.plano === c.plano) ?? ativos.find((m) => !m.plano) ?? ativos[0];

  return (
    <div className="space-y-5">
      <Painel titulo="Novo contrato" faixa="amarelo" descricao="Escolha o modelo. Os campos da SYN já vêm com o plano e o WhatsApp do cliente; depois é só completar e liberar.">
        {ativos.length === 0 ? (
          <p className="text-sm">
            Nenhum modelo ativo. Crie em{" "}
            <Link href="/contratos" className="font-bold underline">
              Contratos
            </Link>
            .
          </p>
        ) : (
          <Formulario acao={acaoCriarContrato.bind(null, id)} textoBotao="Criar contrato" className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-bold">
              Modelo
              <select name="modelo" defaultValue={sugerido?.id} className="mt-1 block rounded-xl border-2 border-contorno bg-superficie px-3 py-2">
                {ativos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome} {m.plano ? `(${m.plano})` : ""}
                  </option>
                ))}
              </select>
            </label>
          </Formulario>
        )}
      </Painel>
      <Painel titulo={`Contratos de ${c.nome}`}>
        {lista.length === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhum contrato ainda.</p>
        ) : (
          <ul className="space-y-2">
            {lista.map((x) => (
              <li key={x.id}>
                <Link href={`/contratos/${x.id}`} className="item-lista flex flex-wrap items-center gap-3 rounded-xl border-2 border-linha p-3">
                  <span className="font-bold">{x.numero}</span>
                  <SeloStatus s={x.status} />
                  <span className="ml-auto text-xs text-tinta-suave">criado {dataHora(x.criadoEm)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Painel>
    </div>
  );
}
