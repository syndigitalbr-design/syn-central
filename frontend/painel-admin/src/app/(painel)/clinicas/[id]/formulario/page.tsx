import { Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { dataHora } from "@/lib/formato";
import { lerFormulario, lerFormularioPadrao, progresso, respostasEmTexto } from "@/lib/formulario-cliente";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { BotoesFormulario } from "./botoes";
import { EditorFormulario } from "./editor";

const NOME_STATUS = { rascunho: "Rascunho (o cliente ainda não vê)", enviado: "Enviado: esperando o cliente responder", respondido: "Respondido pelo cliente" } as const;

/**
 * Cliente → FORMULÁRIO (09/12/2026, pedido do Matheus): a SYN monta (ou gera com IA) as perguntas,
 * envia, e o cliente responde na aba Formulário do painel dele. Qualquer ramo. Ver lib/formulario-cliente.ts.
 */
export default async function AbaFormulario({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const [f, padrao, opcoes] = await Promise.all([lerFormulario(await db(), id), lerFormularioPadrao(await db()), nomesDasOpcoes(await db())]);
  const prog = f ? progresso(f) : null;
  const temRespostas = !!f?.respostas && Object.keys(f.respostas).length > 0;
  return (
    <div className="space-y-4">
      {f ? (
        <Painel
          titulo={f.titulo}
          faixa={f.status === "respondido" ? "verde" : f.status === "enviado" ? "amarelo" : "roxo"}
          descricao={`${NOME_STATUS[f.status]}${f.enviadoEm ? ` · enviado em ${dataHora(new Date(f.enviadoEm))}` : ""}${f.respondidoEm ? ` · respondido em ${dataHora(new Date(f.respondidoEm))}${f.respondidoPor ? ` por ${f.respondidoPor}` : ""}` : ""}`}
        >
          {prog && prog.total > 0 && (
            <div className="mb-3">
              <p className="text-sm font-bold">
                {prog.feitas} de {prog.total} perguntas respondidas
              </p>
              <div className="mt-1 h-3 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2">
                <div className="h-full bg-ok" style={{ width: `${(prog.feitas / prog.total) * 100}%` }} />
              </div>
            </div>
          )}
          <BotoesFormulario clinicaId={id} enviado={f.status !== "rascunho"} temRespostas={temRespostas} texto={temRespostas ? respostasEmTexto(f) : ""} />
          {temRespostas && (
            <details className="mt-3" open={f.status === "respondido"}>
              <summary className="cursor-pointer font-bold">Ver as respostas</summary>
              <pre className="mt-2 max-h-[32rem] overflow-auto rounded-xl border-2 border-linha bg-superficie-2 p-3 font-sans text-sm whitespace-pre-wrap">{respostasEmTexto(f)}</pre>
            </details>
          )}
        </Painel>
      ) : (
        <Painel titulo="Formulário do cliente" faixa="roxo" descricao={`Monte as perguntas para ${c.nome} responder no painel dele (aba Formulário): preços, horários, pagamento, jeito de falar… Gere com IA logo abaixo, ou crie seção por seção. Depois clique em Enviar para o cliente.`}>
          <p className="text-sm text-tinta-suave">Ainda não tem formulário.</p>
        </Painel>
      )}
      <EditorFormulario
        clinicaId={id}
        inicial={f ? { titulo: f.titulo, intro: f.intro, secoes: f.secoes } : null}
        padrao={padrao}
        nicho={opcoes.area(c.nicho ?? "")}
        nichos={opcoes.todas.filter((o) => o.lista === "area").map((o) => o.nome)}
      />
    </div>
  );
}
