import "server-only";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "./acao";
import { importarReservas } from "./reservas-importar";
import { fusoDoCliente, lerInicio } from "./agenda-ia";
import {
  DIAS_SEMANA,
  alterarReserva,
  camposDaConfig,
  cancelarReserva,
  criarReserva,
  diaDe,
  limiteBistro,
  definirLimiteDoDia,
  fecharDia,
  lerConfigReservas,
  limitesDoDia,
  lugaresDoDia,
  marcarPresenca,
  ocupacaoPorDia,
  reservasDoDia,
  reservasNoBistro,
  salvarConfigReservas,
  somarDia,
  type ConfigReservas,
  type Reserva,
} from "./reservas";

/**
 * TELA RESERVAS (18/12/2026): o mesmo conteúdo no admin (Clientes → Reservas) e no painel do cliente
 * (Reservas). Aqui ficam a leitura dos dados e as ações dos formulários; quem chama confere o login
 * (exigirEscrita no admin, exigirCliente no painel do cliente) e diz a origem.
 */

export type QuemMexe = { clinicaId: string; adminId: string | null; origem: "painel" | "cliente"; podeLigar: boolean };

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export async function dadosDaTela(clinicaId: string, diaPedido: string | undefined, agora = new Date()) {
  const banco = await db();
  const fuso = await fusoDoCliente(banco, clinicaId);
  const hoje = diaDe(agora, fuso);
  const dia = diaPedido && DIA.test(diaPedido) ? diaPedido : hoje;
  const cfg = await lerConfigReservas(banco, clinicaId);
  const lista = await reservasDoDia(banco, clinicaId, dia, fuso);
  // os próximos 7 dias a partir de hoje, com a lotação de cada um
  const dias = Array.from({ length: 7 }, (_, i) => somarDia(hoje, i));
  const ocup = await ocupacaoPorDia(banco, clinicaId, limitesDoDia(dias[0], fuso).de, limitesDoDia(dias[6], fuso).ate, fuso);
  return {
    fuso,
    hoje,
    dia,
    cfg,
    lista,
    limite: lugaresDoDia(cfg, dia),
    bistro: cfg.bistro && { limite: limiteBistro(cfg, dia), feitas: reservasNoBistro(lista) },
    ocupados: lista.filter((r) => !r.teste && (r.status === "confirmada" || r.status === "chegou")).reduce((t, r) => t + r.pessoas, 0),
    proximos: dias.map((d) => ({ dia: d, ocupados: ocup.get(d) ?? 0, limite: lugaresDoDia(cfg, d), aberto: !!cfg.dias[new Date(`${d}T12:00:00Z`).getUTCDay()] && !cfg.fechados.includes(d) })),
  };
}

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(txt(f, k).replace(",", "."));

async function inicioDoForm(clinicaId: string, f: FormData) {
  const data = txt(f, "data");
  const hora = txt(f, "hora");
  if (!DIA.test(data) || !/^\d{2}:\d{2}$/.test(hora)) throw new Error("Escolha o dia e a hora.");
  const inicio = lerInicio(`${data} ${hora}`, await fusoDoCliente(await db(), clinicaId));
  if (!inicio) throw new Error("Dia ou hora inválidos.");
  return inicio;
}

export async function telaCriar(q: QuemMexe, f: FormData): Promise<Resultado> {
  return tentar("Reserva feita. O grupo de reservas recebe o aviso.", async () =>
    criarReserva(
      await db(),
      q.clinicaId,
      { inicio: await inicioDoForm(q.clinicaId, f), pessoas: Math.round(num(f, "pessoas")), nome: txt(f, "nome"), telefone: txt(f, "telefone"), obs: txt(f, "obs"), origem: q.origem },
      { adminId: q.adminId, agora: new Date() },
    ),
  );
}

/** Colar várias reservas de uma vez (21/12/2026): veja src/lib/reservas-importar.ts. */
export async function telaImportar(q: QuemMexe, f: FormData): Promise<Resultado> {
  try {
    const r = await importarReservas(await db(), q.clinicaId, txt(f, "lista"), { adminId: q.adminId, agora: new Date(), origem: q.origem });
    const partes = [
      `${r.criadas} ${r.criadas === 1 ? "reserva entrou" : "reservas entraram"}`,
      r.repetidas ? `${r.repetidas} já ${r.repetidas === 1 ? "existia" : "existiam"} (não duplicou)` : "",
      r.erros.length ? `${r.erros.length} com problema: ${r.erros.join(" · ")}` : "",
    ].filter(Boolean);
    const texto = `${partes.join(". ")}.`.replace(/\.\.$/, ".");
    return r.criadas || r.repetidas ? { ok: texto } : { erro: texto };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para importar." };
  }
}

export async function telaAlterar(q: QuemMexe, id: string, f: FormData): Promise<Resultado> {
  return tentar("Reserva alterada.", async () =>
    alterarReserva(
      await db(),
      q.clinicaId,
      id,
      { inicio: await inicioDoForm(q.clinicaId, f), pessoas: Math.round(num(f, "pessoas")), nome: txt(f, "nome"), telefone: txt(f, "telefone"), obs: txt(f, "obs") },
      { adminId: q.adminId, agora: new Date() },
    ),
  );
}

export async function telaCancelar(q: QuemMexe, id: string, f: FormData): Promise<Resultado> {
  return tentar("Reserva cancelada.", async () => cancelarReserva(await db(), q.clinicaId, id, txt(f, "motivo") || `cancelada no ${q.origem === "cliente" ? "painel da empresa" : "painel da SYN"}`, { adminId: q.adminId, agora: new Date() }));
}

