import Link from "next/link";
import { Gauge } from "lucide-react";
import { Cabecalho } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";
import { SERVICOS_SYN } from "@/lib/saude";
import { ServidorAoVivo } from "./ao-vivo";
import { UsoAoVivo } from "./uso";

export default async function Servidor() {
  await exigirAdmin();
  // a página abre na hora; as medições chegam pela própria tela, a cada 1 s
  return (
    <>
      <Cabecalho
        titulo="Servidor"
        descricao="Os serviços da SYN, verificados ao vivo."
        acoes={
          <Link href="/servidor/capacidade" className="botao botao-primario">
            <Gauge aria-hidden className="size-4" /> Capacidade e custos
          </Link>
        }
      />
      <div className="space-y-8">
        <ServidorAoVivo servicos={SERVICOS_SYN} />
        <UsoAoVivo />
      </div>
    </>
  );
}
