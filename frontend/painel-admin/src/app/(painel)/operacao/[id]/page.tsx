import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { ETAPAS_CRM } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_ETAPA, obterContato } from "@/lib/crm";
import { acaoApagarLead, acaoMoverEtapa, acaoSalvarContato, acaoVirarClinica } from "../acoes";
import { CamposContato } from "../campos";
import { LinhaDoTempo, paraWhatsapp, RegistrarContato } from "../lead";
import { linhaDoTempo } from "@/lib/crm-interacoes";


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

          <Painel titulo="Apagar lead" descricao="Tira o lead da Operação de vez (com a linha do tempo, tarefas e cadências).">
            <Formulario acao={acaoApagarLead.bind(null, c.id)} textoBotao="Apagar lead" textoEnviando="Apagando…" variante="perigo" className="" confirmar={`Apagar "${c.empresa}" de vez? Somem também a linha do tempo, as tarefas e as cadências dele (e os eventos no Google Agenda). Não dá para desfazer. Se só não deu certo, prefira mover para "Perdido".`} />
          </Painel>

          <Painel titulo="Registrar contato" faixa="roxo" descricao="Ligação, WhatsApp, e-mail, reunião… com o resultado e o próximo passo.">
            <RegistrarContato id={c.id} />
          </Painel>
          <Painel titulo="Linha do tempo">
            <div className="max-h-[28rem] overflow-y-auto pr-1">
              <LinhaDoTempo linhas={await linhaDoTempo(await db(), c.id)} />
            </div>
          </Painel>
        </div>
      </div>
    </>
  );
}
