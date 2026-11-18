import { Cabecalho } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth/sessao";
import { checarServicos, SERVICOS_SYN } from "@/lib/saude";
import { ServidorAoVivo } from "./ao-vivo";

export default async function Servidor() {
  await exigirAdmin();
  const inicial = await checarServicos(SERVICOS_SYN, { timeoutMs: 3_000 });
  return (
    <>
      <Cabecalho titulo="Servidor" descricao="Os serviços da SYN, verificados ao vivo." />
      <ServidorAoVivo inicial={inicial} />
    </>
  );
}
