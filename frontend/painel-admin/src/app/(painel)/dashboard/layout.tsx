import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";

export default async function LayoutDashboard({ children }: LayoutProps<"/dashboard">) {
  await exigirAdmin();
  return (
    <>
      <Cabecalho titulo="Dashboard" descricao="Dinheiro, clientes e atendimento da SYN." />
      <Abas
        base="/dashboard"
        rotulo="Partes do Dashboard"
        itens={[
          ["", "Visão geral"],
          ["lancamentos", "Lançamentos"],
          ["clinicas", "Por cliente"],
          ["resultados", "Resultados dos clientes"],
          ["tokens", "Tokens da IA"],
          ["whatsapp", "WhatsApp oficial"],
        ]}
      />
      {children}
    </>
  );
}
