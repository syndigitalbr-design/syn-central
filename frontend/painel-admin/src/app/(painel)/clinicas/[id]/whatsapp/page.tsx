import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { Formulario } from "@/components/formulario";
import { FotoClinica } from "@/components/foto-clinica";
import { Aviso, Campo, Painel, Sinal } from "@/components/ui";
import { telefone } from "@/lib/formato";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { evolution } from "@/lib/integracoes/evolution";
import { sinalWhatsapp } from "@/lib/rotulos";
import { sincronizarWhatsapp } from "@/lib/whatsapp";
import { mesmoNumero } from "@/lib/numero-clinica";
import { acaoConectar, acaoDesconectar, acaoReconectar, acaoTrocarNumero, acaoVincular } from "./acoes";
import { QrWhatsapp } from "./qr";

export default async function AbaWhatsapp({ params, searchParams }: PageProps<"/clinicas/[id]/whatsapp">) {
  const { id } = await params;
  const { qr } = await searchParams;
  const c = await clinicaDaRota(id);

  let status = c.whatsapp.status;
  let erro: string | null = null;
  try {
    status = await sincronizarWhatsapp(await db(), await evolution(), id);
  } catch (e) {
    erro = e instanceof Error ? e.message : "Não foi possível consultar a Evolution.";
  }
  const [estado, texto] = erro ? (["falha", "Evolution indisponível"] as const) : sinalWhatsapp[status];
  const esperado = c.whatsapp.numeroEsperado;
  const numeroErrado = status === "conectado" && !!c.whatsapp.numero && !!esperado && !mesmoNumero(c.whatsapp.numero, esperado);

  return (
    <div className="space-y-6">
      {/* confere a situação na Evolution sozinho: depois de escanear, muda sem F5 */}
      <AtualizarSozinho segundos={10} />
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
        {numeroErrado && (
          <div className="mb-4">
            <Aviso tipo="erro">
              Conectou o número {telefone(c.whatsapp.numero!)}, mas o da clínica é {telefone(esperado!)}. Use “Reconectar” com o celular
              certo, ou troque o número da clínica abaixo.
            </Aviso>
          </div>
        )}

        {status === "sem_instancia" && !erro && (
          <div className="space-y-3">
            <p className="max-w-prose">
              Esta clínica ainda não tem WhatsApp. Ao clicar em conectar, criamos na Evolution uma conexão chamada{" "}
              <code className="codigo">syn-{c.slug}</code> e mostramos o QR Code para escanear
              com o celular da clínica.
            </p>
            <Formulario acao={acaoConectar.bind(null, id)} textoBotao="Conectar WhatsApp" textoEnviando="Criando…" />
          </div>
        )}

        {(status === "conectando" || status === "desconectado") && !erro && <QrWhatsapp id={id} iniciar={qr === "1"} />}

        {status === "conectado" && !erro && (
          <div className="flex flex-wrap items-center gap-3">
            <FotoClinica nome={c.nome} foto={c.whatsapp.foto} />
            <p className="min-w-0 flex-1">
              {c.whatsapp.nomePerfil && <strong className="block">{c.whatsapp.nomePerfil}</strong>}
              {c.whatsapp.numero && <span className="block tabular-nums">{telefone(c.whatsapp.numero)}</span>}
              <span className="text-sm text-tinta-suave">
                Conectado pela conexão <code className="codigo">{c.whatsapp.instancia}</code> da Evolution. A foto e o nome
                vêm do próprio WhatsApp e se atualizam sozinhos.
              </span>
            </p>
          </div>
        )}
      </Painel>

      <Painel
        titulo="Número da clínica"
        descricao="O WhatsApp que deve ser conectado aqui. A Evolution confere se o número existe antes de salvar."
      >
        <Formulario acao={acaoTrocarNumero.bind(null, id)} textoBotao={esperado ? "Trocar número" : "Salvar número"} variante="secundario" className="flex flex-wrap items-end gap-3">
          <Campo
            rotulo="WhatsApp da clínica"
            name="numero"
            inputMode="tel"
            required
            defaultValue={esperado ? telefone(esperado) : ""}
            placeholder="11 99999-0000"
            className="max-w-xs"
          />
        </Formulario>
      </Painel>

      {c.whatsapp.instancia && status === "conectado" && (
        <Painel
          titulo="Reconectar"
          descricao="Use se o WhatsApp parou de receber ou se for trocar o celular: desconecta e já mostra um QR Code novo para escanear."
        >
          <Formulario
            acao={acaoReconectar.bind(null, id)}
            textoBotao="Reconectar (QR Code novo)"
            textoEnviando="Desconectando…"
            variante="secundario"
            confirmar={`Reconectar o WhatsApp de ${c.nome}? Ele desconecta agora e só volta depois de escanear o QR Code novo.`}
          />
        </Painel>
      )}

      {c.whatsapp.instancia && (
        <Painel
          titulo="Desconectar"
          descricao="Tira o número da clínica do sistema. Ninguém recebe resposta até conectar de novo."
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
          titulo="Usar uma conexão que já existe"
          descricao="Na Evolution, cada número de WhatsApp conectado ganha um nome (lá aparece como “instância”). O número de teste de vocês, por exemplo, se chama syn-teste. Se o número desta clínica já está conectado lá, digite o nome para ligar os dois."
        >
          <Formulario
            acao={acaoVincular.bind(null, id)}
            textoBotao="Ligar a esta clínica"
            textoEnviando="Conferindo…"
            variante="secundario"
          >
            <Campo rotulo="Nome da conexão na Evolution" name="instancia" placeholder="syn-teste" required className="max-w-sm" />
          </Formulario>
        </Painel>
      )}
    </div>
  );
}
