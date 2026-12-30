import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { TestarReservas } from "@/components/reservas/testar";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { TIPOS_AVISO } from "@/lib/avisos-grupo";
import { lerConversaTeste } from "@/lib/conversa-teste";
import { gruposDeAviso } from "@/lib/grupos-cliente";
import type { ConfigReservas } from "@/lib/reservas";
import { anotarPedeTelefone } from "@/lib/reservas-grupo-ia";
import { chaveTesteReservas, lerAnotarSimulado, lerGrupoSimulado } from "@/lib/reservas-teste";
import { CriarGrupo } from "../grupos/criar";
import { acaoApagarGrupo } from "../grupos/acoes";
import { acaoAnotarTelefone, acaoReservaModo, acaoTesteAnotar, acaoTesteGrupo, acaoTesteMensagem, acaoTesteRecomecar } from "./acoes";

/** Reservas → os 3 passos (18/12/2026): testar, criar o grupo de verdade e ligar para os clientes. */
export async function PassosReservas({ clinicaId, nome, cfg }: { clinicaId: string; nome: string; cfg: ConfigReservas }) {
  const banco = await db();
  const [grupos, simulado, pedeTelefone] = await Promise.all([gruposDeAviso(banco, clinicaId), lerGrupoSimulado(banco, clinicaId), anotarPedeTelefone(banco, clinicaId)]);
  const grupo = grupos.find((g) => g.ligado && g.avisos.includes(TIPOS_AVISO.reserva.nome));
  const grupoAnotar = grupos.find((g) => g.modelo === "anotar");
  const modo = (qual: "ligado" | "teste" | "desligado") => acaoReservaModo.bind(null, clinicaId, qual);
  return (
    <>
      <Painel titulo="1. Teste aqui, sem usar o WhatsApp" descricao="Escreva no celular da esquerda como se fosse um cliente. Quando a IA fechar a reserva, o aviso aparece no grupo da direita.">
        <TestarReservas
          nome={nome}
          conversa={lerConversaTeste(chaveTesteReservas(clinicaId))}
          grupo={simulado}
          anotar={lerAnotarSimulado(clinicaId)}
          enviar={acaoTesteMensagem.bind(null, clinicaId)}
          escrever={acaoTesteGrupo.bind(null, clinicaId)}
          escreverAnotar={acaoTesteAnotar.bind(null, clinicaId)}
          recomecar={acaoTesteRecomecar.bind(null, clinicaId)}
        />
      </Painel>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Painel titulo={`2. Grupo de verdade no WhatsApp${grupo ? " ✅" : ""}`} descricao={grupo ? undefined : "Gostou do teste? Crie o grupo original: ele recebe os mesmos avisos do grupo simulado."}>
          {grupo ? (
            <div className="space-y-2 text-sm">
              <p>
                Pronto: os avisos vão para <b>{grupo.nome}</b>. Os testes do passo 1 também chegam lá, marcados com 🧪 TESTE.
              </p>
              <p className="text-tinta-suave">
                Quem cria e manda os avisos é o WhatsApp de {nome}. Breno e Matheus são administradores: os garçons vocês colocam pelo celular.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`/clinicas/${clinicaId}/conversas?lista=grupos`} className="font-bold underline">
                  Ver a conversa do grupo
                </Link>
                <Formulario
                  acao={acaoApagarGrupo.bind(null, clinicaId, grupo.id)}
                  textoBotao="Apagar o grupo"
                  textoEnviando="Apagando no WhatsApp…"
                  variante="perigo"
                  className=""
                  semRascunho
                  confirmar={`Apagar o grupo "${grupo.nome}"? O WhatsApp de ${nome} tira todo mundo e sai dele. Depois dá para criar de novo aqui.`}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <CriarGrupo clinicaId={clinicaId} nomeCliente={nome} modelo="reservas" pessoas={[]} numerosSyn={[]} padraoSyn={null} linkPessoas={null} textoBotao="Criar o grupo de verdade" />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t-2 border-dashed border-linha pt-3">
                <Link href="/controle/grupos" className="font-bold underline">
                  Já tenho um grupo: ligar ele
                </Link>
              </div>
            </div>
          )}
        </Painel>
        <Painel
          titulo={`2b. Grupo para a equipe anotar reservas${grupoAnotar ? " ✅" : ""}`}
          descricao="Os garçons mandam a reserva aqui, por escrito ou por áudio, do jeito que quiserem. A IA lança no painel e o aviso vai para o grupo de Reservas (passo 2). Faltou algo, ela pergunta. Para mudar, é só escrever: “aumenta 5 lugares na reserva da Carla”. Para cancelar, é só pedir e dizer o dia: a IA lista as reservas dele e a pessoa escolhe. Para só ver, peça as reservas do dia. Outro assunto, ela não responde."
        >
          <div className="space-y-3 text-sm">
            {grupoAnotar ? (
              <>
                <p>
                  Pronto: <b>{grupoAnotar.nome}</b>. {grupo ? "Cada reserva lançada ali chega no grupo de Reservas com quem anotou." : "Crie também o grupo de Reservas (passo 2) para os avisos chegarem."}
                </p>
                <Formulario
                  acao={acaoApagarGrupo.bind(null, clinicaId, grupoAnotar.id)}
                  textoBotao="Apagar o grupo Anotar reservas"
                  textoEnviando="Apagando no WhatsApp…"
                  variante="perigo"
                  className=""
                  semRascunho
                  confirmar={`Apagar o grupo "${grupoAnotar.nome}"? O WhatsApp de ${nome} tira todo mundo e sai dele. Depois dá para criar de novo aqui.`}
                />
              </>
            ) : (
              <CriarGrupo clinicaId={clinicaId} nomeCliente={nome} modelo="anotar" pessoas={[]} numerosSyn={[]} padraoSyn={null} linkPessoas={null} textoBotao="Criar o grupo Anotar reservas" />
            )}
            <div className="flex flex-wrap items-center gap-3 border-t-2 border-dashed border-linha pt-3">
              <span>
                📞 Telefone do cliente: <b>{pedeTelefone ? "a IA pede" : "opcional (a IA não pede)"}</b>
              </span>
              <Formulario
                key={String(pedeTelefone)}
                acao={acaoAnotarTelefone.bind(null, clinicaId, !pedeTelefone)}
                textoBotao={pedeTelefone ? "Não pedir o telefone" : "Pedir o telefone"}
                variante="secundario"
                className=""
                semRascunho
              />
            </div>
          </div>
        </Painel>
        <Painel titulo={`3. Ligar para os clientes${cfg.ligado ? " ✅" : ""}`}>
          <div className="space-y-3 text-sm">
            {cfg.ligado ? (
              <p>
                <b>Ligada:</b> a IA reserva com os clientes de verdade no WhatsApp de {nome}.
              </p>
            ) : cfg.soTeste ? (
              <p>
                <b>Só teste no WhatsApp:</b> funciona no grupo Fale com a IA, no modo IA deste cliente. Os clientes de verdade ainda não reservam.
              </p>
            ) : (
              <p>
                <b>Desligada:</b> só funciona no teste do passo 1. Antes de ligar, confira os dias e lugares na configuração, no fim da página.
              </p>
            )}
            <div className="flex flex-wrap items-start gap-2">
              {!cfg.ligado && (
                <Formulario
                  acao={modo("ligado")}
                  textoBotao="Ligar para os clientes"
                  className=""
                  semRascunho
                  confirmar={grupo ? `A IA de ${nome} passa a reservar mesa com clientes de verdade. Ligar?` : "Ainda não há grupo: as reservas ficam só nesta tela, sem aviso no WhatsApp. Ligar mesmo assim?"}
                />
              )}
              {!cfg.soTeste && (
                <Formulario acao={modo("teste")} textoBotao="Só teste no WhatsApp" variante="secundario" className="" semRascunho confirmar={cfg.ligado ? "A IA para de reservar com os clientes de verdade. Mudar?" : undefined} />
              )}
              {(cfg.ligado || cfg.soTeste) && (
                <Formulario acao={modo("desligado")} textoBotao="Desligar" variante="secundario" className="" semRascunho confirmar="A IA para de fazer reservas. As que já existem continuam. Desligar?" />
              )}
            </div>
          </div>
        </Painel>
      </div>
    </>
  );
}
