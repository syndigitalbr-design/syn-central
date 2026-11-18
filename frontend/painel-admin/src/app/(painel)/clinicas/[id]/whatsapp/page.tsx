import { Formulario } from "@/components/formulario";
import { Aviso, Campo, Painel, Sinal } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { evolution, IntegracaoIndisponivel } from "@/lib/integracoes/evolution";
import { sinalWhatsapp } from "@/lib/rotulos";
import { sincronizarWhatsapp } from "@/lib/whatsapp";
import { acaoConectar, acaoDesconectar, acaoVincular } from "./acoes";
import { QrWhatsapp } from "./qr";

export default async function AbaWhatsapp({ params }: PageProps<"/clinicas/[id]/whatsapp">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);

  let status = c.whatsapp.status;
  let erro: string | null = null;
  try {
    status = await sincronizarWhatsapp(await db(), evolution(), id);
  } catch (e) {
    erro = e instanceof IntegracaoIndisponivel ? e.message : "Não foi possível consultar a Evolution.";
  }
  const [estado, texto] = erro ? (["falha", "Evolution indisponível"] as const) : sinalWhatsapp[status];

  return (
    <div className="space-y-6">
      <Painel
        titulo="Conexão"
        descricao="O número de WhatsApp da clínica, onde a IA atende os pacientes."
        acoes={<Sinal estado={estado} rotulo={texto} />}
      >
        {erro && (
          <div className="mb-4">
            <Aviso tipo="erro">{erro}</Aviso>
          </div>
        )}

        {status === "sem_instancia" && !erro && (
          <div className="space-y-3">
            <p className="max-w-prose">
              Esta clínica ainda não tem WhatsApp. Ao conectar, criamos o canal{" "}
              <code className="rounded bg-papel px-1">syn-{c.slug}</code> e mostramos o QR Code para escanear
              com o celular da clínica.
            </p>
            <Formulario acao={acaoConectar.bind(null, id)} textoBotao="Conectar WhatsApp" textoEnviando="Criando…" />
          </div>
        )}

        {(status === "conectando" || status === "desconectado") && !erro && <QrWhatsapp id={id} />}

        {status === "conectado" && !erro && (
          <p>
            Conectado pelo canal <code className="rounded bg-papel px-1">{c.whatsapp.instancia}</code>. As
            mensagens dos pacientes já chegam ao atendimento.
          </p>
        )}
      </Painel>

      {c.whatsapp.instancia && (
        <Painel
          titulo="Desconectar"
          descricao="Tira o número da clínica do sistema. A IA para de responder até conectar de novo."
        >
          <Formulario
            acao={acaoDesconectar.bind(null, id)}
            textoBotao="Desconectar WhatsApp"
            textoEnviando="Desconectando…"
            variante="perigo"
            confirmar={`Desconectar o WhatsApp de ${c.nome}? A IA vai parar de responder.`}
          />
        </Painel>
      )}

      {status === "sem_instancia" && (
        <Painel
          titulo="Usar um canal que já existe"
          descricao="Se o número já está na Evolution (como o syn-teste), digite o nome do canal para ligá-lo a esta clínica."
        >
          <Formulario
            acao={acaoVincular.bind(null, id)}
            textoBotao="Vincular canal"
            textoEnviando="Conferindo…"
            variante="secundario"
          >
            <Campo rotulo="Nome do canal na Evolution" name="instancia" placeholder="syn-teste" required className="max-w-sm" />
          </Formulario>
        </Painel>
      )}
    </div>
  );
}
