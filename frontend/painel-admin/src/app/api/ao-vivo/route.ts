import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cookies } from "next/headers";
import { db } from "@/db";
import { assinar, chamadosPendentes, type EventoAoVivo } from "@/lib/ao-vivo";
import { marcarPresenca, removerPresenca } from "@/lib/auth/presenca";
import { sessaoAtual } from "@/lib/auth/servico";
import { adminAtualSemRenovar, COOKIE_SESSAO } from "@/lib/auth/sessao";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Sinal de vida a cada 20 s: impede o Cloudflare/Easypanel de fechar a linha parada.
 * A cada sinal o login é conferido de novo: acesso removido ou login vencido = linha fechada.
 */
const SINAL_DE_VIDA_MS = 20_000;
/** Depois que a linha cai, espera um pouco antes de tirar a pessoa de "online" (F5 não pisca). */
const TOLERANCIA_SAIDA_MS = 5_000;

/** Versão do painel que está rodando: a tela compara e se atualiza sozinha quando sai versão nova. */
const VERSAO = (() => {
  try {
    return readFileSync(join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    // sem BUILD_ID (next dev): versão fixa, senão cada compilação recarregava a tela em laço
    return process.env.NODE_ENV === "production" ? `inicio-${Date.now()}` : "dev";
  }
})();

// quantas linhas abertas cada aparelho tem (uma por aba)
const global_ = globalThis as unknown as { __synLinhas?: Map<string, number> };
const linhas = (global_.__synLinhas ??= new Map());

/**
 * Linha aberta com cada tela do painel (Server-Sent Events): o servidor manda na hora
 * tudo o que mudou. A tela reconecta sozinha se cair (ex.: durante uma atualização).
 */
export async function GET(req: Request) {
  const eu = await adminAtualSemRenovar();
  if (!eu) return Response.json({ erro: "Sessão expirada." }, { status: 401 });
  const token = (await cookies()).get(COOKIE_SESSAO)?.value ?? "";
  const aparelho = createHash("sha256").update(token).digest("hex");

  const codificar = new TextEncoder();
  let encerrar = () => {};

  const corpo = new ReadableStream<Uint8Array>({
    start(controle) {
      const enviar = (texto: string) => {
        try {
          controle.enqueue(codificar.encode(texto));
        } catch {
          encerrar();
        }
      };
      const enviarEvento = (e: EventoAoVivo) => enviar(`event: ${e.evento}\ndata: ${JSON.stringify(e.dados)}\n\n`);

      // "retry": se cair, o navegador tenta de novo em 2 s
      enviar(`retry: 2000\nevent: ola\ndata: ${JSON.stringify({ versao: VERSAO, eu: eu.id })}\n\n`);
      const cancelar = assinar(enviarEvento);
      // chamados para reunião que chegaram enquanto a tela estava fechada (valem 15 min)
      for (const c of chamadosPendentes(eu.id)) enviarEvento({ evento: "chamado", dados: c });
      const vida = setInterval(async () => {
        const valido = await sessaoAtual(await db(), token, new Date(), env().SESSION_IDLE_MINUTES, false).catch(
          () => undefined, // banco fora do ar por um instante: não derruba ninguém
        );
        if (valido === null) {
          enviar(`event: sair\ndata: {}\n\n`);
          return encerrar();
        }
        enviar(`: vivo\n\n`);
      }, SINAL_DE_VIDA_MS);

      linhas.set(aparelho, (linhas.get(aparelho) ?? 0) + 1);
      marcarPresenca(aparelho, eu.id, new Date());

      let encerrado = false;
      encerrar = () => {
        if (encerrado) return;
        encerrado = true;
        cancelar();
        clearInterval(vida);
        const restam = (linhas.get(aparelho) ?? 1) - 1;
        if (restam > 0) linhas.set(aparelho, restam);
        else {
          linhas.delete(aparelho);
          setTimeout(() => {
            if (!linhas.has(aparelho)) removerPresenca(aparelho);
          }, TOLERANCIA_SAIDA_MS).unref();
        }
        try {
          controle.close();
        } catch {
          // já fechada
        }
      };
      req.signal.addEventListener("abort", () => encerrar());
    },
    cancel() {
      encerrar();
    },
  });

  return new Response(corpo, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      // no-transform: nada no caminho pode compactar/segurar os avisos
      "cache-control": "no-cache, no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
