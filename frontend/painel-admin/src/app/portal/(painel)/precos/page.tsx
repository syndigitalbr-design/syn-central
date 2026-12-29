import { notFound } from "next/navigation";
import { EditorPrecos } from "@/components/precos/editor";
import { db } from "@/db";
import { listarCardapios } from "@/lib/cardapio";
import { exigirCliente } from "@/lib/cliente/sessao";
import { temExclusiva } from "@/lib/exclusivos";
import { lerPrecos } from "@/lib/precos";
import { CabecalhoTela } from "../ui";
import { acaoPrecosCardapioCliente, acaoPrecosCliente } from "./acoes";

/** PREÇOS (painel do cliente, 29/12/2026): o dono muda valores e promoções e a IA usa na próxima resposta. */
export default async function PrecosCliente() {
  const c = await exigirCliente();
  if (!temExclusiva(c.clinicaNome, "cardapio")) notFound();
  const banco = await db();
  const [precos, cardapios] = await Promise.all([lerPrecos(banco, c.clinicaId), listarCardapios(banco, c.clinicaId)]);
  return (
    <div className="mx-auto w-full max-w-4xl">
      <CabecalhoTela titulo="Preços" subtitulo="Mudou um valor ou acabou uma promoção? Ajuste aqui e a IA já responde certo na próxima mensagem." />
      <EditorPrecos inicial={precos} cardapios={cardapios} salvar={acaoPrecosCliente} salvarCardapio={acaoPrecosCardapioCliente} />
    </div>
  );
}
