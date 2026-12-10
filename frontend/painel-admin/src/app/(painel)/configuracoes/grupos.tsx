import Link from "next/link";
import { Formulario } from "@/components/formulario";
import { AreaTexto, Painel, Selecao } from "@/components/ui";
import { db } from "@/db";
import { lerConfigIaGrupo, MODELO_IA_GRUPO, numerosDaSyn, PROMPT_PADRAO_IA_GRUPO } from "@/lib/ia-grupo-dono";
import { acaoConfigIaGrupo } from "./acoes-grupos";

/**
 * Configurações → GRUPOS (09/12/2026): o número padrão da SYN que entra (e cria) o grupo
 * "Fale com a IA" de cada cliente, e o prompt PRÓPRIO dessa IA (separado do de qualquer cliente).
 */
export async function AbaGrupos() {
  const banco = await db();
  const [cfg, numeros] = await Promise.all([lerConfigIaGrupo(banco), numerosDaSyn(banco)]);
  const atual = numeros.find((n) => n.id === cfg.recursoInstanciaId) ?? numeros.find((n) => n.principal) ?? numeros[0] ?? null;
  return (
    <Painel
      titulo="Grupo Fale com a IA"
      faixa="roxo"
      descricao="Cada cliente pode ter um grupo com o dono, os vendedores da SYN e o número padrão da SYN. A IA responde o dono lá com o prompt abaixo, que é só dela: não usa o prompt de nenhum cliente, nem o da SYN como cliente."
    >
      <div className="p-4">
        <Formulario acao={acaoConfigIaGrupo} textoBotao="Salvar">
          <div className="space-y-4">
            {numeros.length === 0 ? (
              <p className="text-sm font-semibold text-falha">
                Nenhum número da SYN conectado.{" "}
                <Link href="/controle" className="underline">
                  Conectar em Operação → Controle
                </Link>
              </p>
            ) : (
              <div>
                <Selecao rotulo="Número padrão da SYN" name="numero" defaultValue={atual?.id ?? ""} opcoes={numeros.map((n) => [n.id, `${n.nome}${n.principal ? " (principal do Controle)" : ""}`])} />
                <span className="mt-1 block text-sm text-tinta-suave">É por ele que o grupo é criado e que a IA responde. Ele sempre está no grupo.</span>
              </div>
            )}
            {/* 10/12/2026: liga/desliga é por grupo, no topo da conversa dele (Conversas → Grupos) */}
            <p className="rounded-xl bg-superficie-2 px-3 py-2 text-sm">
              Ligar ou desligar a IA é <b>em cada grupo</b>: abra o cliente → Conversas → Grupos → o grupo. Grupo novo começa com a IA desligada.
            </p>
            <AreaTexto rotulo="Prompt da IA do grupo" name="prompt" defaultValue={cfg.prompt} rows={14} ajuda={`Modelo: ${MODELO_IA_GRUPO}. Os dados do cliente (nome, ramo, plano, dono) entram sozinhos no fim.`} />
            {cfg.prompt !== PROMPT_PADRAO_IA_GRUPO && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="restaurar" className="size-4" />
                Voltar ao prompt padrão ao salvar
              </label>
            )}
          </div>
        </Formulario>
      </div>
    </Painel>
  );
}
