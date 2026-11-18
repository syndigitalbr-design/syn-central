import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { exigirAdmin } from "./auth/sessao";
import { obterClinica } from "./clinicas";

/** Clínica da URL, conferindo o login. Lida uma vez por requisição. */
export const clinicaDaRota = cache(async (id: string) => {
  await exigirAdmin();
  const c = await obterClinica(await db(), id);
  if (!c) notFound();
  return c;
});
