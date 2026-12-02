/**
 * Atendimentos por dia no Início do painel do cliente (03/12/2026, pedido do Matheus: "gráfico feio").
 * Barras arredondadas feitas em HTML (sem esticar letra nem linha), o valor em cima de cada barra,
 * hoje destacado, e ao lado um resumo do período: total, média por dia e o melhor dia.
 */
export function GraficoAtendimentos({
  pontos,
}: {
  pontos: { rotulo: string; valor: number; hoje?: boolean }[];
}) {
  const maior = Math.max(1, ...pontos.map((p) => p.valor));
  const total = pontos.reduce((t, p) => t + p.valor, 0);
  const media = pontos.length ? total / pontos.length : 0;
  const melhor = pontos.reduce(
    (m, p) => (p.valor > m.valor ? p : m),
    pontos[0] ?? { rotulo: "—", valor: 0 },
  );
  const muitos = pontos.length > 10;
  const resumo = [
    {
      rotulo: "No período",
      valor: String(total),
      nota: total === 1 ? "atendimento" : "atendimentos",
    },
    {
      rotulo: "Média por dia",
      valor: media.toFixed(1).replace(".", ","),
      nota: "atendimentos",
    },
    {
      rotulo: "Melhor dia",
      valor: melhor.valor ? melhor.rotulo : "—",
      nota: melhor.valor ? `${melhor.valor} atendimentos` : "sem movimento",
    },
  ];

  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1fr)_200px] lg:gap-8">
      <div
        className={`flex h-56 items-end ${muitos ? "gap-1" : "gap-1.5 sm:gap-3"}`}
        role="img"
        aria-label={`Atendimentos por dia: ${pontos.map((p) => `${p.rotulo} ${p.valor}`).join(", ")}`}
      >
        {pontos.map((p, i) => {
          const altura = p.valor ? Math.max(8, (p.valor / maior) * 100) : 0;
          return (
            <div
              key={i}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            >
              {(!muitos || p.valor === maior) && p.valor > 0 && (
                <span className="mb-1 text-[12px] font-semibold text-tinta tabular-nums">
                  {p.valor}
                </span>
              )}
              <div className="relative w-full max-w-12 flex-1">
                {/* trilho clarinho atrás da barra */}
                <div className="absolute inset-0 rounded-lg bg-superficie-2" />
                <div
                  title={`${p.rotulo}: ${p.valor}`}
                  className={`absolute inset-x-0 bottom-0 rounded-lg transition-all duration-700 ${p.hoje ? "bg-marca" : "bg-azul/70 group-hover:bg-azul"}`}
                  style={{ height: `${altura}%` }}
                />
              </div>
              <span
                className={`mt-2 text-[11.5px] whitespace-nowrap ${p.hoje ? "font-semibold text-tinta" : "text-tinta-suave"} ${muitos && !p.hoje && ((pontos.length - 1 - i) % 5 !== 0 || pontos.length - 1 - i < 3) ? "invisible" : ""}`}
              >
                {p.hoje ? "Hoje" : p.rotulo}
              </span>
            </div>
          );
        })}
      </div>
      <dl className="grid grid-cols-3 gap-2 lg:grid-cols-1 lg:content-center">
        {resumo.map((r) => (
          <div
            key={r.rotulo}
            className="rounded-xl bg-superficie-2 px-3.5 py-3"
          >
            <dt className="text-[12px] text-tinta-suave">{r.rotulo}</dt>
            <dd className="mt-0.5 font-titulo text-[22px] leading-tight font-semibold text-tinta tabular-nums">
              {r.valor}
            </dd>
            <dd className="text-[11.5px] text-tinta-suave">{r.nota}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
