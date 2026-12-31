import { abertoAgora } from "@/lib/edicao";
import { Formulario } from "@/components/formulario";
import Link from "next/link";
import { Campo, Painel } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { DIAS } from "@/lib/regras";
import { EditorDiasIa } from "@/components/horario-ia/editor-dias";
import { agoraEmBrasilia, lerDiasIa } from "@/lib/horario-ia-dias";
import { acaoDiasIaAdmin, acaoHorarioNoTeste, acaoSalvarRegras } from "./acoes";
import { db } from "@/db";
import { horarioValeNoTeste } from "@/lib/regras";

export default async function AbaRegras({ params }: PageProps<"/clinicas/[id]/regras">) {
  const { id } = await params;
  const { regras } = await clinicaDaRota(id);
  const banco = await db();
  const [noTeste, dias] = await Promise.all([horarioValeNoTeste(banco, id), lerDiasIa(banco, id)]);
  const hoje = agoraEmBrasilia(new Date()).data;

  return (
    <div className="space-y-6">
    <Formulario acao={acaoSalvarRegras.bind(null, id)} textoBotao="Salvar horário da IA" className="space-y-6" versao={abertoAgora()}>
      <Painel
        titulo="Horário de atendimento da IA"
        descricao="Fora deste horário, a IA fica quieta: não responde ninguém no privado, mesmo ligada. Dia sem horário = a IA não responde nesse dia. Os grupos de reservas funcionam a qualquer hora."
      >
        <div className="divide-y-2 divide-dashed divide-linha">
          {DIAS.map(([dia, nome]) => {
            const [abre = "", fecha = ""] = regras.horarios[dia]?.[0] ?? [];
            return (
              <div
                key={dia}
                className="grid grid-cols-[88px_1fr_1fr] items-center gap-3 py-2.5 sm:grid-cols-[120px_160px_160px]"
              >
                <span className="text-[15px] font-medium">{nome}</span>
                <Campo
                  rotulo={`${nome}: abre`}
                  name={`${dia}_abre`}
                  type="time"
                  defaultValue={abre}
                  className="[&>span:first-child]:sr-only"
                />
                <Campo
                  rotulo={`${nome}: fecha`}
                  name={`${dia}_fecha`}
                  type="time"
                  defaultValue={fecha}
                  className="[&>span:first-child]:sr-only"
                />
              </div>
            );
          })}
        </div>
      </Painel>

      <Painel
        titulo="Pausa para atendimento humano"
        descricao="Quando alguém da empresa responde um contato, a IA para nessa conversa. Ela volta sozinha depois deste tempo sem ninguém da empresa falar, e só dentro do horário de atendimento acima. Cada mensagem da equipe recomeça a contagem."
      >
        <Campo
          rotulo="Minutos sem ninguém da empresa falar"
          ajuda="90 = 1h30 (padrão)."
          name="pausaHumanaMinutos"
          type="number"
          min={5}
          defaultValue={regras.pausaHumanaMinutos}
          className="max-w-72"
        />
      </Painel>

      <p className="text-sm text-tinta-suave">
        Contatos que a IA nunca responde (pessoais, família) e os grupos ficam na aba{" "}
        <Link href={`/clinicas/${id}/ia`} className="font-bold underline">
          IA → Quem a IA responde
        </Link>
        .
      </p>
    </Formulario>

    <Painel
      titulo="Dias específicos"
      descricao="Nestas datas vale só o que está aqui, no lugar do horário da semana (e de responder fora do horário). O cliente edita a mesma lista no painel dele, em Horário da IA."
    >
      <EditorDiasIa inicial={dias.filter((d) => d.data >= hoje)} salvar={acaoDiasIaAdmin.bind(null, id)} hoje={hoje} />
    </Painel>

    <Painel
      titulo="Valer também na conversa de teste"
      descricao="Para testar sem precisar do WhatsApp. Ligado: as conversas simuladas (aba IA, teste de Reservas e o teste no painel do cliente) seguem o horário acima. Fora dele a IA fica quieta e aparece um aviso, igual aconteceria no WhatsApp."
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${noTeste ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}>
          {noTeste ? "✓ Ligado: o teste segue o horário" : "Desligado: o teste responde a qualquer hora"}
        </span>
        <Formulario
          acao={acaoHorarioNoTeste.bind(null, id, !noTeste)}
          textoBotao={noTeste ? "Desligar no teste" : "Ligar no teste"}
          variante={noTeste ? "secundario" : undefined}
          semRascunho
        />
      </div>
    </Painel>
    </div>
  );
}
