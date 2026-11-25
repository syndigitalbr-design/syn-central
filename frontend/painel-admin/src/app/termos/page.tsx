import type { Metadata } from "next";
import { PaginaLegal } from "@/components/pagina-legal";

export const metadata: Metadata = { title: "Termos de Uso · SYN Central" };

/** Termos de uso (públicos, sem login). */
export default function Termos() {
  return (
    <PaginaLegal titulo="Termos de Uso" atualizada="25 de novembro de 2026">
      <p>
        A SYN Central é uma ferramenta interna da SynGroup (SYN). O acesso é só para a equipe da SYN, com login
        individual. Quem usa o painel se compromete a manter a senha em segredo, usar os dados só para o trabalho da
        SYN e respeitar a privacidade dos clientes e dos contatos.
      </p>
      <p>
        As integrações com outros serviços (WhatsApp, Google Agenda, Google Meet, Telegram, inteligência artificial)
        seguem também os termos de cada um desses serviços. A SYN pode mudar o painel e estes termos quando precisar.
      </p>
      <p>Dúvidas: fale com a SynGroup pelos canais de atendimento da SYN.</p>
    </PaginaLegal>
  );
}
