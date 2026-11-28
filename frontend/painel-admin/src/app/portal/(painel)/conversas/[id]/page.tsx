import { redirect } from "next/navigation";
import { exigirCliente } from "@/lib/cliente/sessao";

/** Desde 28/11/2026 a conversa abre na própria tela Conversas (ao lado da lista). */
export default async function ConversaAntiga({ params }: { params: Promise<{ id: string }> }) {
  await exigirCliente();
  const { id } = await params;
  redirect(/^[0-9a-f-]{36}$/i.test(id) ? `/conversas?c=${id}` : "/conversas");
}
