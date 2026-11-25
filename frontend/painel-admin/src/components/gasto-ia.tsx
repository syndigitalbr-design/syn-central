import { brl, tokens, usd, type ResumoGastoIa } from "@/lib/gasto-ia";

/** Quadro do gasto da IA (aba IA do cliente e Início). Atualiza sozinho a cada resposta da IA. */
export function QuadroGastoIa({ g, compacto = false }: { g: ResumoGastoIa; compacto?: boolean }) {
  const pct = g.limiteCentavos ? Math.min(100, (g.mesMicro / (g.limiteCentavos * 10_000)) * 100) : 0;
  const media = g.respostasMes ? g.mesMicro / g.respostasMes : 0;
  const itens: [string, string, string?][] = [
    ["Hoje", usd(g.hojeMicro), `${g.respostasHoje} ${g.respostasHoje === 1 ? "resposta" : "respostas"}`],
    ["Respostas no mês", g.respostasMes.toLocaleString("pt-BR"), media ? `≈ ${usd(media)} cada` : undefined],
    ["Tokens no mês", tokens(g.tokensEntrada + g.tokensSaida), `${tokens(g.tokensEntrada)} lidos · ${tokens(g.tokensSaida)} escritos`],
    ["Previsão do mês", usd(g.previsaoMicro), "no ritmo atual"],
  ];
  if (g.restanteMicro !== null) {
    itens.push([
      "Falta para o limite",
      usd(g.restanteMicro),
      g.diasAteLimite !== null ? `acaba em ≈ ${Math.max(1, Math.round(g.diasAteLimite))} ${Math.round(g.diasAteLimite) <= 1 ? "dia" : "dias"}` : "dá até o fim do mês",
    ]);
  }
  return (
    <div className="space-y-3">
      <p className="font-titulo text-3xl font-extrabold">
        {usd(g.mesMicro)}{" "}
        <span className="text-base font-normal text-tinta-suave">
          ≈ {brl(g.mesMicro, g.cotacao)} · {g.limiteCentavos ? `limite ${usd(g.limiteCentavos * 10_000)}` : "sem limite"}
        </span>
      </p>
      {g.limiteCentavos > 0 && (
        <div className="h-4 overflow-hidden rounded-full border-2 border-contorno bg-superficie-2" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full ${pct >= 90 ? "bg-falha" : pct >= 70 ? "bg-atencao" : "bg-ok"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {!compacto && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {itens.map(([rotulo, valor, sub]) => (
            <div key={rotulo} className="rounded-xl border-2 border-linha bg-superficie-2/50 px-3 py-2">
              <dt className="text-xs font-bold text-tinta-suave">{rotulo}</dt>
              <dd className="font-titulo text-lg font-extrabold tabular-nums">{valor}</dd>
              {sub && <dd className="text-xs text-tinta-suave">{sub}</dd>}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
