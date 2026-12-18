import { TelaReservas } from "@/components/reservas/tela-reservas";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { dadosDaTela } from "@/lib/reservas-tela";
import { acaoReservaAlterar, acaoReservaCancelar, acaoReservaConfig, acaoReservaCriar, acaoReservaFecharDia, acaoReservaPresenca } from "./acoes";

/** Cliente → RESERVAS (18/12/2026, Rocks Pizzaria): reservas de mesa do dia, lotação e configuração. */
export default async function AbaReservas({ params, searchParams }: PageProps<"/clinicas/[id]/reservas">) {
  const { id } = await params;
  await clinicaDaRota(id);
  const sp = await searchParams;
  const dados = await dadosDaTela(id, typeof sp.dia === "string" ? sp.dia : undefined);
  return (
    <TelaReservas
      dados={dados}
      endereco={`/clinicas/${id}/reservas`}
      podeLigar
      acoes={{
        criar: acaoReservaCriar.bind(null, id),
        alterar: (r) => acaoReservaAlterar.bind(null, id, r),
        cancelar: (r) => acaoReservaCancelar.bind(null, id, r),
        presenca: (r, s) => acaoReservaPresenca.bind(null, id, r, s),
        fecharDia: (d, f) => acaoReservaFecharDia.bind(null, id, d, f),
        config: acaoReservaConfig.bind(null, id),
      }}
    />
  );
}
