import { Download, ExternalLink, FileSignature, Printer } from "lucide-react";
import { EnviarArquivo } from "@/components/enviar-arquivo";
import { Formulario } from "@/components/formulario";
import { Campo } from "@/components/ui";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { abrirContrato, CAMPOS_CLIENTE, contratoEmHtml, contratosVisiveisAoCliente, NOMES_STATUS } from "@/lib/contratos/contratos";
import { CabecalhoTela } from "../ui";
import { acaoPreencherContrato } from "./acoes";

const GOVBR = "https://www.gov.br/governodigital/pt-br/identidade/assinatura-eletronica";

/**
 * CONTRATO no painel do cliente (03/12/2026): ler o contrato do plano, preencher os dados da empresa
 * e de quem assina, baixar em PDF, assinar no gov.br e enviar o PDF assinado. Só o da empresa da sessão.
 */
export default async function ContratoCliente() {
  const c = await exigirCliente();
  const banco = await db();
  const lista = await contratosVisiveisAoCliente(banco, c.clinicaId);
  const atual = lista[0] ? await abrirContrato(banco, lista[0].id) : null;

  return (
    <div>
      <CabecalhoTela titulo="Contrato" subtitulo="Leia, preencha os seus dados e assine pelo gov.br, de graça e sem sair de casa." />
      {!atual ? (
        <div className="flex items-center gap-3 rounded-2xl border border-linha bg-superficie p-6 text-sm text-tinta-media">
          <FileSignature aria-hidden className="size-6 shrink-0" /> Assim que a SYN preparar o seu contrato, ele aparece aqui.
        </div>
      ) : (
        <div className="space-y-5">
          <ol className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["1", "Preencha os dados", atual.status === "aguardando_cliente"],
                ["2", "Assine no gov.br", atual.status === "preenchido"],
                ["3", "Envie o PDF assinado", atual.status === "preenchido"],
              ] as const
            ).map(([n, t, agora]) => (
              <li key={n} className={`rounded-2xl border p-4 ${atual.status === "assinado" ? "border-ok bg-ok/10" : agora ? "border-azul bg-azul/10" : "border-linha bg-superficie"}`}>
                <p className="text-2xl font-semibold">{n}</p>
                <p className="text-sm font-medium">{t}</p>
              </li>
            ))}
          </ol>
          <p className="text-sm">
            Contrato <b>{atual.numero}</b> · <b>{NOMES_STATUS[atual.status]}</b>
          </p>

          {atual.status === "aguardando_cliente" && (
            <section className="rounded-2xl border border-linha bg-superficie p-5">
              <h2 className="mb-1 text-base font-semibold">Seus dados para o contrato</h2>
              <p className="mb-4 text-sm text-tinta-media">Confira com calma: depois de enviar, o texto do contrato fica fechado.</p>
              <Formulario acao={acaoPreencherContrato.bind(null, atual.id)} textoBotao="Enviar meus dados" className="grid gap-3 sm:grid-cols-2" confirmar="Enviar os dados? Depois disso o contrato fica fechado para assinatura.">
                {CAMPOS_CLIENTE.map(([k, rotulo, ajuda]) => (
                  <Campo key={k} rotulo={rotulo} ajuda={ajuda} name={k} required maxLength={300} defaultValue={atual.camposCliente[k] ?? ""} />
                ))}
              </Formulario>
            </section>
          )}

          {(atual.status === "preenchido" || atual.status === "assinado") && (
            <section className="space-y-4 rounded-2xl border border-linha bg-superficie p-5">
              <h2 className="text-base font-semibold">{atual.status === "assinado" ? "Contrato assinado ✅" : "Assinar o contrato"}</h2>
              <div className="flex flex-wrap gap-3">
                <a href={`/imprimir-contrato/${atual.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-linha px-4 py-2 text-sm font-medium">
                  <Printer aria-hidden className="size-4" /> Baixar em PDF
                </a>
                <a href={GOVBR} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-linha px-4 py-2 text-sm font-medium">
                  <ExternalLink aria-hidden className="size-4" /> Como assinar no gov.br
                </a>
              </div>
              {atual.status === "preenchido" && (
                <>
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-tinta-media">
                    <li>Clique em “Baixar em PDF” e salve o arquivo.</li>
                    <li>Entre no gov.br (assinador.iti.br), envie o PDF e assine com a sua conta gov.br.</li>
                    <li>Baixe o PDF assinado e envie aqui embaixo.</li>
                  </ol>
                  <EnviarArquivo url={`/api/portal/contrato/${atual.id}`} rotulo="PDF assinado" accept="application/pdf" botao="Enviar contrato assinado" />
                </>
              )}
              {atual.arquivos.length > 0 && (
                <ul className="space-y-2 text-sm">
                  {atual.arquivos.map((a) => (
                    <li key={a.id}>
                      <a href={`/api/portal/contrato/arquivo/${a.id}`} className="inline-flex items-center gap-2 font-medium underline">
                        <Download aria-hidden className="size-4" /> {a.nome}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="rounded-2xl border border-linha bg-white p-6 text-[#1b1b1b]">
            <div className="texto-contrato max-h-[70vh] overflow-y-auto" dangerouslySetInnerHTML={{ __html: contratoEmHtml(atual.texto) }} />
          </section>
        </div>
      )}
    </div>
  );
}
