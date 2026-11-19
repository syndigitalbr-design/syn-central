import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";

export default async function LayoutDashboard({ children }: LayoutProps<"/dashboard">) {
  await exigirAdmin();
  return (
    <>
      <Cabecalho titulo="Dashboard" descricao="Dinheiro, clínicas e atendimento da SYN." />
      <Abas
        base="/dashboard"
        rotulo="Partes do Dashboard"
        itens={[
          ["", "Visão geral"],
          ["lancamentos", "Lançamentos"],
          ["clinicas", "Por clínica"],
        ]}
      />
      {children}
    </>
  );
}
