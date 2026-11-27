import { Formulario } from "@/components/formulario";
import { QuadroMontagem } from "@/components/montagem";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { apagarDeVezAcao, restaurarClinicaAcao, tentarDeNovoAcao } from "@/app/(painel)/clinicas/acoes";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { dataHora } from "@/lib/formato";
import { DIAS_NA_LIXEIRA, limparLixeiraDeVezEmQuando, listarLixeira } from "@/lib/orquestracao";

const diasAte = (d: Date | null) => (d ? Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86_400_000)) : DIAS_NA_LIXEIRA);

/** Clínicas excluídas: ficam 30 dias aqui (dá para restaurar) e depois são apagadas de vez. */
export default async function Lixeira() {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const banco = await db();
  const nomeArea = (await nomesDasOpcoes(banco)).area;
  limparLixeiraDeVezEmQuando(banco);
  const lista = await listarLixeira(banco);

  if (lista.length === 0) {
    return (
      <Painel titulo="Lixeira" faixa="verde" descricao={`Clientes excluídos ficam aqui por ${DIAS_NA_LIXEIRA} dias.`}>
        <p className="text-sm text-tinta-suave">A lixeira está vazia.</p>
      </Painel>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-tinta-suave">
        Clientes excluídos ficam aqui por {DIAS_NA_LIXEIRA} dias e depois são apagadas de vez, com as conversas.
        Restaurar monta tudo de novo e pede um QR Code novo.
      </p>
      {lista.map((c) => (
        <div key={c.id} className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <Painel titulo={c.nome} faixa="roxo" descricao={`${nomeArea(c.nicho)} · excluída em ${c.excluidaEm ? dataHora(c.excluidaEm) : "—"}`}>
            <p className="mb-3 text-sm">
              Apagada de vez em <b>{diasAte(c.apagarEm)} dia{diasAte(c.apagarEm) === 1 ? "" : "s"}</b>.
            </p>
            <div className="flex flex-wrap gap-2">
              <Formulario acao={restaurarClinicaAcao.bind(null, c.id)} textoBotao="Restaurar" textoEnviando="Restaurando…" variante="secundario" />
              <Formulario
                acao={apagarDeVezAcao.bind(null, c.id)}
                textoBotao="Apagar agora"
                textoEnviando="Apagando…"
                variante="perigo"
                confirmar={`Apagar ${c.nome} de vez, com todas as conversas? Não dá para desfazer.`}
              />
            </div>
          </Painel>
          {c.montagem && (
            <QuadroMontagem operacao={c.montagem.operacao} etapas={c.montagem.etapas} tentarDeNovo={tentarDeNovoAcao.bind(null, c.id)} />
          )}
        </div>
      ))}
    </div>
  );
}
