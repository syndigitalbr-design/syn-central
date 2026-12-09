import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { DetalheAcessoCliente } from "./detalhe";

/**
 * Acesso do cliente (25/11/2026): logins do PAINEL DO CLIENTE (clientes.syngroup.online) desta
 * clínica. Desde 09/12/2026 a tela é a mesma de Configurações → Acessos → Clientes → Gerenciar.
 */
export default async function AbaAcessoCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await clinicaDaRota(id); // confere o login (e se o cliente existe)
  return <DetalheAcessoCliente id={id} />;
}
