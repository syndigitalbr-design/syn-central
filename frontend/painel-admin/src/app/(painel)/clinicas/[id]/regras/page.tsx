import { abertoAgora } from "@/lib/edicao";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { DIAS } from "@/lib/regras";
import { acaoSalvarRegras } from "./acoes";

/** 5511999999999 → (11) 99999-9999 */
function formatarNumero(n: string) {
  const d = n.slice(2);
  const meio = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
}

export default async function AbaRegras({ params }: PageProps<"/clinicas/[id]/regras">) {
  const { id } = await params;
  const { regras } = await clinicaDaRota(id);

  return (
    <Formulario acao={acaoSalvarRegras.bind(null, id)} textoBotao="Salvar regras" className="space-y-6" versao={abertoAgora()}>
      <Painel
        titulo="Horário de atendimento"
        descricao="Fora deste horário, a IA avisa que a clínica está fechada e anota o pedido. Dia sem horário fica fechado."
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
        descricao="Quando alguém da clínica responde um paciente pelo celular, a IA fica quieta nessa conversa por este tempo."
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

      <Painel
        titulo="Números ignorados"
        descricao="A IA nunca responde estes números: equipe, fornecedores, familiares. Um por linha, com DDD."
      >
        <AreaTexto
          rotulo="Números"
          name="numerosIgnorados"
          rows={5}
          defaultValue={regras.numerosIgnorados.map(formatarNumero).join("\n")}
          placeholder={"(11) 99999-9999\n(11) 3333-4444"}
        />
      </Painel>
    </Formulario>
  );
}
