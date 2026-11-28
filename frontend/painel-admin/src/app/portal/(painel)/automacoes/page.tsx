import { redirect } from "next/navigation";
import { exigirCliente } from "@/lib/cliente/sessao";

/** Unificado em 28/11/2026: esta tela agora fica em /configuracoes?aba=ia. */
export default async function Antiga() {
  await exigirCliente();
  redirect("/configuracoes?aba=ia");
}
