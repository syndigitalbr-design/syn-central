import { notFound } from "next/navigation";
import { EditorCatalogos } from "@/components/catalogos/editor";
import { db } from "@/db";
import { catalogosLigados, listarCatalogos } from "@/lib/catalogos";
import { exigirCliente } from "@/lib/cliente/sessao";
import { hojeDoCliente } from "@/lib/datas-especiais";
import { CabecalhoTela } from "../ui";

/** CATÁLOGOS (painel do cliente, 28/12/2026): o cliente troca sozinho os catálogos que a IA manda. */
export default async function Catalogos() {
  const c = await exigirCliente();
  const banco = await db();
  if (!(await catalogosLigados(banco, c.clinicaId))) notFound();
  const [lista, hoje] = await Promise.all([listarCatalogos(banco, c.clinicaId), hojeDoCliente(banco, c.clinicaId)]);
  return (
    <div className="mx-auto w-full max-w-4xl">
      <CabecalhoTela titulo="Catálogos" subtitulo="Os catálogos que a sua IA manda quando os clientes pedem. Pode ser PDF ou link." />
      <EditorCatalogos lista={lista} hoje={hoje} endereco="/api/portal/catalogos" />
    </div>
  );
}
