import type { Metadata } from "next";
import { PaginaLegal } from "@/components/pagina-legal";

export const metadata: Metadata = { title: "Política de Privacidade · SYN Central" };

/** Política de Privacidade (pública, sem login). Exigida pelo Google para o app OAuth da SYN Central. */
export default function Privacidade() {
  return (
    <PaginaLegal titulo="Política de Privacidade" atualizada="25 de novembro de 2026">
      <p>
        A SYN Central é o painel interno da SynGroup (SYN), usado só pela equipe da SYN para cuidar do atendimento com
        inteligência artificial no WhatsApp das empresas clientes e da prospecção de novos clientes. Esta página explica
        quais dados o painel usa, para quê, e como você pode pedir para apagá-los.
      </p>

      <h2>Quem usa o painel</h2>
      <p>
        Só pessoas da equipe da SYN, com login e senha. O painel não é aberto ao público e não vende nem aluga dados a
        ninguém.
      </p>

      <h2>Dados que o painel guarda</h2>
      <ul>
        <li>Da equipe: nome, e-mail de acesso, foto do perfil e o registro do que cada pessoa fez (auditoria).</li>
        <li>
          Das empresas clientes e dos contatos que falam com elas pelo WhatsApp: nome, número, mensagens e o que a IA
          respondeu, para mostrar o atendimento à empresa e gerar relatórios.
        </li>
        <li>De pessoas e empresas em prospecção: nome, contatos informados e o histórico dos contatos feitos pela SYN.</li>
      </ul>

      <h2>Dados das contas Google</h2>
      <p>Quando alguém da equipe conecta uma conta Google ao painel, a SYN Central acessa apenas:</p>
      <ul>
        <li>
          <b>Nome, e-mail e foto do perfil</b> (openid, email, profile): para mostrar qual conta está conectada e, se a
          pessoa ainda não tem foto no painel, usar a foto do Google no perfil dela.
        </li>
        <li>
          <b>Eventos do Google Agenda</b> (calendar.events), só da conta Google da SYN: para criar, mudar e apagar os
          eventos das tarefas e reuniões da equipe e mostrar a agenda dentro do painel.
        </li>
        <li>
          <b>Salas do Google Meet</b> (meetings.space.created): para criar o link da reunião no nome de quem marcou a
          reunião.
        </li>
      </ul>
      <h3>Google Agenda das empresas clientes</h3>
      <p>
        Quando uma empresa cliente conecta o próprio Google Agenda no painel do cliente (para a atendente com IA marcar
        horários), a SYN Central acessa apenas:
      </p>
      <ul>
        <li>
          <b>Nome e e-mail da conta</b> (openid, email, profile): para mostrar qual conta está conectada.
        </li>
        <li>
          <b>Lista de agendas</b> (calendar.calendarlist.readonly): para a equipe da SYN escolher, com a empresa, em qual
          agenda os horários serão marcados.
        </li>
        <li>
          <b>Eventos da agenda escolhida</b> (calendar.events): para ver quais horários estão ocupados e criar, remarcar
          ou cancelar os atendimentos combinados pela atendente com IA no WhatsApp da empresa.
        </li>
      </ul>
      <p>
        Dos eventos, o painel usa só o início e o fim para calcular os horários livres; títulos e descrições de eventos que
        não foram criados pela SYN não são guardados. Os horários livres calculados são enviados ao serviço de IA que
        responde no WhatsApp da empresa, só para oferecer esses horários aos clientes dela, e não são usados para treinar
        modelos. A empresa pode desconectar a qualquer momento no painel do cliente (Configurações → WhatsApp e canais →
        Desconectar) ou em myaccount.google.com/permissions.
      </p>
      <p>
        O painel não lê e-mails, contatos, arquivos do Drive nem outros dados da conta Google. A permissão fica guardada
        de forma cifrada no banco de dados do painel e pode ser cancelada a qualquer momento no próprio painel
        (Configurações → Desconectar) ou em myaccount.google.com/permissions.
      </p>
      <p>
        O uso e a transferência, para qualquer outro aplicativo, de informações recebidas das APIs do Google seguem a{" "}
        <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Política de Dados do Usuário dos Serviços de API do Google
        </a>
        , incluindo os requisitos de Uso Limitado. Os dados do Google não são usados para treinar modelos de inteligência
        artificial nem para publicidade, e não são vendidos nem repassados a terceiros.
      </p>

      <h2>Onde os dados ficam</h2>
      <p>
        Num servidor contratado pela SYN, com acesso protegido. Chaves e permissões ficam cifradas. As mensagens
        enviadas à inteligência artificial (Anthropic) servem só para gerar a resposta do atendimento.
      </p>

      <h2 id="cookies">Cookies</h2>
      <p>
        Usamos apenas cookies necessários para o funcionamento: o que mantém você conectado ao painel (admin ou painel do
        cliente) e o que lembra o tema escolhido. O site de vendas não usa cookies de propaganda nem de rastreamento e não
        carrega ferramentas de terceiros. Se você bloquear os cookies no navegador, o site continua abrindo, mas não dá para
        entrar no painel.
      </p>

      <h2>Quanto tempo</h2>
      <p>
        Enquanto a empresa cliente usar o serviço da SYN, ou até alguém pedir para apagar. Ao desconectar uma conta
        Google, a permissão é apagada do painel na hora.
      </p>

      <h2>Seus direitos (LGPD)</h2>
      <p>
        Você pode pedir para ver, corrigir ou apagar os seus dados, ou tirar a permissão dada. Fale com a SynGroup pelo
        e-mail de suporte que aparece na tela de autorização do Google ou pelos canais de atendimento da SYN.
      </p>
    </PaginaLegal>
  );
}
