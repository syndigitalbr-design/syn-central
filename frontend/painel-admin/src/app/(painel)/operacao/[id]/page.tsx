import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { ETAPAS_CRM } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_ETAPA, obterContato } from "@/lib/crm";
import { dataHora } from "@/lib/formato";
import { acaoMoverEtapa, acaoNota, acaoSalvarContato, acaoVirarClinica } from "../acoes";
import { CamposContato } from "../campos";

/** Telefone só com dígitos e 55 na frente, para o link do WhatsApp. */
function paraWhatsapp(tel: string) {
  const d = tel.replace(/\D/g, "");
  return d.length === 10 || d.length === 11 ? `55${d}` : d;
}

export default async function FichaContato({ params }: PageProps<"/operacao/[id]">) {
  await exigirAdmin();
  const { id } = await params;
  const c = await obterContato(await db(), id);
  if (!c) notFound();

  const atalho = "inline-flex items-center gap-1.5 rounded-full border-2 border-contorno px-3 py-1 text-sm font-bold shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5";

  return (
    <>
      <Cabecalho
        titulo={c.empresa}
        descricao={[c.responsavel, c.cidade, NOMES_ETAPA[c.etapa]].filter(Boolean).join(", ")}
        acoes={
          <Link href="/operacao" className="pilula text-sm">
            Voltar para a Operação
          </Link>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {c.telefone && (
          <>
            <a href={`https://wa.me/${paraWhatsapp(c.telefone)}`} target="_blank" rel="noreferrer" className={`${atalho} bg-secundaria text-[#211d3a]`}>
              <MessageCircle aria-hidden className="size-4" /> WhatsApp
            </a>
            <a href={`tel:${c.telefone.replace(/[^\d+]/g, "")}`} className={`${atalho} bg-acao text-[#211d3a]`}>
              <Phone aria-hidden className="size-4" /> Ligar
            </a>
          </>
        )}
        {c.email && (
          <a href={`mailto:${c.email}`} className={`${atalho} bg-superficie`}>
            <Mail aria-hidden className="size-4" /> E-mail
          </a>
        )}
        <span className="mx-1 h-6 w-px bg-linha" aria-hidden />
        {ETAPAS_CRM.map((e) => (
          <form key={e} action={acaoMoverEtapa.bind(null, c.id, e)}>
            <button aria-current={c.etapa === e ? "true" : undefined} className="pilula py-1 text-sm">
              {NOMES_ETAPA[e]}
            </button>
          </form>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Painel titulo="Dados" faixa="amarelo">
          <Formulario acao={acaoSalvarContato.bind(null, c.id)} textoBotao="Salvar">
            <CamposContato v={c} />
          </Formulario>
        </Painel>

        <div className="space-y-4">
          <Painel titulo={c.clinicaId ? "Já é cliente" : "Fechou negócio?"} faixa="verde">
            {c.clinicaId ? (
              <Link href={`/clinicas/${c.clinicaId}`} className="botao botao-secundario">
                Abrir o cliente
              </Link>
            ) : (
              <Formulario
                acao={acaoVirarClinica.bind(null, c.id)}
                textoBotao="Virou cliente: criar cliente"
                textoEnviando="Criando…"
                confirmar={`Criar o cliente "${c.empresa}" com a mensalidade combinada?`}
              >
                <p className="text-sm text-tinta-suave">
                  Cria o cliente com nome, responsável, telefone e mensalidade daqui, e marca como fechado.
                </p>
              </Formulario>
            )}
          </Painel>

          <Painel titulo="Anotações" faixa="roxo">
            <Formulario acao={acaoNota.bind(null, c.id)} textoBotao="Anotar" textoEnviando="Salvando…" variante="secundario">
              <AreaTexto rotulo="Nova anotação" name="texto" rows={2} placeholder="Ex.: Pediu proposta para 2 unidades" required />
            </Formulario>
            <ol className="mt-3 max-h-80 space-y-2 overflow-y-auto">
              {c.notas.length === 0 && <li className="text-sm text-tinta-suave">Nenhuma anotação ainda.</li>}
              {c.notas.map((n) => (
                <li key={n.id} className="rounded-xl border-2 border-linha bg-superficie-2 px-3 py-2">
                  <p className="text-sm whitespace-pre-wrap">{n.texto}</p>
                  <p className="mt-0.5 text-xs text-tinta-suave">
                    {n.autor ?? "Sistema"}, {dataHora(n.criadoEm)}
                  </p>
                </li>
              ))}
            </ol>
          </Painel>
        </div>
      </div>
    </>
  );
}
