import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { TelaReservas } from "@/components/reservas/tela-reservas";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { lerConfigReservas } from "@/lib/reservas";
import { dadosDaTela } from "@/lib/reservas-tela";
import { acaoReservaAlterar, acaoReservaBistro, acaoReservaCancelar, acaoReservaConfig, acaoReservaCriar, acaoReservaFecharDia, acaoReservaLimiteDoDia, acaoReservaLimites, acaoReservaPresenca } from "./acoes";

/** Reservas de mesa (painel do cliente, 18/12/2026). Só aparece no menu com as reservas ligadas pela SYN. */
export default async function ReservasCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  if (!(await lerConfigReservas(await db(), c.clinicaId)).ligado) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">Reservas</h1>
        <p className="mt-3 rounded-xl bg-superficie-2 p-4 text-sm">As reservas de mesa ainda não estão ligadas para a sua empresa. Fale com a SYN para ligar.</p>
      </div>
    );
  }
  const dados = await dadosDaTela(c.clinicaId, typeof sp.dia === "string" ? sp.dia : undefined);
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">Reservas</h1>
      {/* 23/12/2026: o que a SYN muda no admin (e as reservas da IA) aparece aqui em segundos, sem F5 */}
      <AtualizarSozinho segundos={5} />
      <TelaReservas
        dados={dados}
        endereco="/reservas"
        acoes={{
          criar: acaoReservaCriar,
          alterar: (r) => acaoReservaAlterar.bind(null, r),
          cancelar: (r) => acaoReservaCancelar.bind(null, r),
          presenca: (r, s) => acaoReservaPresenca.bind(null, r, s),
          fecharDia: (d, f) => acaoReservaFecharDia.bind(null, d, f),
          config: acaoReservaConfig,
          limites: acaoReservaLimites,
          bistro: acaoReservaBistro,
          limiteDoDia: (d) => acaoReservaLimiteDoDia.bind(null, d),
        }}
      />
    </div>
  );
}
