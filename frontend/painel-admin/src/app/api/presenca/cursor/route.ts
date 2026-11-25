import { db } from "@/db";
import { adminAtualSemRenovar } from "@/lib/auth/sessao";
import { atualizarPosicao, transmitirCampo } from "@/lib/cursores";

/** A tela manda onde a pessoa está e o ponteiro do mouse (até ~20 vezes por segundo). */
export async function POST(req: Request) {
  const eu = await adminAtualSemRenovar();
  if (!eu) return new Response(null, { status: 401 });
  try {
    const d = (await req.json()) as {
      rota?: string;
      titulo?: string;
      area?: "conteudo" | "menu" | null;
      x?: number;
      y?: number;
      saiu?: boolean;
      campo?: string;
      valor?: string;
    };
    // campo digitado ao vivo
    if (typeof d.campo === "string") {
      await transmitirCampo(await db(), eu.id, { rota: d.rota ?? "/", campo: d.campo, valor: d.valor ?? "" });
      return new Response(null, { status: 204 });
    }
    await atualizarPosicao(await db(), eu.id, {
      rota: d.rota ?? "/",
      titulo: d.titulo,
      area: d.area ?? null,
      x: Number(d.x ?? 0),
      y: Number(d.y ?? 0),
      saiu: !!d.saiu,
    });
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 400 });
  }
}
