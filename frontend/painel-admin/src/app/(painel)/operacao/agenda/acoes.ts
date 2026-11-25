"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";

/** Agenda só do painel ou integrada ao Google Agenda (vale para todos). */
export async function acaoModoAgenda(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarModoAgenda } = await import("@/lib/crm-agenda");
  const modo = String(form.get("modo") ?? "");
  const r = await tentar(modo === "google" ? "Pronto: agenda integrada ao Google Agenda." : "Pronto: agenda só do painel.", async () =>
    salvarModoAgenda(await db(), admin.id, modo),
  );
  revalidatePath("/operacao/agenda");
  return r;
}
