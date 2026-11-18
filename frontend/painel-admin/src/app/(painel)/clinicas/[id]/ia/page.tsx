import { Formulario } from "@/components/formulario";
import { AreaTexto, Campo, Painel, Sinal } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { MODELOS_SUGERIDOS } from "@/lib/ia";
import { acaoAlternarIa, acaoSalvarIa } from "./acoes";

const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function AbaIa({ params }: PageProps<"/clinicas/[id]/ia">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const { ia } = c;
  const usoPct = ia.limiteMensalCentavos
    ? Math.min(100, (ia.gastoMesCentavos / ia.limiteMensalCentavos) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <Painel
        titulo="Atendimento automático"
        descricao={
          ia.ligada
            ? "A IA está respondendo os pacientes desta clínica."
            : "A IA está desligada. As mensagens chegam no relatório, mas ninguém responde automaticamente."
        }
        acoes={<Sinal estado={ia.ligada ? "ok" : "apagado"} rotulo={ia.ligada ? "Ligada" : "Desligada"} />}
      >
        <Formulario
          acao={acaoAlternarIa.bind(null, id, !ia.ligada)}
          textoBotao={ia.ligada ? "Desligar IA" : "Ligar IA"}
          textoEnviando={ia.ligada ? "Desligando…" : "Ligando…"}
          variante={ia.ligada ? "perigo" : "primario"}
          confirmar={
            ia.ligada
              ? `Desligar a IA de ${c.nome}? Os pacientes deixam de receber resposta automática.`
              : undefined
          }
        />
      </Painel>

      <Painel titulo="Gasto do mês" descricao="Quanto a IA desta clínica já custou neste mês, perto do limite.">
        <p className="font-titulo text-3xl font-extrabold">
          R$ {reais(ia.gastoMesCentavos)}{" "}
          <span className="text-base font-normal text-tinta-suave">de R$ {reais(ia.limiteMensalCentavos)}</span>
        </p>
        <div className="mt-3 h-4 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="presentation">
          <div
            className={`h-full ${usoPct >= 90 ? "bg-falha" : usoPct >= 70 ? "bg-atencao" : "bg-ok"}`}
            style={{ width: `${usoPct}%` }}
          />
        </div>
      </Painel>

      <Painel
        titulo="Como a IA atende"
        descricao="O prompt é a instrução que a IA segue: quem ela é, o que a clínica oferece, preços, tom de voz e quando chamar um humano."
      >
        <Formulario acao={acaoSalvarIa.bind(null, id)} textoBotao="Salvar configuração">
          <AreaTexto rotulo="Prompt" name="prompt" defaultValue={ia.prompt} rows={14} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              rotulo="Modelo de IA"
              name="modelo"
              defaultValue={ia.modelo}
              list="modelos"
              placeholder="claude-haiku-5-5"
              ajuda="Haiku é mais barato e rápido; Sonnet é mais caprichado."
            />
            <datalist id="modelos">
              {MODELOS_SUGERIDOS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <Campo
              rotulo="Limite de gasto por mês (R$)"
              name="limiteReais"
              inputMode="decimal"
              defaultValue={reais(ia.limiteMensalCentavos)}
              ajuda="Ao chegar no limite, o n8n desliga a IA e avisa no Telegram."
            />
          </div>
        </Formulario>
      </Painel>
    </div>
  );
}
