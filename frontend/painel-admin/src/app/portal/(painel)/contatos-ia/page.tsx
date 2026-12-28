import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { exigirCliente } from "@/lib/cliente/sessao";
import { mesmoNumero } from "@/lib/numero-clinica";
import { contatosParaEscolher, lerIgnorados } from "@/lib/quem-responde";
import { CabecalhoTela } from "../ui";
import { ListasContatosIa } from "./listas";

/**
 * CONTATOS DA IA (28/12/2026, pedido do Breno, para todos os clientes): as mesmas duas listas do admin
 * (cliente → aba IA): "a IA só responde estes" (clinica_ia.numeros_ia) e "a IA nunca responde"
 * (clinica_regras.numeros_ignorados). O que um lado muda aparece no outro sozinho.
 */
export default async function ContatosIa() {
  const c = await exigirCliente();
  const banco = await db();
  const [[ia], ignorados, contatos] = await Promise.all([
    banco.select({ so: clinicaIa.numerosIa }).from(clinicaIa).where(eq(clinicaIa.clinicaId, c.clinicaId)),
    lerIgnorados(banco, c.clinicaId),
    contatosParaEscolher(banco, c.clinicaId),
  ]);
  const comNome = (n: string) => ({ numero: n, nome: contatos.find((x) => mesmoNumero(x.telefone, n))?.nome ?? null });
  return (
    <div className="mx-auto w-full max-w-4xl">
      <CabecalhoTela titulo="Contatos da IA" subtitulo="Escolha quem a sua IA responde no WhatsApp e quem ela nunca responde." />
      <ListasContatosIa so={(ia?.so ?? []).map(comNome)} nunca={ignorados.map(comNome)} contatos={contatos} />
    </div>
  );
}
