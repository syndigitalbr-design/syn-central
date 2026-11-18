import { adminAtualSemRenovar } from "@/lib/auth/sessao";
import { checarServicos, SERVICOS_SYN } from "@/lib/saude";

/** Saúde dos serviços, para a tela do Servidor atualizar sozinha. Exige login. */
export async function GET() {
  if (!(await adminAtualSemRenovar())) {
    return Response.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
  }
  return Response.json(await checarServicos(SERVICOS_SYN, { timeoutMs: 3_000 }), {
    headers: { "cache-control": "no-store" },
  });
}
