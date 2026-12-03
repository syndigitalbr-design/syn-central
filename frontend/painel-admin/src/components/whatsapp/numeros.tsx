import type { ReactNode } from "react";
import { Formulario, type Resultado } from "@/components/formulario";
import type { NumerosCliente } from "@/lib/whatsapp/meta-gastos";

/**
 * Peças das telas de números do WhatsApp (03/12/2026, etapa 6): cartões, gráfico de barras e o dinheiro
 * na moeda da conta da Meta (com o valor aproximado em reais quando a conta é em dólar).
 */
const FUSO = "America/Sao_Paulo";
const NOMES_CATEGORIA: Record<string, string> = {
  MARKETING: "Marketing",
  MARKETING_LITE: "Marketing (leve)",
  UTILITY: "Utilidade",
  AUTHENTICATION: "Autenticação",
  AUTHENTICATION_INTERNATIONAL: "Autenticação (internacional)",
  SERVICE: "Atendimento",
  REFERRAL_CONVERSION: "Vindo de anúncio",
};
export const nomeCategoria = (c: string) => NOMES_CATEGORIA[c] ?? c;

export const diaCurto = (dia: string) =>
  `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
export const diaComSemana = (dia: string) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", {
    timeZone: FUSO,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });

export function dinheiro(valor: number, moeda: string, dolar: number) {
  const fmt = (v: number, m: string) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: m,
      minimumFractionDigits: 2,
      maximumFractionDigits: v > 0 && v < 1 ? 4 : 2,
    }).format(v);
  if (moeda === "BRL") return { principal: fmt(valor, "BRL"), reais: null };
  const principal = (() => {
    try {
      return fmt(valor, moeda);
    } catch {
      return `${valor.toFixed(2)} ${moeda}`;
    }
  })();
  return {
    principal,
    reais: moeda === "USD" ? `≈ ${fmt(valor * dolar, "BRL")}` : null,
  };
}

export function Dinheiro({
  valor,
  moeda,
  dolar,
}: {
  valor: number;
  moeda: string;
  dolar: number;
}) {
  const d = dinheiro(valor, moeda, dolar);
  return (
    <>
      {d.principal}
      {d.reais && (
        <span className="ml-1 text-xs font-semibold text-tinta-suave">
          {d.reais}
        </span>
      )}
    </>
  );
}

export function Cartao({
  titulo,
  valor,
  detalhe,
  tom,
}: {
  titulo: string;
  valor: ReactNode;
  detalhe?: ReactNode;
  tom?: "ok" | "atencao" | "falha";
}) {
  const cor =
    tom === "ok"
      ? "border-ok"
      : tom === "atencao"
        ? "border-[#f59e0b]"
        : tom === "falha"
          ? "border-falha"
          : "border-contorno";
  return (
    <div className={`rounded-xl border-2 ${cor} bg-superficie p-3`}>
      <p className="text-xs font-bold text-tinta-suave">{titulo}</p>
      <p className="mt-1 text-xl font-black leading-tight">{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-tinta-suave">{detalhe}</p>}
    </div>
  );
}

/** Barras dos últimos 30 dias (o valor aparece ao passar o mouse). */
export function Barras({
  pontos,
  rotulo,
}: {
  pontos: { dia: string; valor: number; texto: string }[];
  rotulo: string;
}) {
  const max = Math.max(...pontos.map((p) => p.valor), 0);
  return (
    <div>
      <div
        className="flex h-28 items-end gap-[3px]"
        role="img"
        aria-label={rotulo}
      >
        {pontos.map((p) => (
          <div
            key={p.dia}
            className="group relative flex h-full flex-1 items-end"
          >
            <div
              className="w-full rounded-t bg-secundaria transition-colors group-hover:bg-acao"
              style={{
                height: `${max ? Math.max(3, (p.valor / max) * 100) : 3}%`,
                opacity: p.valor ? 1 : 0.35,
              }}
            />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-tinta px-2 py-1 text-[11px] font-bold text-superficie group-hover:block">
              {diaCurto(p.dia)} · {p.texto}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-tinta-suave">
        <span>{diaCurto(pontos[0]?.dia ?? "")}</span>
        <span>hoje</span>
      </div>
    </div>
  );
}

const int = (n: number) => n.toLocaleString("pt-BR");
const dec = (n: number) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Aba WhatsApp do cliente: conversas (Evolution e Meta) e, na API oficial, gastos e limite. */
export function NumerosWhatsapp({
  n,
  dolar,
  atualizar,
}: {
  n: NumerosCliente;
  dolar: number;
  atualizar?: (estado: Resultado, f: FormData) => Promise<Resultado>;
}) {
  const m = n.meta;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao
          titulo="Conversas (30 dias)"
          valor={int(n.conversas)}
          detalhe={`${dec(n.mediaDia)} por dia, em média`}
        />
        <Cartao
          titulo="Mensagens recebidas"
          valor={int(n.recebidas)}
          detalhe={`${int(n.enviadas)} enviadas · ${int(n.pelaIa)} pela IA`}
        />
        <Cartao
          titulo="Dia com mais conversas"
          valor={
            n.diaMaisMovimento ? diaComSemana(n.diaMaisMovimento.dia) : "—"
          }
          detalhe={
            n.diaMaisMovimento
              ? `${int(n.diaMaisMovimento.conversas)} conversas`
              : "sem conversas no período"
          }
        />
        <Cartao
          titulo="IA respondeu"
          valor={
            n.enviadas ? `${Math.round((n.pelaIa / n.enviadas) * 100)}%` : "—"
          }
          detalhe="das mensagens enviadas"
        />
      </div>
      <div className="rounded-xl border-2 border-contorno bg-superficie p-3">
        <p className="mb-2 text-xs font-bold text-tinta-suave">
          Conversas por dia
        </p>
        <Barras
          rotulo="Conversas por dia nos últimos 30 dias"
          pontos={n.porDia.map((p) => ({
            dia: p.dia,
            valor: p.conversas,
            texto: `${p.conversas} conversas`,
          }))}
        />
      </div>

      {m && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cartao
              titulo="Gasto no mês"
              valor={
                <Dinheiro valor={m.gastoMes} moeda={m.moeda} dolar={dolar} />
              }
              detalhe={
                <>
                  previsão:{" "}
                  <Dinheiro
                    valor={m.previsaoMes}
                    moeda={m.moeda}
                    dolar={dolar}
                  />
                </>
              }
            />
            <Cartao
              titulo="Média por dia (mês)"
              valor={
                <Dinheiro valor={m.mediaDiaMes} moeda={m.moeda} dolar={dolar} />
              }
              detalhe={
                <>
                  hoje:{" "}
                  <Dinheiro valor={m.gastoHoje} moeda={m.moeda} dolar={dolar} />
                </>
              }
            />
            <Cartao
              titulo="Média por mês"
              valor={
                m.mediaMensal === null ? (
                  "—"
                ) : (
                  <Dinheiro
                    valor={m.mediaMensal}
                    moeda={m.moeda}
                    dolar={dolar}
                  />
                )
              }
              detalhe={
                m.mediaMensal === null
                  ? "ainda não há mês fechado"
                  : "dos últimos meses fechados"
              }
            />
            <Cartao
              titulo="Dia de maior gasto (mês)"
              valor={m.diaMaiorGasto ? diaComSemana(m.diaMaiorGasto.dia) : "—"}
              detalhe={
                m.diaMaiorGasto ? (
                  <Dinheiro
                    valor={m.diaMaiorGasto.custo}
                    moeda={m.moeda}
                    dolar={dolar}
                  />
                ) : (
                  "sem gasto no mês"
                )
              }
            />
            <Cartao
              titulo="Mensagens pagas (mês)"
              valor={int(m.pagasMes)}
              detalhe={`${int(m.gratisMes)} grátis (respostas em até 24 h)`}
            />
            <Cartao
              titulo="Pessoas que ainda dá para chamar hoje"
              valor={
                m.restantes === null
                  ? "sem limite"
                  : m.restantes === undefined
                    ? "—"
                    : int(m.restantes)
              }
              detalhe={
                typeof m.limite === "number"
                  ? `limite da Meta: ${int(m.limite)} em 24 h · usados: ${int(m.modelos24h)}`
                  : "a Meta ainda não informou o limite"
              }
              tom={
                typeof m.restantes === "number" &&
                typeof m.limite === "number" &&
                m.restantes < m.limite * 0.1
                  ? "falha"
                  : undefined
              }
            />
          </div>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="rounded-xl border-2 border-contorno bg-superficie p-3">
              <p className="mb-2 text-xs font-bold text-tinta-suave">
                Gasto por dia
              </p>
              <Barras
                rotulo="Gasto por dia nos últimos 30 dias"
                pontos={m.porDia.map((p) => ({
                  dia: p.dia,
                  valor: p.custo,
                  texto: `${dinheiro(p.custo, m.moeda, dolar).principal} · ${p.volume} msgs`,
                }))}
              />
            </div>
            <div className="rounded-xl border-2 border-contorno bg-superficie p-3 text-sm">
              <p className="mb-2 text-xs font-bold text-tinta-suave">
                No mês, por tipo de mensagem
              </p>
              {m.porCategoria.length === 0 ? (
                <p className="text-tinta-suave">Nada ainda.</p>
              ) : (
                <ul className="space-y-1">
                  {m.porCategoria.map((c) => (
                    <li
                      key={c.categoria}
                      className="flex justify-between gap-2"
                    >
                      <span>
                        {nomeCategoria(c.categoria)}{" "}
                        <span className="text-tinta-suave">
                          · {int(c.volume)}
                        </span>
                      </span>
                      <b>{dinheiro(c.custo, m.moeda, dolar).principal}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-tinta-suave">
            <span>
              Gastos copiados da Meta{" "}
              {m.atualizadoEm
                ? `em ${new Date(m.atualizadoEm).toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" })}`
                : "(ainda não copiados)"}
              . Os valores são os aproximados que a Meta mostra; a fatura pode
              variar um pouco.
            </span>
            {m.erro && (
              <span className="font-bold text-falha">
                Última tentativa deu erro: {m.erro}
              </span>
            )}
            {atualizar && (
              <Formulario
                acao={atualizar}
                textoBotao="Atualizar agora"
                textoEnviando="Atualizando…"
                variante="discreto"
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