export async function telaPresenca(q: QuemMexe, id: string, status: Reserva["status"]): Promise<Resultado> {
  if (status === "cancelada") return { erro: "Use Cancelar." };
  return tentar(status === "chegou" ? "Marcado: chegou." : status === "nao_veio" ? "Marcado: não veio." : "Voltou a confirmada.", async () => marcarPresenca(await db(), q.clinicaId, id, status, { adminId: q.adminId, agora: new Date() }));
}

export async function telaFecharDia(q: QuemMexe, dia: string, fechar: boolean): Promise<Resultado> {
  return tentar(fechar ? "Dia fechado: a IA não aceita mais reservas nele." : "Dia aberto de novo para reservas.", async () => fecharDia(await db(), q.adminId, q.clinicaId, dia, fechar));
}

/**
 * O que a pessoa mudou, por cima do que está salvo AGORA (23/12/2026). `_veio` são os campos como a tela
 * dela mostrava: campo igual ao que veio não foi mexido, então vale o do banco (o outro painel pode ter
 * mudado). Sem `_veio` (tela aberta antes desta versão), vale tudo o que foi enviado.
 */
function juntar(f: FormData, atual: ConfigReservas): FormData {
  let veio: Record<string, string>;
  try {
    veio = JSON.parse(txt(f, "_veio")) as Record<string, string>;
  } catch {
    return f;
  }
  const g = new FormData();
  const limpo = (v: string) => v.replace(/\r\n/g, "\n").trim();
  for (const [k, banco] of Object.entries(camposDaConfig(atual))) {
    const enviado = f.get(k);
    g.set(k, typeof enviado !== "string" || limpo(enviado) === limpo(String(veio[k] ?? "")) ? banco : enviado);
  }
  return g;
}

/** Um limite do formulário: vazio = null (segue o padrão). */
const limiteDe = (f: FormData, k: string) => (txt(f, k) ? num(f, k) : null);

/** O padrão e o limite de cada dia da semana (22/12/2026). */
export async function telaLimites(q: QuemMexe, f: FormData): Promise<Resultado> {
  return tentar("Limites salvos. A IA já usa os novos números.", async () => {
    const banco = await db();
    const atual = await lerConfigReservas(banco, q.clinicaId);
    const g = juntar(f, atual);
    await salvarConfigReservas(banco, q.adminId, q.clinicaId, { ...atual, lugares: num(g, "lugares"), lugaresSemana: DIAS_SEMANA.map((_, i) => limiteDe(g, `limite_${i}`)) });
  });
}

/** Bistrô (sacada): limite de cada dia da semana e até que horas a mesa fica guardada. Tudo vazio = não tem. */
export async function telaBistro(q: QuemMexe, f: FormData): Promise<Resultado> {
  return tentar("Bistrô salvo. A IA já usa os novos números.", async () => {
    const banco = await db();
    const atual = await lerConfigReservas(banco, q.clinicaId);
    const g = juntar(f, atual);
    await salvarConfigReservas(banco, q.adminId, q.clinicaId, { ...atual, bistro: { semana: DIAS_SEMANA.map((_, i) => limiteDe(g, `bistro_${i}`)), ate: txt(g, "bistro_ate") } });
  });
}

/** O limite só desta data. */
export async function telaLimiteDoDia(q: QuemMexe, dia: string, f: FormData): Promise<Resultado> {
  return tentar(txt(f, "limite") ? "Limite deste dia salvo." : "Este dia voltou a seguir o limite normal.", async () => definirLimiteDoDia(await db(), q.adminId, q.clinicaId, dia, limiteDe(f, "limite")));
}

export type ModoReservas = "ligado" | "teste" | "desligado";
/** Ligar para os clientes, só teste ou desligar (só a SYN; o painel do cliente não tem esse botão). */
export async function telaModo(q: QuemMexe, modo: ModoReservas): Promise<Resultado> {
  if (!q.podeLigar) return { erro: "Só a SYN liga e desliga as reservas." };
  return tentar(modo === "ligado" ? "Ligada para os clientes." : modo === "teste" ? "Só teste no WhatsApp." : "Desligada.", async () => {
    const banco = await db();
    await salvarConfigReservas(banco, q.adminId, q.clinicaId, { ...(await lerConfigReservas(banco, q.clinicaId)), ligado: modo === "ligado", soTeste: modo === "teste" });
  });
}

export async function telaConfig(q: QuemMexe, f: FormData): Promise<Resultado> {
  return tentar("Configuração das reservas salva.", async () => {
    const banco = await db();
    const atual = await lerConfigReservas(banco, q.clinicaId);
    const g = juntar(f, atual);
    const cfg: Partial<ConfigReservas> = {
      ...atual,
      dias: DIAS_SEMANA.map((_, i) => {
        const abre = txt(g, `d${i}_abre`);
        const fecha = txt(g, `d${i}_fecha`);
        return abre && fecha ? { abre, fecha } : null;
      }),
      maxPorReserva: num(g, "maxPorReserva"),
      antecedenciaMin: Math.round(num(g, "antecedenciaH") * 60),
      diasAFrente: num(g, "diasAFrente"),
      lembreteHoras: num(g, "lembreteHoras"),
      lembreteTexto: txt(g, "lembreteTexto"),
    };
    await salvarConfigReservas(banco, q.adminId, q.clinicaId, cfg);
  });
}
