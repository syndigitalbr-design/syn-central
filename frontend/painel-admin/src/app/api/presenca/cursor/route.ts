import { db } from "@/db";
import { adminAtualSemRenovar } from "@/lib/auth/sessao";
import { atualizarPosicao } from "@/lib/cursores";

/** A tela manda onde a pessoa está e o ponteiro do mouse (até ~20 vezes por segundo). */
export async function POST(req: Request) {
  const eu = await adminAtualSemRenovar();
  if (!eu) return new Response(null, { status: 401 });
  try {
    const d = (await req.json()) as { rota?: string; area?: "conteudo" | "menu" | null; x?: number; y?: number; saiu?: boolean };
    await atualizarPosicao(await db(), eu.id, { rota: d.rota ?? "/", area: d.area ?? null, x: Number(d.x ?? 0), y: Number(d.y ?? 0), saiu: !!d.saiu });
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 400 });
  }
}
