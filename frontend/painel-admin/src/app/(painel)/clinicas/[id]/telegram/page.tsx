import { ExternalLink } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { acaoSalvarTelegram, acaoTesteTelegram } from "./acoes";

export default async function AbaTelegram({ params }: PageProps<"/clinicas/[id]/telegram">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <Painel
        titulo="Grupo da clínica"
        descricao="O grupo do Telegram que recebe o relatório de cada atendimento desta clínica."
      >
        <Formulario acao={acaoSalvarTelegram.bind(null, id)} textoBotao="Salvar Telegram">
          <Campo
            rotulo="Chat ID do grupo"
            name="chatId"
            defaultValue={c.telegram.chatId ?? ""}
            placeholder="-1001234567890"
            ajuda="Número do grupo. Deixe vazio para parar de enviar relatórios."
          />
          <Campo
            rotulo="Link do grupo"
            name="link"
            type="url"
            defaultValue={c.telegram.link ?? ""}
            placeholder="https://t.me/+…"
            ajuda="Opcional. Serve para abrir o grupo direto daqui."
          />
        </Formulario>
      </Painel>

      <div className="space-y-6">
        <Painel titulo="Testar" descricao="Manda uma mensagem curta no grupo para ver se o bot chega lá.">
          <Formulario
            acao={acaoTesteTelegram.bind(null, id)}
            textoBotao="Enviar teste"
            textoEnviando="Enviando…"
            variante="secundario"
          />
        </Painel>
        {c.telegram.link && (
          <a
            href={c.telegram.link}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-acao hover:underline"
          >
            Abrir grupo no Telegram <ExternalLink aria-hidden className="size-4" />
          </a>
        )}
        <details className="rounded-painel border border-linha bg-superficie px-5 py-4 text-sm">
          <summary className="cursor-pointer font-semibold">Como descobrir o Chat ID</summary>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-tinta-suave">
            <li>Adicione o bot da SYN ao grupo da clínica.</li>
            <li>Adicione também o @RawDataBot ao grupo.</li>
            <li>Ele responde com um número começando em -100. Esse é o Chat ID.</li>
            <li>Copie o número e remova o @RawDataBot do grupo.</li>
          </ol>
        </details>
      </div>
    </div>
  );
}
