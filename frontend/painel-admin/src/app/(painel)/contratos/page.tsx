import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Cabecalho, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { PLANOS_PAINEL } from "@/lib/cliente/planos";
import { CAMPOS_SYN_FIXOS, lerDadosSyn, listarModelos, podeContratos, todosContratos } from "@/lib/contratos/contratos";
import { acaoDadosSyn, acaoSalvarModelo } from "./acoes";
import { dataHora, SeloStatus, SemAcesso } from "./comum";

function SeletorPlano({ valor }: { valor?: string | null }) {
  return (
    <label className="block text-sm font-bold">
      Para qual plano
      <select name="plano" defaultValue={valor ?? ""} className="mt-1 block w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2">
        <option value="">Qualquer plano</option>
        {PLANOS_PAINEL.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * CONTRATOS (03/12/2026): lista de todos os contratos, os modelos (texto do contrato com os campos
 * [ASSIM]) e os dados fixos da SYN. Tudo cifrado no banco. Ver src/lib/contratos/contratos.ts.
 */
export default async function Contratos() {
  const admin = await exigirAdmin();
  const banco = await db();
  if (!(await podeContratos(banco, admin.id))) {
    return (
      <>
        <Cabecalho titulo="Contratos" />
        <SemAcesso />
      </>
    );
  }
  const [lista, modelos, dadosSyn] = await Promise.all([todosContratos(banco), listarModelos(banco), lerDadosSyn(banco)]);
  const conta = (s: string) => lista.filter((c) => c.status === s).length;

  return (
    <>
      <Cabecalho titulo="Contratos" descricao="Os contratos de cada cliente, do rascunho até a assinatura no gov.br. Tudo fica cifrado: nem quem copiar o banco consegue ler." />
      <div className="space-y-5">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["1. A SYN preenche", "Em Clientes → cliente → Contrato, crie a partir de um modelo e preencha plano, valores e prazos."],
            ["2. O cliente preenche", "Libere: o cliente lê no painel dele, põe os dados da empresa e de quem assina, e envia."],
            ["3. Assinatura no gov.br", "O cliente baixa o PDF, assina grátis no gov.br e envia o PDF assinado pelo painel."],
            ["4. Pronto", "O contrato fica Assinado, guardado cifrado, e o grupo do cliente é avisado em cada passo."],
          ].map(([t, d]) => (
            <li key={t} className="cartao p-3">
              <p className="font-extrabold">{t}</p>
              <p className="mt-1 text-sm text-tinta-suave">{d}</p>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap gap-2 text-sm">
          {(
            [
              ["Esperando o cliente", conta("aguardando_cliente"), "border-atencao"],
              ["Falta assinar", conta("preenchido"), "border-atencao"],
              ["Assinados", conta("assinado"), "border-ok"],
              ["Cancelados", conta("cancelado"), "border-falha"],
            ] as const
          ).map(([n, v, cor]) => (
            <span key={n} className={`rounded-full border-2 bg-superficie px-3 py-1 ${cor}`}>
              <b className="tabular-nums">{v}</b> {n}
            </span>
          ))}
        </div>

        <Painel titulo={`Todos os contratos (${lista.length})`} faixa="amarelo">
          {lista.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhum contrato ainda. Abra um cliente em Clientes e use a aba Contrato.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b-2 border-contorno text-tinta-suave">
                  <tr>
                    {["Número", "Cliente", "Situação", "Criado", "Preenchido", "Assinado"].map((h) => (
                      <th key={h} className="px-2 py-2 font-bold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {lista.map((c) => (
                    <tr key={c.id} className="item-lista relative">
                      <td className="px-2 py-2 font-bold">
                        <Link href={`/contratos/${c.id}`} className="after:absolute after:inset-0 hover:underline">
                          {c.numero}
                        </Link>
                      </td>
                      <td className="px-2 py-2">{c.clienteNome}</td>
                      <td className="px-2 py-2">
                        <SeloStatus s={c.status} />
                      </td>
                      <td className="px-2 py-2 tabular-nums">{dataHora(c.criadoEm)}</td>
                      <td className="px-2 py-2 tabular-nums">{dataHora(c.preenchidoEm)}</td>
                      <td className="px-2 py-2 tabular-nums">{dataHora(c.assinadoEm)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Painel>

        <Painel titulo="Dados da SYN" faixa="roxo" descricao="Aparecem em todo contrato (quem contrata é a SYN). Ficam cifrados.">
          <Formulario acao={acaoDadosSyn} textoBotao="Salvar dados da SYN" className="grid gap-3 sm:grid-cols-2">
            {CAMPOS_SYN_FIXOS.map(([c, rotulo]) => (
              <Campo key={c} rotulo={rotulo} name={c} defaultValue={dadosSyn[c] ?? ""} maxLength={300} />
            ))}
          </Formulario>
        </Painel>

        <Painel
          titulo="Modelos de contrato"
          faixa="verde"
          descricao="O texto do contrato. Os campos entre colchetes, como [NOME DO PLANO], são preenchidos pela SYN em cada contrato; os do cliente ([CNPJ OU CPF DO CLIENTE] etc.) ele mesmo preenche. Mudar um modelo não muda os contratos já criados."
        >
          <div className="space-y-3">
            {modelos.map((m) => (
              <details key={m.id} className={`rounded-xl border-2 p-3 ${m.ativo ? "border-ok" : "border-linha"}`}>
                <summary className="cursor-pointer font-bold">
                  {m.nome} <span className="text-xs font-normal text-tinta-suave">· versão {m.versao} · {m.plano || "qualquer plano"} {m.ativo ? "" : "· desativado"}</span>
                </summary>
                <Formulario key={`${m.id}${m.versao}`} acao={acaoSalvarModelo.bind(null, m.id)} textoBotao="Salvar modelo" className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Campo rotulo="Nome" name="nome" defaultValue={m.nome} required maxLength={120} />
                    <SeletorPlano valor={m.plano} />
                  </div>
                  <AreaTexto rotulo="Texto do contrato (Markdown: ## título, **negrito**, linha em branco = novo parágrafo)" name="conteudo" rows={18} defaultValue={m.conteudo} />
                  <label className="flex items-center gap-2 text-sm font-bold">
                    <input type="checkbox" name="ativo" defaultChecked={m.ativo} className="size-4" /> Ativo (aparece para criar contratos novos)
                  </label>
                </Formulario>
              </details>
            ))}
            <details className="rounded-xl border-2 border-dashed border-linha p-3">
              <summary className="cursor-pointer font-bold">+ Novo modelo</summary>
              <Formulario key={modelos.length} acao={acaoSalvarModelo.bind(null, null)} textoBotao="Criar modelo" className="mt-3 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo rotulo="Nome" name="nome" required maxLength={120} placeholder="ex.: Contrato ELITE" />
                  <SeletorPlano />
                </div>
                <AreaTexto rotulo="Texto do contrato" name="conteudo" rows={12} placeholder="Cole aqui o texto. Use [CAMPO] onde algo deve ser preenchido." />
              </Formulario>
            </details>
          </div>
        </Painel>
      </div>
    </>
  );
}
