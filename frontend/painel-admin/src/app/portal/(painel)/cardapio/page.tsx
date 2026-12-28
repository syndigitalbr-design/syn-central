import { notFound } from "next/navigation";
import { EditorCardapio } from "@/components/cardapio/editor";
import { db } from "@/db";
import { listarCardapios } from "@/lib/cardapio";
import { exigirCliente } from "@/lib/cliente/sessao";
import { temExclusiva } from "@/lib/exclusivos";
import { CabecalhoTela } from "../ui";

/** CARDÁPIO (painel do cliente, 28/12/2026): o dono manda o cardápio novo e a IA passa a usar na hora. */
export default async function CardapioCliente() {
  const c = await exigirCliente();
  if (!temExclusiva(c.clinicaNome, "cardapio")) notFound();
  return (
    <div className="mx-auto w-full max-w-4xl">
      <CabecalhoTela titulo="Cardápio" subtitulo="Mudou um preço ou um prato? Mande o cardápio novo aqui. A IA lê, responde por ele e manda esse arquivo para os seus clientes." />
      <EditorCardapio lista={await listarCardapios(await db(), c.clinicaId)} endereco="/api/portal/cardapio" />
    </div>
  );
}
