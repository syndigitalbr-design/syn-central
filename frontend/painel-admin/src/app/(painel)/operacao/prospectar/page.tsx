import { redirect } from "next/navigation";
import { exigirAdmin } from "@/lib/auth/sessao";

/** Desde 24/12/2026 tudo fica em Operação → Prospecção; este endereço antigo leva para lá. */
export default async function Prospectar() {
  await exigirAdmin();
  redirect("/operacao/prospeccao");
}
