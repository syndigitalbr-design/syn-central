import { notFound } from "next/navigation";
import { TelaReservas } from "@/components/reservas/tela-reservas";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { temExclusiva } from "@/lib/exclusivos";
import { dadosDaTela } from "@/lib/reservas-tela";
import { PassosReservas } from "./passos";
import { acaoReservaAlterar, acaoReservaBistro, acaoReservaCancelar, acaoReservaConfig, acaoReservaCriar, acaoReservaFecharDia, acaoReservaImportar, acaoReservaLimiteDoDia, acaoReservaLimites, acaoReservaPresenca, acaoTrocarAgenda } from "./acoes";

/** Cliente → RESERVAS (18/12/2026, Rocks Pizzaria): reservas de mesa do dia, lotação e configuração. */
export default async function AbaReservas({ params, searchParams }: PageProps<"/clinicas/[id]/reservas">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  if (!temExclusiva(c.nome, "reservas")) notFound();
  const sp = await searchParams;
  const dados = await dadosDaTela(id, typeof sp.dia === "string" ? sp.dia : undefined);
  const passos = <PassosReservas clinicaId={id} nome={c.nome} cfg={dados.cfg} />;
  const tela = (
    <TelaReservas
      dados={dados}
      endereco={`/clinicas/${id}/reservas`}
      acoes={{
        criar: acaoReservaCriar.bind(null, id),
        alterar: (r) => acaoReservaAlterar.bind(null, id, r),
        cancelar: (r) => acaoReservaCancelar.bind(null, id, r),
        presenca: (r, s) => acaoReservaPresenca.bind(null, id, r, s),
        fecharDia: (d, f) => acaoReservaFecharDia.bind(null, id, d, f),
        config: acaoReservaConfig.bind(null, id),
        limites: acaoReservaLimites.bind(null, id),
        bistro: acaoReservaBistro.bind(null, id),
        limiteDoDia: (d) => acaoReservaLimiteDoDia.bind(null, id, d),
        importar: acaoReservaImportar.bind(null, id),
        trocarAgenda: (t) => acaoTrocarAgenda.bind(null, id, t),
      }}
    />
  );
  // montando: os passos vêm primeiro; depois de ligada, a lista do dia vem primeiro
  return (
    <div className="space-y-4">
      {!dados.cfg.ligado && passos}
      {tela}
      {dados.cfg.ligado && passos}
    </div>
  );
}
