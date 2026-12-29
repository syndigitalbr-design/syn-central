import type { Resultado } from "@/components/formulario";
import type { Db } from "@/db";
import { tentar } from "./acao";
import { mudarPrecosCardapio } from "./cardapio";
import type { Quem } from "./catalogos";
import { salvarPrecos } from "./precos";
import type { MudancaPreco } from "./precos-texto";

/** O que a tela Preços salva, igual no painel do cliente e no admin. Quem chama já conferiu o login e a empresa. */
function dados(f: FormData): unknown {
  try {
    return JSON.parse(String(f.get("dados") ?? ""));
  } catch {
    throw new Error("Não consegui ler a tela. Atualize a página e tente de novo.");
  }
}

export const guardarPrecos = (db: Db, quem: Quem, clinicaId: string, f: FormData): Promise<Resultado> =>
  tentar("Salvo. A IA já usa na próxima resposta.", () => salvarPrecos(db, quem, clinicaId, dados(f), String(f.get("em") ?? "") || null));

export const guardarPrecosCardapio = (db: Db, quem: Quem, clinicaId: string, f: FormData): Promise<Resultado> =>
  tentar("Preços do cardápio salvos. A IA já usa na próxima resposta.", () => {
    const d = dados(f);
    const certo = (m: unknown): m is MudancaPreco => {
      const x = m as Partial<MudancaPreco> | null;
      return Number.isInteger(x?.linha) && typeof x?.texto === "string" && Array.isArray(x.valores) && x.valores.every((v) => typeof v === "string");
    };
    if (!Array.isArray(d) || !d.every(certo)) throw new Error("Não consegui ler a tela. Atualize a página e tente de novo.");
    return mudarPrecosCardapio(db, quem, clinicaId, String(f.get("id") ?? ""), d);
  });
