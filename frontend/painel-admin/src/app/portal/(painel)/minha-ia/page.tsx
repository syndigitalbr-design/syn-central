import { eq } from "drizzle-orm";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { exigirCliente } from "@/lib/cliente/sessao";
import { arvoreComportamento, categoriasDoCliente, ehPrioridade, lerComportamento } from "@/lib/ia-contexto";
import { CabecalhoTela } from "../ui";
import { BuscaInteligente } from "@/components/busca-inteligente";
import { acaoMinhaIa } from "./acoes";

/**
 * MINHA IA (02/12/2026): o próprio cliente escolhe o jeito da IA dele, pelos nichos e subnichos que
 * a SYN montou (só os que já têm prompt). Ele vê o nome e a explicação de cada opção, nunca o prompt.
 * A proteção (antijailbreak) vale sempre e não aparece aqui.
 */
export default async function MinhaIa() {
  const c = await exigirCliente();
  const banco = await db();
  const [cats, [ia]] = await Promise.all([lerComportamento(banco), banco.select({ ids: clinicaIa.comportamentoIds }).from(clinicaIa).where(eq(clinicaIa.clinicaId, c.clinicaId))]);
  const emUso = new Set(categoriasDoCliente(cats, ia?.ids ?? null).map((x) => x.id));
  const nichos = arvoreComportamento(cats)
    .filter((n) => !ehPrioridade(n))
    .map((n) => ({ ...n, subs: n.subs.filter((s) => s.texto.trim()) }))
    .filter((n) => n.subs.length);
  const opcao = "flex h-full min-h-[72px] cursor-pointer gap-2.5 rounded-xl border border-linha bg-superficie p-3 transition has-[:checked]:border-ok has-[:checked]:bg-ok/10";

  return (
    <div>
      <CabecalhoTela titulo="Minha IA" subtitulo="Escolha como a sua IA conversa com os seus clientes. O que ela sabe do seu negócio continua com a SYN." />
      {nichos.length === 0 ? (
        <p className="rounded-2xl border border-linha bg-superficie p-5 text-sm text-tinta-media">As opções ainda estão sendo preparadas pela SYN. Volte em breve.</p>
      ) : (
        <Formulario acao={acaoMinhaIa} textoBotao="Salvar o jeito da minha IA" className="space-y-4">
          <p className="text-sm text-tinta-media">
            Em cada assunto, marque o que combina com a sua empresa. Onde diz <b>escolha um</b>, as opções são opostas. Assunto sem nada marcado fica de fora. Vale a partir da próxima resposta.
          </p>
          <BuscaInteligente placeholder="Buscar (ex.: emoji, tom, alegre, preço)…" />
          <div className="grid items-stretch gap-4 lg:grid-cols-2">
            {nichos.map((n) => {
              const uma = n.escolha === "uma";
              const marcados = n.subs.filter((s) => emUso.has(s.id));
              return (
                <fieldset key={n.id} data-busca-grupo={n.nome} className={`h-full rounded-2xl border p-4 ${marcados.length ? "border-ok bg-ok/5" : "border-linha bg-superficie"}`}>
                  <legend className="px-1 text-sm font-semibold">
                    {n.nome} <span className="text-xs font-normal text-tinta-media">· {uma ? "escolha um" : "pode marcar vários"}</span>
                  </legend>
                  <div className="mt-1 grid auto-rows-fr gap-2 sm:grid-cols-2">
                    {uma && (
                      <label className={opcao}>
                        <input type="radio" name={`uma:${n.id}`} value="" defaultChecked={!marcados.length} className="mt-0.5 size-4 shrink-0" />
                        <span className="text-sm font-medium">Deixar de fora</span>
                      </label>
                    )}
                    {n.subs.map((s) => (
                      <label key={s.id} data-busca={`${n.nome} ${s.nome} ${s.descricao ?? ""}`} className={opcao}>
                        <input type={uma ? "radio" : "checkbox"} name={uma ? `uma:${n.id}` : "ids"} value={s.id} defaultChecked={emUso.has(s.id)} className="mt-0.5 size-4 shrink-0" />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{s.nome}</span>
                          {s.descricao && <span className="line-clamp-2 block text-xs text-tinta-media" title={s.descricao}>{s.descricao}</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
        </Formulario>
      )}
    </div>
  );
}
