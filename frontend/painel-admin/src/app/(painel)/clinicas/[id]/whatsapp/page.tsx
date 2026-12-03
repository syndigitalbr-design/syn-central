import Link from "next/link";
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
import { lerSituacaoEntrada } from "@/lib/whatsapp-entrada";
import {
  acaoConectar,
  acaoDesconectar,
  acaoReconectar,
  acaoTrocarNumero,
  acaoVincular,
} from "./acoes";
import { QrWhatsapp } from "./qr";
import { EscolhaConexao, PainelMeta } from "./meta";
import { NumerosWhatsapp } from "@/components/whatsapp/numeros";
import { acaoAtualizarGastosMeta } from "../../../dashboard/whatsapp/acoes";

export default async function AbaWhatsapp({
  params,
}: PageProps<"/clinicas/[id]/whatsapp">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  // números do WhatsApp (03/12/2026, etapa 6): conversas e, na API oficial, gastos e limite
  const { numerosDoCliente, sincronizarGastosMeta } =
    await import("@/lib/whatsapp/meta-gastos");
  if (c.whatsapp.conexao === "meta")
    await sincronizarGastosMeta(await db()).catch(() => null);
  const [numeros, dolar] = await Promise.all([
    numerosDoCliente(await db(), id),
    (await import("@/lib/cotacao-dolar"))
      .cotacaoDolar(await db())
      .then((d) => d.valor),
  ]);
  // API oficial da Meta (03/12/2026, etapa 4): o cliente escolhe por onde fala; na Meta, o menu dela
  if (c.whatsapp.conexao === "meta") {
    const { lerPerfilMeta } = await import("@/lib/whatsapp/meta-cliente");
    const perfil = c.whatsapp.metaPhoneNumberId
      ? await lerPerfilMeta(await db(), id).catch(() => null)
      : null;
    const mm = await import("@/lib/whatsapp/meta-modelos");
    const escolhidos = await mm.modelosDoCliente(await db(), id);
    const todos = await mm.listarModelos(await db()).catch(() => null);
    return (
      <div className="space-y-6">
        <EscolhaConexao id={id} atual="meta" />
        <PainelMeta
          id={id}
          w={c.whatsapp}
          perfil={perfil}
          nomeCliente={c.nome}
          modelos={{
            escolhidos,
            aprovados: (todos ?? [])
              .filter((x) => x.status === "APPROVED")
              .map((x) => x.nome),
            lidos: todos !== null,
          }}
        />
        <Painel
          titulo="Números do WhatsApp"
          descricao="Últimos 30 dias. Na API oficial, também os gastos que a Meta cobra e quantas pessoas ainda dá para chamar hoje."
        >
          <NumerosWhatsapp
            n={numeros}
            dolar={dolar}
            atualizar={acaoAtualizarGastosMeta}
          />
        </Painel>
      </div>
    );
  }

  let status = c.whatsapp.status;
  let erro: string | null = null;
  try {
    status = await sincronizarWhatsapp(await db(), await evolution(), id);
  } catch (e) {
    erro =
      e instanceof Error
        ? e.message
        : "Não foi possível consultar a Evolution.";
  }
  const [estado, texto] = erro
    ? (["falha", "Evolution indisponível"] as const)
    : sinalWhatsapp[status];
  const esperado = c.whatsapp.numeroEsperado;
  // só compara quando o WhatsApp devolveu um número de telefone de verdade (às vezes vem um
  // identificador interno, "@lid", que não é o número: aí não dá para comparar e não avisa)
  const numeroConectado =
    c.whatsapp.numero && /^55\d{10,11}$/.test(c.whatsapp.numero)
      ? c.whatsapp.numero
      : null;
  const entrada = await lerSituacaoEntrada(await db());
  const diretoNoPainel = !!c.whatsapp.webhookUrl?.includes(
    "/api/whatsapp/entrada/",
  );
  const numeroErrado =
    status === "conectado" &&
    !!numeroConectado &&
    !!esperado &&
    !mesmoNumero(numeroConectado, esperado);

  return (
    <div className="space-y-6">
      {/* confere a situação na Evolution sozinho: depois de escanear, muda sem F5 */}
      <AtualizarSozinho segundos={10} />
      <EscolhaConexao id={id} atual="evolution" />
      <Painel
        titulo="Conexão"
        descricao="O número de WhatsApp da empresa, onde a IA atende os pacientes."
        acoes={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/controle/grupos?cliente=${id}`}
              className="botao botao-secundario px-3 py-1.5 text-sm"
            >
              Criar grupo de avisos
            </Link>
            <Sinal estado={estado} rotulo={texto} />
          </span>
        }
      >
        {erro && (
          <div className="mb-4">
            <Aviso tipo="erro">{erro}</Aviso>
          </div>
        )}
        {numeroErrado && (
          <div className="mb-4">
            <Aviso tipo="erro">
              Conectou o número {telefone(c.whatsapp.numero!)}, mas o da empresa
              é {telefone(esperado!)}. Use “Reconectar” com o celular certo, ou
              troque o número da empresa abaixo.
            </Aviso>
          </div>
        )}

        {status === "sem_instancia" && !erro && (
          <div className="space-y-3">
            <p className="max-w-prose">
              Este cliente ainda não tem WhatsApp. Ao clicar em conectar,
              criamos na Evolution uma conexão chamada{" "}
              <code className="codigo">syn-{c.slug}</code> e mostramos o QR Code
              para escanear com o celular da empresa.
            </p>
            <Formulario
              acao={acaoConectar.bind(null, id)}
              textoBotao="Conectar WhatsApp"
              textoEnviando="Criando…"
            />
          </div>
        )}

        {(status === "conectando" || status === "desconectado") && !erro && (
          <QrWhatsapp id={id} />
        )}

        {status === "conectado" && !erro && (
          <div className="flex flex-wrap items-center gap-3">
            <FotoClinica nome={c.nome} foto={c.whatsapp.foto} />
            <p className="min-w-0 flex-1">
              {c.whatsapp.nomePerfil && (
                <strong className="block">{c.whatsapp.nomePerfil}</strong>
              )}
              {c.whatsapp.numero && (
                <span className="block tabular-nums">
                  {telefone(c.whatsapp.numero)}
                </span>
              )}
              <span className="text-sm text-tinta-suave">
                Conectado pela conexão{" "}
                <code className="codigo">{c.whatsapp.instancia}</code> da
                Evolution. A foto e o nome vêm do próprio WhatsApp e se
                atualizam sozinhos.
              </span>
              <span
                className={`mt-1 block text-sm font-semibold ${diretoNoPainel ? "text-ok" : "text-tinta-suave"}`}
              >
                {diretoNoPainel
                  ? "✓ As mensagens chegam direto no painel: qualquer número que mandar mensagem aparece em Conversas."
                  : (entrada?.detalhe ??
                    "As mensagens ainda vão pelo n8n. O painel confere e passa a receber direto em até 10 minutos.")}
              </span>
            </p>
          </div>
        )}
      </Painel>

      <Painel
        titulo="Número da empresa"
        descricao="O WhatsApp que deve ser conectado aqui. A Evolution confere se o número existe antes de salvar."
      >
        <Formulario
          acao={acaoTrocarNumero.bind(null, id)}
          textoBotao={esperado ? "Trocar número" : "Salvar número"}
          variante="secundario"
          className="flex flex-wrap items-end gap-3"
        >
          <Campo
            rotulo="WhatsApp da empresa"
            name="numero"
            inputMode="tel"
            required
            defaultValue={esperado ? telefone(esperado) : ""}
            placeholder="11 99999-0000"
            className="max-w-xs"
          />
        </Formulario>
      </Painel>

      {c.whatsapp.instancia && status === "conectado" && !erro && (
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

      {/* só aparece com tudo conectado (WhatsApp + Evolution respondendo) */}
      {c.whatsapp.instancia && status === "conectado" && !erro && (
        <Painel
          titulo="Desconectar"
          descricao="Desconecta na hora: o aparelho sai de “Dispositivos conectados” no celular da empresa e some a foto e o número daqui. Ninguém recebe resposta até conectar de novo. Se tiver um QR Code aberto, ele fecha para todos."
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
          descricao="Na Evolution, cada número de WhatsApp conectado ganha um nome (lá aparece como “instância”). O número de teste de vocês, por exemplo, se chama syn-teste. Se o número deste cliente já está conectado lá, digite o nome para ligar os dois."
        >
          <Formulario
            acao={acaoVincular.bind(null, id)}
            textoBotao="Ligar a este cliente"
            textoEnviando="Conferindo…"
            variante="secundario"
          >
            <Campo
              rotulo="Nome da conexão na Evolution"
              name="instancia"
              placeholder="syn-teste"
              required
              className="max-w-sm"
            />
          </Formulario>
        </Painel>
      )}
      <Painel
        titulo="Números do WhatsApp"
        descricao="Últimos 30 dias. Na API oficial, também os gastos que a Meta cobra e quantas pessoas ainda dá para chamar hoje."
      >
        <NumerosWhatsapp n={numeros} dolar={dolar} />
      </Painel>
    </div>
  );
}
