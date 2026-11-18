import { Trash2 } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { CATEGORIAS_DESPESA, CATEGORIAS_RECEITA } from "@/db/schema";
import { listarClinicas } from "@/lib/clinicas";
import { diaDe, listarLancamentos, mesDe, NOMES_CATEGORIA } from "@/lib/financeiro";
import { reais } from "@/lib/formato";
import { mesDaUrl, SeletorMes } from "../mes";
import { acaoApagarLancamento, acaoNovoLancamento } from "./acoes";

const estiloSelect =
  "w-full cursor-pointer rounded-campo border-2 border-contorno bg-superficie px-3.5 py-2.5 text-[15px] hover:bg-superficie-2 focus:shadow-[3px_3px_0_var(--acao)] focus:outline-none";

export default async function Lancamentos({ searchParams }: PageProps<"/dashboard/lancamentos">) {
  const { mes: mesParam } = await searchParams;
  const mes = mesDaUrl(mesParam);
  const banco = await db();
  const [lista, clinicas] = await Promise.all([listarLancamentos(banco, mes), listarClinicas(banco)]);
  const agora = new Date();
  const hoje = diaDe(agora);
  const dataPadrao = mes === mesDe(agora) ? hoje : `${mes}-01`;
  const total = (tipo: string) => lista.filter((l) => l.tipo === tipo).reduce((s, l) => s + l.valorCentavos, 0);

  return (
    <div className="grid gap-7 lg:grid-cols-[360px_1fr]">
      <Painel titulo="Novo lançamento" descricao="Uma entrada ou saída de dinheiro da SYN.">
        <Formulario acao={acaoNovoLancamento} textoBotao="Salvar lançamento">
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Tipo</span>
            <select name="categoria" required className={estiloSelect} defaultValue="servidor">
              <optgroup label="Despesas (saída)">
                {CATEGORIAS_DESPESA.map((c) => (
                  <option key={c} value={c}>{NOMES_CATEGORIA[c]}</option>
                ))}
              </optgroup>
              <optgroup label="Receitas (entrada)">
                {CATEGORIAS_RECEITA.map((c) => (
                  <option key={c} value={c}>{NOMES_CATEGORIA[c]}</option>
                ))}
              </optgroup>
            </select>
          </label>
          <Campo rotulo="Descrição" name="descricao" required placeholder="Ex.: Hostinger KVM 1" />
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Valor (R$)" name="valor" inputMode="decimal" required placeholder="49,90" />
            <Campo rotulo="Data" name="data" type="date" required defaultValue={dataPadrao} />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Clínica (opcional)</span>
            <select name="clinicaId" className={estiloSelect} defaultValue="">
              <option value="">Nenhuma, é da SYN</option>
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </label>
        </Formulario>
      </Painel>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <SeletorMes mes={mes} caminho="/dashboard/lancamentos" />
          <p className="text-sm">
            Entradas <strong>{reais(total("receita"))}</strong>, saídas <strong>{reais(total("despesa"))}</strong>
          </p>
        </div>

        {lista.length === 0 ? (
          <div className="rounded-painel border-2 border-dashed border-linha-forte bg-superficie/60 px-6 py-12 text-center text-tinta-suave">
            Nenhum lançamento neste mês. Use o formulário ao lado.
          </div>
        ) : (
          <ul className="cartao divide-y-2 divide-dashed divide-linha overflow-hidden">
            {lista.map((l) => (
              <li key={l.id} className="item-lista flex items-center gap-4 px-5 py-3">
                <span
                  aria-hidden
                  className={`grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno font-titulo text-lg font-extrabold text-[#211d3a] ${
                    l.tipo === "receita" ? "bg-secundaria" : "bg-acao"
                  }`}
                >
                  {l.tipo === "receita" ? "+" : "−"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{l.descricao}</p>
                  <p className="text-sm text-tinta-suave">
                    {NOMES_CATEGORIA[l.categoria]}, {l.data.split("-").reverse().join("/")}
                    {l.automatico && ", automático"}
                  </p>
                </div>
                <p className={`shrink-0 font-titulo text-lg font-extrabold tabular-nums ${l.tipo === "despesa" ? "text-falha" : ""}`}>
                  {l.tipo === "despesa" ? "−" : "+"}
                  {reais(l.valorCentavos)}
                </p>
                <Formulario
                  acao={acaoApagarLancamento.bind(null, l.id)}
                  textoBotao="Apagar"
                  textoEnviando="…"
                  variante="perigo"
                  className="shrink-0 [&_button]:px-3 [&_button]:py-1.5 [&_button]:text-xs"
                  confirmar={`Apagar "${l.descricao}" (${reais(l.valorCentavos)})?`}
                />
              </li>
            ))}
          </ul>
        )}
        <p className="flex items-center gap-2 text-sm text-tinta-suave">
          <Trash2 aria-hidden className="size-4" />
          Mensalidades automáticas podem ser apagadas se a clínica não pagou naquele mês.
        </p>
      </div>
    </div>
  );
}
