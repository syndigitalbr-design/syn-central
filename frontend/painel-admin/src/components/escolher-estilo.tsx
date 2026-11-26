import { Formulario, type AcaoFormulario } from "@/components/formulario";
import { ESTILOS, NOMES_ESTILO, type Estilo } from "@/lib/estilo";

/**
 * Escolher o estilo de visual, com uma prévia de cada um (cartão, botão e título desenhados no
 * próprio estilo). `padrao` mostra a opção "Seguir o padrão" (estilo de um cliente).
 */
export function EscolherEstilo({
  acao,
  atual,
  padrao,
  textoBotao = "Salvar estilo",
}: {
  acao: AcaoFormulario;
  atual: Estilo | "padrao";
  padrao?: Estilo;
  textoBotao?: string;
}) {
  const opcoes: (Estilo | "padrao")[] = padrao ? ["padrao", ...ESTILOS] : [...ESTILOS];
  return (
    <Formulario key={atual} acao={acao} textoBotao={textoBotao} variante="secundario" className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {opcoes.map((e) => {
          const mostra = e === "padrao" ? padrao! : e;
          return (
            <label key={e} className="block cursor-pointer rounded-2xl border-2 border-linha p-1 has-[:checked]:border-acao has-[:checked]:bg-acao/10">
              <input type="radio" name="estilo" value={e} defaultChecked={atual === e} className="sr-only" />
              {/* prévia no próprio estilo */}
              <div data-estilo={mostra} className="rounded-xl bg-papel p-3">
                <div className="cartao space-y-2 p-3">
                  <p className="font-titulo text-base font-extrabold">Mensagens hoje</p>
                  <p className="font-titulo text-2xl font-extrabold tabular-nums">128</p>
                  <span className="botao botao-primario px-3 py-1 text-xs">Botão</span>
                </div>
              </div>
              <p className="px-2 pt-2 text-sm font-bold">{e === "padrao" ? `Seguir o padrão (${NOMES_ESTILO[padrao!].nome})` : NOMES_ESTILO[e].nome}</p>
              <p className="px-2 pb-2 text-xs text-tinta-suave">{e === "padrao" ? "Muda junto quando o padrão dos clientes mudar." : NOMES_ESTILO[e].descricao}</p>
            </label>
          );
        })}
      </div>
    </Formulario>
  );
}
