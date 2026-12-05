import { redirect } from "next/navigation";
import { exigirCliente } from "@/lib/cliente/sessao";

/**
 * Os "Painéis BI" viraram parte dos Relatórios (04/12/2026): insights em cima, gráficos embaixo, numa
 * página só. O endereço antigo continua funcionando e leva para lá, com o mesmo período.
 */
export default async function PaineisBi({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirCliente();
  const sp = await searchParams;
  const q = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  redirect(`/relatorios${q.size ? `?${q}` : ""}#graficos`);
}
