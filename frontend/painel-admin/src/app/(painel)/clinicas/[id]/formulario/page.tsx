import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { dataHora } from "@/lib/formato";
import Link from "next/link";
import { ResponderFormulario } from "@/components/formulario-cliente/responder";
import { fichaAgendaEstrutura, lerFormulario, marcarFormularioLido, lerFormularioPadrao, progresso, respostasEmTexto, type Formulario } from "@/lib/formulario-cliente";
import { FichaAgenda } from "../agenda/ficha";
import { fichaParaCliente } from "@/lib/agenda-config";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { BotoesFormulario } from "./botoes";
import { EditorFormulario } from "./editor";

const NOME_STATUS = { rascunho: "Rascunho (o cliente ainda não vê)", enviado: "Enviado: esperando o cliente responder", respondido: "Respondido pelo cliente" } as const;

/**
 * Cliente → FORMULÁRIO (09/12/2026, pedido do Matheus): a SYN monta (ou gera com IA) as perguntas,
 * envia, e o cliente responde na aba Formulário do painel dele. Qualquer ramo. Ver lib/formulario-cliente.ts.
 */
export default async function AbaFormulario({ params, searchParams }: PageProps<"/clinicas/[id]/formulario">) {
  const { id } = await params;
  const tipo = (await searchParams).tipo === "agenda" ? "agenda" : "geral";
  const c = await clinicaDaRota(id);
  const [f, ficha, padrao, opcoes] = await Promise.all([lerFormulario(await db(), id), lerFormulario(await db(), id, "agenda"), lerFormularioPadrao(await db()), nomesDasOpcoes(await db())]);
  // 10/12/2026: abriu o formulário respondido → a aba deixa de ficar vermelha (já viu o que o cliente mandou)
  if (tipo === "geral" && f?.status === "respondido" && !f.lidoEm) {
    const admin = await exigirAdmin();
    await marcarFormularioLido(await db(), admin.id, id).catch(() => undefined);
  }
  // 10/12/2026: escolhe o tipo (Formulário ou Ficha da agenda); cores neutras: enviado = a vez é do cliente
  const seletor = (
    <nav aria-label="Tipo de formulário" className="flex flex-wrap gap-2">
      {(
        [
          ["geral", "📝 Formulário", f],
          ["agenda", "📅 Ficha da agenda", ficha],
        ] as const
      ).map(([t, nome, x]) => (
        <Link
          key={t}
          href={`/clinicas/${id}/formulario${t === "agenda" ? "?tipo=agenda" : ""}`}
          aria-current={tipo === t ? "page" : undefined}
          className="pilula px-4 text-[15px]"
        >
          {nome}
          <SeloStatus f={x} />
        </Link>
      ))}
    </nav>
  );
  if (tipo === "agenda") {
    const estrutura = ficha ?? { ...fichaAgendaEstrutura(c.nome), status: "rascunho" as const };
    const p = ficha ? progresso(ficha) : { feitas: 0, total: 0 };
    return (
      <div className="space-y-4">
        {seletor}
        <FichaAgenda
          clinicaId={id}
          status={ficha?.status ?? null}
          enviadoEm={ficha?.enviadoEm}
          respondidoEm={ficha?.respondidoEm}
          respondidoPor={ficha?.respondidoPor}
          feitas={p.feitas}
          total={p.total}
          respostas={ficha ? respostasEmTexto(ficha) : ""}
          textoWhatsapp={fichaParaCliente(c.nome)}
        />
        <LerFormulario f={estrutura} titulo={ficha?.respostas ? "Ler a ficha respondida" : "Como o cliente vê a ficha"} />
      </div>
    );
  }
  const prog = f ? progresso(f) : null;
  const temRespostas = !!f?.respostas && Object.keys(f.respostas).length > 0;
  return (
    <div className="space-y-4">
      {seletor}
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
            <details className="mt-3">
              <summary className="cursor-pointer font-bold">Ver as respostas em texto corrido</summary>
              <pre className="mt-2 max-h-[32rem] overflow-auto rounded-xl border-2 border-linha bg-superficie-2 p-3 font-sans text-sm whitespace-pre-wrap">{respostasEmTexto(f)}</pre>
            </details>
          )}
        </Painel>
      ) : (
        <Painel titulo="Formulário do cliente" faixa="roxo" descricao={`Monte as perguntas para ${c.nome} responder no painel dele (aba Formulário): preços, horários, pagamento, jeito de falar… Gere com IA logo abaixo, ou crie seção por seção. Depois clique em Enviar para o cliente.`}>
          <p className="text-sm text-tinta-suave">Ainda não tem formulário.</p>
        </Painel>
      )}
      {temRespostas && f && <LerFormulario f={f} titulo="Ler o formulário respondido" />}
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

/** Selo do tipo: cinza = não enviado, azul = esperando o cliente, verde = respondido (nada vermelho). */
function SeloStatus({ f }: { f: Formulario | null }) {
  if (!f || f.status === "rascunho") return <span className="rounded-full bg-superficie-2 px-2 text-xs font-bold text-tinta-suave">não enviado</span>;
  if (f.status === "enviado") return <span className="rounded-full bg-azul/15 px-2 text-xs font-bold">⏳ com o cliente</span>;
  return <span className="rounded-full bg-ok/20 px-2 text-xs font-bold">✓ respondido</span>;
}

/** O formulário como o cliente vê, com as respostas dele (só leitura). */
function LerFormulario({ f, titulo }: { f: Formulario; titulo: string }) {
  return (
    <Painel titulo={titulo} faixa={f.status === "respondido" ? "verde" : "roxo"} descricao={f.respondidoPor ? `Respostas de ${f.respondidoPor}.` : "Só para ler: nada aqui muda as respostas."}>
      <ResponderFormulario estrutura={f} inicial={f.respostas} />
    </Painel>
  );
}
