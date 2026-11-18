import { db } from "@/db";
import { adminAtualSemRenovar } from "@/lib/auth/sessao";
import { usoDoServidor, type UsoServidor } from "@/lib/integracoes/easypanel";

/** Guarda a última leitura por 2 s: várias abas abertas não sobrecarregam o Easypanel. */
const global_ = globalThis as unknown as { __synUso?: { em: number; dados: Promise<UsoServidor | null> } };
const VALIDADE_MS = 2_000;

/** Uso de processador, memória e disco (máquina e cada serviço), vindo do Easypanel. Exige login. */
export async function GET() {
  if (!(await adminAtualSemRenovar())) {
    return Response.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
  }
  const agora = Date.now();
  if (!global_.__synUso || agora - global_.__synUso.em > VALIDADE_MS) {
    const dados = db().then((d) => usoDoServidor(d));
    global_.__synUso = { em: agora, dados };
    dados.catch(() => {
      if (global_.__synUso?.dados === dados) global_.__synUso = undefined; // erro não fica guardado
    });
  }
  try {
    const uso = await global_.__synUso.dados;
    return Response.json(uso ? { configurado: true, ...uso } : { configurado: false }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro desconhecido.";
    return Response.json({ configurado: true, erro: msg }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
