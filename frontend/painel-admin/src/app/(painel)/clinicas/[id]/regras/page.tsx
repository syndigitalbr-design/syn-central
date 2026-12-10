import { abertoAgora } from "@/lib/edicao";
import { Formulario } from "@/components/formulario";
import Link from "next/link";
import { Campo, Painel } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { DIAS } from "@/lib/regras";
import { acaoSalvarRegras } from "./acoes";

export default async function AbaRegras({ params }: PageProps<"/clinicas/[id]/regras">) {
  const { id } = await params;
  const { regras } = await clinicaDaRota(id);

  return (
    <Formulario acao={acaoSalvarRegras.bind(null, id)} textoBotao="Salvar horário da IA" className="space-y-6" versao={abertoAgora()}>
      <Painel
        titulo="Horário de atendimento da IA"
        descricao="Fora deste horário, a IA avisa que a empresa está fechada e anota o pedido. Dia sem horário fica fechado."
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
        descricao="Quando alguém da empresa responde um paciente pelo celular, a IA fica quieta nessa conversa por este tempo."
      >
        <Campo
          rotulo="Minutos de pausa"
          name="pausaHumanaMinutos"
          type="number"
          min={0}
          defaultValue={regras.pausaHumanaMinutos}
          className="max-w-40"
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
  );
}
