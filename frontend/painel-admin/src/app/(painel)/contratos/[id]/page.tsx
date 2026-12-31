import Link from "next/link";
import { Download, Printer } from "lucide-react";
import { EnviarArquivo } from "@/components/enviar-arquivo";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Cabecalho, Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { marcarContratosVistos } from "@/lib/pendencias-cliente";
import { abrirContrato, CAMPOS_CLIENTE, camposDaSyn, contratoEmHtml, podeContratos } from "@/lib/contratos/contratos";
import { acaoCamposContrato, acaoCancelarContrato, acaoExcluirRascunho, acaoLiberarContrato } from "../acoes";
import { dataHora, Etapas, SeloStatus, SemAcesso, tamanho, TextoContrato } from "../comum";

const LONGOS = new Set(["LISTA DE RECURSOS DO PLANO"]);

/** Um contrato: campos da SYN, dados do cliente, texto, arquivos e as ações de cada etapa. */
export default async function Contrato({ params }: PageProps<"/contratos/[id]">) {
  const admin = await exigirAdmin();
  const banco = await db();
  if (!(await podeContratos(banco, admin.id))) return <SemAcesso />;
  const { id } = await params;
  const c = await abrirContrato(banco, id);
  // 10/12/2026: abriu o contrato assinado → a aba Contrato do cliente deixa de ficar vermelha
  if (c.status === "assinado") await marcarContratosVistos(banco, admin.id, [id]).catch(() => undefined);
  const campos = camposDaSyn(c.modelo);
  const editavel = c.status === "rascunho" || c.status === "aguardando_cliente";

  return (
    <>
      <Cabecalho titulo={`Contrato ${c.numero}`} descricao={c.clienteNome} />
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <SeloStatus s={c.status} />
          <Etapas s={c.status} />
          {c.clinicaId && (
            <Link href={`/clinicas/${c.clinicaId}/contrato`} className="text-sm font-bold underline">
              Abrir o cliente
            </Link>
          )}
          <a href={`/contrato-impressao/${c.id}`} target="_blank" rel="noopener noreferrer" className="botao botao-secundario ml-auto inline-flex items-center gap-2 px-3 py-1.5 text-sm">
            <Printer aria-hidden className="size-4" /> Ver para imprimir / salvar PDF
          </a>
        </div>

        {c.faltando.length > 0 && c.status !== "cancelado" && (
          <p className="rounded-xl border-2 border-atencao bg-atencao/15 p-3 text-sm">
            <b>Faltando no texto:</b> {c.faltando.join(", ")}.
          </p>
        )}

        <div className="grid items-start gap-5 xl:grid-cols-[1fr_1.2fr]">
          <div className="space-y-5">
            <Painel titulo="Campos da SYN" faixa="amarelo" descricao={editavel ? "Preencha antes de liberar (dá para ajustar até o cliente enviar)." : "Travados: o cliente já preencheu."}>
              <Formulario acao={acaoCamposContrato.bind(null, c.id, campos)} textoBotao="Salvar campos" className="space-y-3">
                {campos.map((k) =>
                  LONGOS.has(k) ? (
                    <AreaTexto key={k} rotulo={k} name={k} rows={4} defaultValue={c.camposSyn[k] ?? ""} disabled={!editavel} />
                  ) : (
                    <Campo key={k} rotulo={k} name={k} defaultValue={c.camposSyn[k] ?? ""} disabled={!editavel} maxLength={2000} />
                  ),
                )}
              </Formulario>
            </Painel>

            <Painel titulo="Próximo passo" faixa="verde">
              <div className="space-y-3 text-sm">
                {c.status === "rascunho" && (
                  <>
                    <p>Quando os campos estiverem certos, libere: o cliente passa a ver o contrato no painel dele (clientes.syngroup.online → Contrato) e o grupo é avisado.</p>
                    <Formulario acao={acaoLiberarContrato.bind(null, c.id)} textoBotao="Liberar para o cliente preencher" confirmar="Liberar este contrato para o cliente?" />
                  </>
                )}
                {c.status === "aguardando_cliente" && <p>Esperando o cliente preencher os dados e enviar (liberado em {dataHora(c.liberadoEm)}).</p>}
                {c.status === "preenchido" && (
                  <p>
                    O cliente preencheu em {dataHora(c.preenchidoEm)}. Agora ele baixa o PDF, assina no gov.br e envia pelo painel. Se ele mandar por outro lugar, envie você aqui em
                    “Contrato assinado”.
                  </p>
                )}
                {c.status === "assinado" && <p className="font-bold text-ok">Assinado em {dataHora(c.assinadoEm)}.</p>}
                {c.status !== "assinado" && c.status !== "cancelado" && (
                  <Formulario acao={acaoCancelarContrato.bind(null, c.id)} textoBotao="Cancelar contrato" variante="discreto" confirmar="Cancelar este contrato? Não dá para desfazer." />
                )}
              </div>
            </Painel>

            {c.status === "rascunho" && (
              <Painel titulo="Excluir rascunho" descricao="Apaga este rascunho de vez, com os campos preenchidos e os anexos. O cliente ainda não viu nada dele.">
                <Formulario
                  acao={acaoExcluirRascunho.bind(null, c.id)}
                  textoBotao="Excluir rascunho"
                  textoEnviando="Excluindo…"
                  variante="perigo"
                  confirmar={`Excluir o rascunho ${c.numero}, de ${c.clienteNome}? Não dá para desfazer.`}
                  semRascunho
                />
              </Painel>
            )}

            <Painel titulo="Dados do cliente" descricao="Preenchidos pelo próprio cliente.">
              {Object.keys(c.camposCliente).length === 0 ? (
                <p className="text-sm text-tinta-suave">Ainda não preenchidos.</p>
              ) : (
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  {CAMPOS_CLIENTE.map(([k, rotulo]) => (
                    <div key={k}>
                      <dt className="text-xs text-tinta-suave">{rotulo}</dt>
                      <dd className="font-bold">{c.camposCliente[k] || "—"}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Painel>

            <Painel titulo="Arquivos" faixa="roxo" descricao="Tudo fica cifrado. Pode ser PDF, Word, imagem ou qualquer arquivo (até 10 MB).">
              <ul className="mb-4 space-y-2 text-sm">
                {c.arquivos.length === 0 && <li className="text-tinta-suave">Nenhum arquivo ainda.</li>}
                {c.arquivos.map((a) => (
                  <li key={a.id} className={`flex flex-wrap items-center gap-2 rounded-xl border-2 p-2 ${a.papel === "assinado" ? "border-ok bg-ok/10" : "border-linha"}`}>
                    <span className="min-w-0 flex-1 font-bold break-all">{a.nome}</span>
                    <span className="text-xs text-tinta-suave">
                      {a.papel === "assinado" ? "assinado" : "anexo"} · {a.enviadoPor === "cliente" ? "enviado pelo cliente" : "SYN"} · {tamanho(a.bytes)} · {dataHora(a.criadoEm)}
                    </span>
                    <a href={`/api/contratos/arquivo/${a.id}`} className="inline-flex items-center gap-1 font-bold underline">
                      <Download aria-hidden className="size-4" /> Baixar
                    </a>
                  </li>
                ))}
              </ul>
              <div className="grid gap-4 sm:grid-cols-2">
                <EnviarArquivo url={`/api/contratos/${c.id}/arquivos`} rotulo="Anexo (qualquer arquivo)" campos={{ papel: "anexo" }} botao="Guardar anexo" />
                {(c.status === "preenchido" || c.status === "assinado") && (
                  <EnviarArquivo url={`/api/contratos/${c.id}/arquivos`} rotulo="Contrato assinado (PDF do gov.br)" accept="application/pdf" campos={{ papel: "assinado" }} botao="Guardar assinado" />
                )}
              </div>
            </Painel>
          </div>

          <Painel titulo="Texto do contrato" descricao={c.status === "preenchido" || c.status === "assinado" ? "Versão final, congelada quando o cliente enviou." : "Prévia com o que já foi preenchido."}>
            <div className="max-h-[80vh] overflow-y-auto rounded-xl bg-white p-5 text-[#1b1b1b]">
              <TextoContrato html={contratoEmHtml(c.texto)} />
            </div>
          </Painel>
        </div>
      </div>
    </>
  );
}
