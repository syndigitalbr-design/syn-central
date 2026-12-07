import Link from "next/link";
import { ExternalLink, Mail, MessageCircle, Phone, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { RESULTADOS_INTERACAO, TIPOS_INTERACAO } from "@/db/schema";
import { NOMES_CANAL, NOMES_ETAPA, NOMES_TEMPERATURA, type Etapa } from "@/lib/crm";
import { NOMES_RESULTADO, NOMES_TIPO } from "@/lib/crm-interacoes";
import { reais } from "@/lib/formato";
import { acaoApagarLead, acaoEscreverFollowup, acaoRegistrarInteracao } from "./acoes";
import { FollowupIa } from "./followup-ia";
import { MensagemPronta } from "./mensagens";
import { MudarEtapa } from "./mudar-etapa";

/** Telefone só com dígitos e 55 na frente, para o link do WhatsApp. */
export function paraWhatsapp(tel: string) {
  const d = tel.replace(/\D/g, "");
  return d.length === 10 || d.length === 11 ? `55${d}` : d;
}

const quando = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Amanhã às 09:00 (Brasília), no formato do campo de data e hora. */
function amanha9h(): string {
  const d = new Date(Date.now() - 3 * 3600_000 + 86_400_000);
  return `${d.toISOString().slice(0, 10)}T09:00`;
}

const campo = "w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm";

/** "Registrar contato": o que foi feito, o resultado e o próximo passo (obrigatório para lead ativo). */
export function RegistrarContato({ id }: { id: string }) {
  return (
    <Formulario acao={acaoRegistrarInteracao.bind(null, id)} textoBotao="Registrar" textoEnviando="Registrando…" className="space-y-2.5">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-bold">1. Como você falou com ele?</span>
          <select name="tipo" defaultValue="whatsapp" className={campo} id="registrar-tipo">
            {TIPOS_INTERACAO.map((t) => (
              <option key={t} value={t}>
                {NOMES_TIPO[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-bold">2. O que aconteceu?</span>
          <select name="resultado" defaultValue="" className={campo}>
            <option value="">Só uma conversa</option>
            {RESULTADOS_INTERACAO.map((r) => (
              <option key={r} value={r}>
                {NOMES_RESULTADO[r]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block font-bold">3. Resumo em uma frase (opcional)</span>
        <textarea name="conteudo" rows={2} maxLength={3000} className={campo} placeholder="Ex.: Pediu proposta para 2 unidades" />
      </label>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <label className="block text-sm">
          <span className="mb-1 block font-bold">4. Quando falar de novo?</span>
          <input type="datetime-local" name="proximoPasso" defaultValue={amanha9h()} className={campo} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-bold">Como</span>
          <select name="proximoTipo" defaultValue="followup" className={campo}>
            <option value="followup">Follow-up</option>
            <option value="ligacao">Ligação</option>
            <option value="reuniao">Reunião</option>
            <option value="tarefa">Tarefa</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-tinta-suave">
        O lead entra no Hoje na data do passo 4, para ninguém esquecer dele. Se no passo 2 escolher “Agendou reunião”, ele vai para Reunião marcada e a reunião é criada nessa data.
      </p>
    </Formulario>
  );
}

type Linha = { id: string; tipo: (typeof TIPOS_INTERACAO)[number]; direcao: string; resultado: (typeof RESULTADOS_INTERACAO)[number] | null; conteudo: string | null; data: Date; autor: string | null };

/** Linha do tempo: tudo o que aconteceu com o lead. */
export function LinhaDoTempo({ linhas }: { linhas: Linha[] }) {
  if (!linhas.length) return <p className="text-sm text-tinta-suave">Nada registrado ainda.</p>;
  return (
    <ol className="relative space-y-3 border-l-2 border-linha pl-4">
      {linhas.map((l) => (
        <li key={l.id} className="relative">
          <span aria-hidden className={`absolute top-1.5 -left-[23px] size-3 rounded-full border-2 border-contorno ${l.tipo === "nota" ? "bg-superficie-2" : "bg-acao"}`} />
          <p className="text-sm">
            <strong>{NOMES_TIPO[l.tipo]}</strong>
            {l.resultado && <span className="ml-1.5 rounded-full bg-secundaria/25 px-1.5 text-xs font-bold">{NOMES_RESULTADO[l.resultado]}</span>}
          </p>
          {l.conteudo && <p className="text-sm whitespace-pre-wrap text-tinta-suave">{l.conteudo}</p>}
          <p className="text-xs text-tinta-suave">
            {quando(l.data)}
            {l.autor ? ` · ${l.autor.split(/\s+/)[0]}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}

type Lead = {
  id: string;
  empresa: string;
  responsavel: string | null;
  cidade: string | null;
  bairro?: string | null;
  nicho?: string | null;
  porque?: string | null;
  etapa: Etapa;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  temperatura: "frio" | "morno" | "quente";
  canalOrigem: keyof typeof NOMES_CANAL | null;
  valorMensalCentavos: number;
  proximoFollowupEm: Date | null;
};

type PropsFicha = {
  lead: Lead;
  linhas: Linha[];
  /** Link para fechar (na gaveta); sem ele, a ficha fica fixa na tela (Prospectar). */
  fechar?: string;
  modelos?: { id: string; canal: (typeof TIPOS_INTERACAO)[number]; nome: string; texto: string }[];
  cadencias?: { id: string; nome: string }[];
};

/** Tudo do lead: contatos, etapa, próximo passo, IA, mensagens prontas, registrar contato e linha do tempo. */
export function FichaDoLead({ lead, linhas, fechar, modelos = [] }: PropsFicha) {
  const tel = lead.whatsapp || lead.telefone;
  const atalho = "inline-flex items-center gap-1.5 rounded-full border-2 border-contorno px-3 py-1 text-sm font-bold shadow-[2px_2px_0_var(--sombra)]";
  return (
    <>
      <header className="flex items-start gap-2 border-b-2 border-dashed border-linha p-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-titulo text-xl font-extrabold">{lead.empresa}</h2>
          <p className="text-sm text-tinta-suave">
            {[lead.responsavel, lead.nicho, [lead.cidade, lead.bairro].filter(Boolean).join(" · ")].filter(Boolean).join(", ") || "Sem contato definido"}
          </p>
          {lead.porque && <p className="mt-1 text-sm">💡 {lead.porque}</p>}
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-acao/25 px-2 font-bold">{NOMES_ETAPA[lead.etapa]}</span>
            <span className="rounded-full bg-superficie-2 px-2 font-bold">{NOMES_TEMPERATURA[lead.temperatura]}</span>
            {lead.canalOrigem && <span className="rounded-full bg-superficie-2 px-2 font-bold">{NOMES_CANAL[lead.canalOrigem]}</span>}
            {lead.valorMensalCentavos > 0 && <span className="rounded-full bg-secundaria/25 px-2 font-bold">{reais(lead.valorMensalCentavos)}/mês</span>}
          </p>
        </div>
        {fechar && (
          <Link href={fechar} scroll={false} className="rounded-full p-1.5 hover:bg-superficie-2" aria-label="Fechar">
            <X aria-hidden className="size-5" />
          </Link>
        )}
      </header>
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <div className="flex flex-wrap gap-2">
          {tel && (
            <>
              <a href={`https://wa.me/${paraWhatsapp(tel)}`} target="_blank" rel="noreferrer" className={`${atalho} bg-secundaria text-[#211d3a]`}>
                <MessageCircle aria-hidden className="size-4" /> WhatsApp
              </a>
              <a href={`tel:${tel.replace(/[^\d+]/g, "")}`} className={`${atalho} bg-acao text-[#211d3a]`}>
                <Phone aria-hidden className="size-4" /> Ligar
              </a>
            </>
          )}
          {lead.email && (
            <a href={`mailto:${lead.email}`} className={`${atalho} bg-superficie`}>
              <Mail aria-hidden className="size-4" /> E-mail
            </a>
          )}
          <Link href={`/operacao/${lead.id}`} className={`${atalho} bg-superficie`}>
            <ExternalLink aria-hidden className="size-4" /> Ficha completa
          </Link>
        </div>
        <MudarEtapa id={lead.id} etapa={lead.etapa} />
        <p className={`text-sm font-bold ${lead.proximoFollowupEm && lead.proximoFollowupEm < new Date() ? "text-falha" : ""}`}>
          Próximo passo: {lead.proximoFollowupEm ? quando(lead.proximoFollowupEm) : "nenhum marcado"}
        </p>
        <FollowupIa contatoId={lead.id} tel={tel} email={lead.email} escrever={acaoEscreverFollowup} canalInicial={tel ? "whatsapp" : lead.email ? "email" : "dm_instagram"} />
        {modelos.length > 0 && (
          <details className="rounded-xl border-2 border-linha p-3">
            <summary className="cursor-pointer font-extrabold">Mensagens prontas ({modelos.length})</summary>
            <ul className="mt-2 space-y-3">
              {modelos.map((m) => (
                <li key={m.id}>
                  <p className="text-xs font-bold">
                    {NOMES_TIPO[m.canal]} · {m.nome}
                  </p>
                  <p className="my-1 rounded-lg bg-superficie-2 p-2 text-sm whitespace-pre-line">{m.texto}</p>
                  <MensagemPronta canal={m.canal} texto={m.texto} tel={tel} email={lead.email} pequeno />
                </li>
              ))}
            </ul>
          </details>
        )}
        <section>
          <h3 className="mb-2 font-extrabold">Registrar contato</h3>
          <RegistrarContato id={lead.id} />
        </section>
        <section>
          <h3 className="mb-2 font-extrabold">Linha do tempo</h3>
          <LinhaDoTempo linhas={linhas} />
        </section>
        <section className="border-t-2 border-dashed border-linha pt-4">
          <Formulario
            acao={acaoApagarLead.bind(null, lead.id)}
            textoBotao="Apagar lead"
            textoEnviando="Apagando…"
            variante="perigo"
            className=""
            confirmar={`Apagar "${lead.empresa}" de vez? Somem também a linha do tempo, as tarefas e as cadências dele (e os eventos no Google Agenda). Não dá para desfazer. Se só não deu certo, prefira mover para "Perdido".`}
          />
        </section>
      </div>
    </>
  );
}

/** Ficha do lead aberta ao lado do quadro (sem sair da tela). Esc fecha. */
export function GavetaLead(p: PropsFicha & { fechar: string }) {
  return (
    <>
      <Link href={p.fechar} scroll={false} aria-label="Fechar a ficha" className="fixed inset-0 z-40 bg-black/30 md:bg-black/20" />
      <aside
        aria-label={`Ficha de ${p.lead.empresa}`}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l-2 border-contorno bg-superficie shadow-[-6px_0_0_var(--sombra)]"
      >
        <FichaDoLead {...p} />
      </aside>
    </>
  );
}
