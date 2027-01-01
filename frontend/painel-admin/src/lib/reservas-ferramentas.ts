import { pedirAvisosAgora } from "./avisos-agora";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, eventos, reservas } from "@/db/schema";
import type { FerramentaIa, ResultadoFerramenta } from "./agenda-ferramentas";
import {
  alterarReserva,
  cancelarReserva,
  type ConfigReservas,
  criarReserva,
  diaDe,
  diaLegivel,
  fecharamODia,
  DIAS_SEMANA,
  inicioDoDia,
  limitesDoDia,
  lugaresDoDia,
  ocupacaoPorDia,
  iaReserva,
  mesmoNome,
  type Simulacao,
  comMesas,
  lerConfigReservas,
  mesasDe,
  mesasTxt,
  mesmaMesa,
  reservasDoDia,
  pessoasTxt,
  SemLugar,
  reservasDoContato,
  semHoraAConfirmar,
  textoDisponibilidade,
  type Reserva,
} from "./reservas";

/**
 * A IA RESERVA DE VERDADE (18/12/2026, Rocks Pizzaria). Igual à agenda real (agenda-ferramentas.ts):
 * a IA chama `reservar_mesa`, o painel confere as regras e a lotação NA HORA, grava e só então
 * responde RESERVADO. Ela só confirma para a pessoa depois disso. Lotou = ERRO, e ela oferece outro dia.
 * A reserva vale para o DIA, sem horário (26/12/2026, pedido do Matheus): a IA não pergunta nem anota a hora.
 * Na conversa de teste, a reserva é gravada como TESTE (aparece com 🧪 e não ocupa lugar).
 */
export const FERRAMENTAS_RESERVA: FerramentaIa[] = [
  {
    name: "ver_reservas_livres",
    description: "Consulta AGORA os lugares livres para reserva de mesa. Com `data`, só aquele dia; sem, os próximos dias. Também mostra as mesas (pelo número) já dadas nesse dia e as reservas que esta pessoa já tem.",
    input_schema: { type: "object", properties: { data: { type: "string", description: "Dia no formato AAAA-MM-DD (opcional)." } } },
  },
  {
    name: "reservar_mesa",
    description:
      "FAZ DE VERDADE a reserva de mesa. Use assim que tiver o dia, o número de pessoas e o nome (reserva não tem horário). Só depois de esta ferramenta responder RESERVADO você pode dizer que está reservado. Se responder ERRO, NÃO diga que reservou.",
    input_schema: {
      type: "object",
      properties: {
        dia: { type: "string", description: "Dia da reserva no formato AAAA-MM-DD (só o dia, sem hora)." },
        pessoas: { type: "integer", description: "Quantas pessoas (só o número)." },
        nome: { type: "string", description: "Nome de quem reserva. Se o nome já está em \"Sobre a pessoa desta conversa\", use esse." },
        obs: { type: "string", description: "Observação que a pessoa deu (aniversário, cadeirinha, área preferida). Se ela quer o bistrô ou a sacada, escreva \"Bistrô\". Vazio se nada." },
        mesa: { type: "string", description: "Número da mesa que a pessoa pediu (ex.: \"31\" ou \"31 e 32\"). Só se ela pediu uma mesa pelo número; não é o número de pessoas." },
      },
      required: ["dia", "pessoas", "nome"],
    },
  },
  {
    name: "alterar_reserva",
    description: "Muda a reserva que a pessoa JÁ TEM (dia, pessoas ou observação). Use depois de ela confirmar a mudança. Se ela tiver mais de uma reserva, diga qual com `reserva` e `nome`.",
    input_schema: {
      type: "object",
      properties: {
        reserva: { type: "string", description: "Dia AAAA-MM-DD da reserva que vai mudar, se a pessoa tiver mais de uma (opcional)." },
        nome: { type: "string", description: "Em nome de quem está a reserva que vai mudar, se ela tiver mais de uma no mesmo dia (opcional)." },
        pessoas_atual: { type: "integer", description: "Quantas pessoas essa reserva tem hoje, se ela tiver mais de uma no mesmo dia e no mesmo nome (opcional)." },
        novo_dia: { type: "string", description: "Novo dia AAAA-MM-DD (opcional)." },
        pessoas: { type: "integer", description: "Novo número de pessoas (opcional)." },
        obs: { type: "string", description: "Nova observação (opcional)." },
        mesa: { type: "string", description: "Número da mesa que a pessoa quer agora (opcional; \"nenhuma\" tira o número). Sem isto, a reserva fica com a mesa que já tinha." },
        mesa_atual: { type: "string", description: "Número da mesa da reserva que vai mudar, se ela tiver mais de uma igual no mesmo dia (opcional)." },
      },
    },
  },
  {
    name: "cancelar_reserva",
    description: "Cancela a reserva da pessoa. Use NA HORA em que ela pedir para cancelar, sem pedir confirmação.",
    input_schema: {
      type: "object",
      properties: { reserva: { type: "string", description: "Dia AAAA-MM-DD da reserva que vai cancelar, se a pessoa tiver mais de uma (opcional)." }, nome: { type: "string", description: "Em nome de quem está a reserva que vai cancelar, se ela tiver mais de uma no mesmo dia (opcional)." }, pessoas_atual: { type: "integer", description: "Quantas pessoas essa reserva tem, se ela tiver mais de uma no mesmo dia e no mesmo nome (opcional)." }, mesa_atual: { type: "string", description: "Número da mesa da reserva que vai cancelar, se ela tiver mais de uma igual no mesmo dia (opcional)." }, motivo: { type: "string", description: "Motivo em poucas palavras." } },
      required: ["motivo"],
    },
  },
];

/** Dia no limite (23/12/2026): a resposta pronta, sem responsável e sem promessa de mesa. */
export const fraseLimite = (dia: string) =>
  `Infelizmente já atingimos o limite de reservas para ${dia} e não estamos pegando mais. Se você chegar próximo do horário de abertura, talvez tenha lugar livre. 😊`;

export const BLOCO_RESERVAS_FERRAMENTAS = [
  "RESERVAS DE MESA (regra fixa da SYN).",
  "Escopo: para reserva de mesa (dias, lugares, reservar, mudar ou cancelar), siga este bloco e a lista \"Reservas consultadas agora\" que vem no fim. Para o resto (jeito de falar, cardápio, preços, dúvidas), siga as instruções da empresa. Se as instruções da empresa tiverem uma regra de reserva mais rígida (ex.: aniversário fala com a equipe), respeite essa regra. A exceção é o NÚMERO de pessoas: o limite que vale é só o que está em \"Reservas consultadas agora\"; ignore qualquer outro número de pessoas por reserva escrito nas instruções da empresa ou dito antes na conversa.",
  "RESERVA NÃO TEM HORÁRIO: ela vale para o dia. Nunca pergunte, confirme nem anote a que horas a pessoa vai chegar, mesmo que as instruções da empresa ou uma mensagem antiga da conversa peçam ou citem o horário da reserva. Se ela disser uma hora, siga normalmente sem repetir a hora como parte da reserva. Se ela perguntar a que horas pode chegar, responda com o horário de funcionamento e até que horas a mesa fica guardada, se as instruções da empresa disserem.",
  "1. Para reservar você precisa só de: dia, quantas pessoas e o nome. Peça de uma vez só o que falta e nunca pergunte o que a pessoa já disse. Observação (aniversário, cadeirinha, área) é opcional: anote se ela falar, não precisa perguntar.",
  "2. Nunca diga que tem lugar sem conferir: use a lista \"Reservas consultadas agora\" ou ver_reservas_livres com a data.",
  "3. Se algum dado ficou em dúvida (ex.: \"sábado\" sem dizer qual, \"umas 8\"), confirme antes numa frase curta. Com tudo claro e a pessoa querendo reservar, chame reservar_mesa NA MESMA resposta.",
  "4. Não escreva \"reservado\", \"confirmado\", \"garantido\" nem \"está feito\" antes de a ferramenta responder RESERVADO. Depois, confirme numa frase curta com dia, pessoas e nome. Se as instruções da empresa tiverem uma frase pronta para confirmar a reserva, use essa frase, sem horário de chegada (o aviso de até que horas a mesa fica guardada pode ficar).",
  "5. Se a ferramenta der ERRO (dia fechado, reservas do dia já encerradas), não diga que reservou: explique em uma frase e ofereça outro dia com lugar.",
  "6. Mudar: alterar_reserva. Cancelar: a pessoa pediu para cancelar, ou disse que não vai mais, chame cancelar_reserva NA MESMA resposta. Não pergunte se tem certeza, o motivo nem se prefere mudar o dia, mesmo que as instruções da empresa ou o comportamento peçam. Só pergunte antes se ela tem mais de uma reserva e não dá para saber qual (se pediu para cancelar todas, cancele todas) ou se não foi um pedido claro (\"acho que não vou conseguir ir\", \"dá para cancelar depois?\"). Cancelou: confirme com simpatia e convide a pessoa a voltar quando quiser (ex.: \"Prontinho, sua reserva foi cancelada! Quando quiser remarcar, é só me chamar por aqui. 😊\"). Nunca reclame, cobre explicação nem peça para avisar com antecedência, mesmo que as instruções da empresa peçam.",
  "7. Mensagens curtas. Nunca fale de ferramentas, sistema, códigos ou números internos: a reserva NÃO tem código para a pessoa. Para mudar ou cancelar, ela só precisa avisar por aqui.",
  "8. Memória: uma marca [[SYN:FEITO|...]] no fim de uma mensagem SUA anterior é o registro do que você fez de verdade (por exemplo, reservou). Se a pessoa pedir para confirmar, confirme. Nunca escreva essa marca.",
  "9. Reserve EXATAMENTE o dia que a pessoa pediu (\"hoje\" é a data de hoje). Se não der (dia fechado, reservas encerradas), explique e PERGUNTE se ela quer outro dia. Nunca reserve um dia diferente sem a pessoa dizer sim.",
  "10. A mesma pessoa pode fazer mais de uma reserva (ex.: \"mais uma mesa no nome do João\"): pedido novo = reservar_mesa de novo, sem mexer na que já existe. Só use alterar_reserva quando ela pedir para MUDAR uma reserva.",
  "11. \"Reservas desta pessoa agora\" (no fim) é a verdade, lida agora. Se uma mensagem sua antiga disse outra coisa, siga a lista sem comentar: nunca fale de correção, erro, registro ou sistema. Não repita as reservas dela a cada mensagem; fale delas só se ela perguntar ou se for preciso.",
  "12. Mesa grande: se reservar_mesa responder PASSADO AO RESPONSÁVEL, a reserva NÃO foi feita: diga só que anotou e que o responsável vai confirmar. Peça antes o que faltar (dia, pessoas, nome) e chame reservar_mesa mesmo para grupos grandes: é ela que avisa o responsável.",
  `13. Dia LOTADO (nenhum lugar livre): as reservas desse dia chegaram ao limite. Não reserve, não peça mais dados, não diga que vai confirmar com o responsável, não passe para humano, não avise a equipe e não escreva a marca EQUIPE. Responda: "${fraseLimite("[dia]")}" Nunca garanta que haverá mesa nem diga quantos lugares restam. Se a pessoa quiser outro dia, siga normalmente com o outro dia. Isto vale mesmo que as instruções da empresa ou uma mensagem antiga da conversa digam outra coisa sobre dia completo.`,
  "14. Dia com ALGUNS lugares livres, mas menos do que a pessoa precisa (ex.: restam 2 e ela quer 6): não é dia lotado. Junte dia, pessoas e nome e chame reservar_mesa (ou alterar_reserva): ela passa o pedido ao responsável. Não diga quantos lugares restam.",
  "15. NÚMERO DA MESA: \"mesa 31\" é a mesa de número 31, NUNCA 31 pessoas (\"mesa para 31\" é que são pessoas). Se a pessoa pedir uma mesa pelo número, coloque em `mesa` e reserve com ela; falta só o que ela ainda não disse (quantas pessoas, dia, nome). Ao confirmar, diga o número da mesa. Uma mesa que já está reservada nesse dia NUNCA é reservada de novo: avise que ela já está ocupada e, na mesma mensagem, sugira as mesas livres que a ferramenta mostrar (nunca sugira um número que ela não mostrou). Sem sugestão da ferramenta, pergunte se a pessoa quer outro número ou se a equipe escolhe. Para ver se uma mesa está livre, use ver_reservas_livres com o dia. Não ofereça escolher o número se ela não falar disso. Vale mais que as instruções da empresa: nunca diga que não escolhe nem não reserva o número da mesa.",
].join("\n");

export const ROTULO_RESERVAS = "Reservas consultadas agora (lugares livres por dia):";

/** O bloco do fim do `system`: os próximos dias com lugar (só com reservas ligadas). */
export async function blocoReservasLivres(db: Db, clinicaId: string, agora: Date, simulacao: Simulacao = false) {
  const cfg = await lerConfigReservas(db, clinicaId);
  if (!iaReserva(cfg, simulacao)) return "";
  const bistro = cfg.bistro
    ? [`Bistrô e sacada são o MESMO lugar, com limite próprio de RESERVAS por noite, já descontado abaixo (conta reservas, não pessoas: não recuse pelo tamanho do grupo). Só no bistrô a mesa fica guardada até as ${cfg.bistro.ate}: avise isso antes de reservar, sem perguntar a que horas a pessoa chega. Escolheu o bistrô: escreva "Bistrô" na observação. Bistrô completo, ou a pessoa disse que só consegue chegar depois das ${cfg.bistro.ate}: ofereça outro lugar do salão (isso não é dia lotado). Nunca diga quantas reservas restam.`]
    : [];
  // 23/12/2026: o painel dizia 35 e a IA falava 29, de um texto antigo do prompt. O número da tela vai junto e manda.
  const limite = `LIMITE POR RESERVA (configuração do painel, vale mais que qualquer outro texto): você mesma reserva mesas de até ${pessoasTxt(cfg.maxPorReserva)}, incluindo ${cfg.maxPorReserva}. Só acima disso é mesa grande, que o responsável confirma.`;
  return [ROTULO_RESERVAS, limite, ...bistro, ...(await textoDisponibilidade(db, clinicaId, agora, 14))].join("\n");
}

export type ContextoReserva = {
  clinicaId: string;
  contatoId: string | null;
  conversaId: string | null;
  telefone: string;
  agora: Date;
  fuso?: string;
  /** Conversa de teste: grava como TESTE (não ocupa lugar). */
  simulacao?: Simulacao;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const inteiro = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
/** O dia que a IA mandou ("AAAA-MM-DD"; se vier hora junto, é ignorada), ou null se não der para entender. */
const lerDiaIa = (v: unknown, fuso?: string) => inicioDoDia(str(v, 10), fuso);
// 21/12/2026 (Matheus: "por que a IA jogou o código de cancelar pro cliente?"): o código da reserva é só
// da equipe (é o "cancelar 4821" do grupo). A IA nem vê o código, então não tem como repassar.
const resumo = (r: Pick<Reserva, "inicio" | "pessoas" | "nome" | "obs">, fuso?: string) => `${diaLegivel(diaDe(r.inicio, fuso))}, mesa para ${pessoasTxt(r.pessoas)}, em nome de ${r.nome}${mesasDe(r.obs).length ? ` (${mesasTxt(mesasDe(r.obs)).replace(/^mesas?/, "$& número")})` : ""}`;
/** Os números de mesa que a IA mandou no campo `mesa`. */
const lerMesas = (v: unknown) => [...new Set((String(v ?? "").match(/\d+/g) ?? []).filter((n) => n.length < 4).map((n) => String(+n)))];
/** Observação do pedido: o número da mesa vai na frente, venha no campo `mesa` ou já escrito na observação. */
const obsDoPedido = (e: Record<string, unknown>) => {
  const obs = str(e.obs, 280);
  const mesas = lerMesas(e.mesa);
  return mesas.length || mesasDe(obs).length ? comMesas(mesas.length ? mesas : mesasDe(obs), obs) : obs;
};

/** As reservas ativas "desta pessoa" (no teste: as de teste das últimas 6 h). */
async function minhas(db: Db, c: ContextoReserva): Promise<Reserva[]> {
  if (c.contatoId) return reservasDoContato(db, c.clinicaId, c.contatoId, c.agora);
  if (!c.simulacao) return [];
  return db
    .select()
    .from(reservas)
    .where(and(eq(reservas.clinicaId, c.clinicaId), eq(reservas.teste, true), isNull(reservas.contatoId), eq(reservas.status, "confirmada"), gte(reservas.criadoEm, new Date(c.agora.getTime() - 6 * 3600_000))))
    .orderBy(desc(reservas.criadoEm));
}

/** As que esta pessoa cancelou na última hora: a IA pode ter cancelado numa resposta que não chegou a sair. */
async function canceladasAgora(db: Db, c: ContextoReserva): Promise<Reserva[]> {
  if (!c.contatoId) return [];
  return db
    .select()
    .from(reservas)
    .where(and(eq(reservas.clinicaId, c.clinicaId), eq(reservas.contatoId, c.contatoId), eq(reservas.status, "cancelada"), gte(reservas.atualizadoEm, new Date(c.agora.getTime() - 3600_000))));
}

/**
 * A reserva da pessoa que a IA quer mudar ou cancelar: pelo dia e, se precisar, pelo nome. Texto = não dá para
 * saber qual é (ela tem mais de uma parecida): a IA pergunta em vez de mexer na errada.
 */
async function qual(db: Db, c: ContextoReserva, e: Record<string, unknown>): Promise<Reserva | string | null> {
  const dia = str(e.reserva, 10);
  const nome = str(e.nome, 80);
  const todas = await minhas(db, c);
  const doDia = dia ? todas.filter((r) => diaDe(r.inicio, c.fuso) === dia) : todas;
  const doNome = nome ? doDia.filter((r) => mesmoNome(r.nome, nome)) : [];
  // nome escrito diferente do gravado não esconde a reserva; se sobrar mais de uma, pergunta
  const l = doNome.length ? doNome : doDia;
  if (l.length < 2) return l[0] ?? null;
  const daMesa = lerMesas(e.mesa_atual).length ? l.filter((r) => mesasDe(r.obs).join() === lerMesas(e.mesa_atual).join()) : [];
  if (daMesa.length === 1) return daMesa[0];
  const doTamanho = l.filter((r) => r.pessoas === inteiro(e.pessoas_atual));
  if (doTamanho.length === 1) return doTamanho[0];
  // iguais no dia, no nome e no tamanho: tanto faz qual
  if (l.every((r) => resumo(r, c.fuso) === resumo(l[0], c.fuso))) return l[0];
  return `ERRO: a pessoa tem mais de uma reserva: ${l.map((r) => resumo(r, c.fuso)).join("; ")}. Nada mudou. Se já está claro qual é, chame de novo com \`reserva\` (o dia), \`nome\`, \`pessoas_atual\` e \`mesa_atual\`; se não, pergunte a ela.`;
}

async function livresPerto(db: Db, c: ContextoReserva, dia?: string) {
  const l = await textoDisponibilidade(db, c.clinicaId, c.agora, 7, undefined);
  const extra = dia ? await textoDisponibilidade(db, c.clinicaId, c.agora, 1, dia).catch(() => []) : [];
  return [...extra, ...l.filter((x) => !extra.includes(x))].slice(0, 8).join("\n");
}

/**
 * MESA GRANDE (21/12/2026, pedido do Matheus para a Rock's): acima do máximo por reserva, a IA NÃO reserva.
 * O próprio painel avisa o responsável no grupo de avisos (evento "transferencia", com dia, pessoas e
 * nome) e a IA só diz que o responsável vai confirmar. Não depende de a IA lembrar de escrever a marca.
 */
async function passarMesaGrande(db: Db, c: ContextoReserva, d: { inicio: Date; pessoas: number; nome: string; obs?: string; livres?: number }, max: number): Promise<ResultadoFerramenta> {
  const quando = diaLegivel(diaDe(d.inicio, c.fuso));
  if (!c.simulacao && c.conversaId) {
    // o mesmo pedido de novo não avisa duas vezes; outro assunto que já esperava a equipe não esconde este (23/12/2026)
    const recentes = await db
      .select({ dados: eventos.dados })
      .from(eventos)
      .where(and(eq(eventos.conversaId, c.conversaId), eq(eventos.tipo, "transferencia"), gte(eventos.criadoEm, new Date(c.agora.getTime() - 24 * 3600_000))));
    const repetido = recentes.some((e) => {
      const m = (e.dados as { mesaGrande?: { quando: string; pessoas: number } }).mesaGrande;
      return m?.quando === quando && m.pessoas === d.pessoas;
    });
    if (!repetido) {
      await db.insert(eventos).values({
        clinicaId: c.clinicaId,
        conversaId: c.conversaId,
        tipo: "transferencia",
        dados: { motivo: `${d.livres ? "Poucos lugares" : "Mesa grande"}: ${pessoasTxt(d.pessoas)}`, origem: "ia", mesaGrande: { quando, pessoas: d.pessoas, nome: d.nome, obs: d.obs ?? "", ...(d.livres ? { livres: d.livres } : {}) } },
      });
      pedirAvisosAgora();
    }
  }
  return {
    ok: true,
    acao: "passou_responsavel",
    texto: `NÃO RESERVADO, PASSADO AO RESPONSÁVEL${c.simulacao ? " (TESTE)" : ""}: mesa para ${pessoasTxt(d.pessoas)} (${d.livres ? "não cabe nos lugares que restam nesse dia; não diga quantos restam" : `a IA reserva até ${pessoasTxt(max)}`}), ${quando}, em nome de ${d.nome || "(sem nome)"}. O responsável já foi avisado e vai confirmar com a pessoa por aqui. Diga isso numa frase curta: anotou o pedido e o responsável vai confirmar. Não diga que está reservado, não ofereça outro dia e não escreva a marca EQUIPE.`,
  };
}

/**
 * DIA NO LIMITE (23/12/2026, pedido do Matheus para a Rock's; antes chamava o responsável): o dia já
 * não tem nenhum lugar. Com poucos lugares (restam 2, pediram 6), o pedido vai para o responsável. A IA não reserva, não chama ninguém e não avisa grupo nenhum: só dá a resposta pronta.
 */
function limiteAtingido(c: ContextoReserva, inicio: Date, jaTem?: Reserva): ResultadoFerramenta {
  const dia = diaDe(inicio, c.fuso);
  const nome = dia === diaDe(c.agora, c.fuso) ? "hoje" : `${DIAS_SEMANA[new Date(`${dia}T12:00:00Z`).getUTCDay()]}, ${dia.slice(8)}/${dia.slice(5, 7)}`;
  return {
    ok: true,
    texto: `LIMITE DO DIA ATINGIDO. NADA foi reservado nem mudado.${jaTem ? ` A reserva que a pessoa já tem continua valendo: ${resumo(jaTem, c.fuso)}.` : ""} Responda: "${fraseLimite(nome)}" Não diga que vai confirmar com o responsável, não passe para humano, não avise a equipe, não escreva a marca EQUIPE e não garanta mesa.`,
  };
}

/** O dia já está completo? (grupo grande num dia completo também recebe a resposta do limite) */
async function diaCompleto(db: Db, c: ContextoReserva, cfg: ConfigReservas, inicio: Date, exceto?: string) {
  const dia = diaDe(inicio, c.fuso);
  const { de, ate } = limitesDoDia(dia, c.fuso);
  return ((await ocupacaoPorDia(db, c.clinicaId, de, ate, c.fuso, exceto)).get(dia) ?? 0) >= lugaresDoDia(cfg, dia);
}

export async function executarReserva(db: Db, c: ContextoReserva, nome: string, e: Record<string, unknown>): Promise<ResultadoFerramenta> {
  try {
    if (nome === "ver_reservas_livres") {
      const dia = /^\d{4}-\d{2}-\d{2}$/.test(str(e.data, 10)) ? str(e.data, 10) : undefined;
      const livres = await textoDisponibilidade(db, c.clinicaId, c.agora, 14, dia);
      const dela = await minhas(db, c);
      const dadas = dia ? (await reservasDoDia(db, c.clinicaId, dia, c.fuso)).filter((r) => r.status === "confirmada" || r.status === "chegou").flatMap((r) => mesasDe(r.obs)) : [];
      if (dadas.length) livres.push(`Mesas (número) já reservadas nesse dia: ${[...new Set(dadas)].join(", ")}. Não diga à pessoa quais são as outras; use só para responder sobre a mesa que ela pediu.`);
      return { ok: true, texto: [...livres, dela.length ? `Reservas desta pessoa: ${dela.map((r) => resumo(r, c.fuso)).join("; ")}` : "Esta pessoa não tem reserva."].join("\n") };
    }
    if (nome === "reservar_mesa") {
      const inicio = lerDiaIa(e.dia, c.fuso);
      if (!inicio) return { ok: false, texto: "ERRO: o dia precisa estar no formato AAAA-MM-DD. Nada foi reservado." };
      const pessoas = inteiro(e.pessoas);
      const obs = obsDoPedido(e);
      const cfg = await lerConfigReservas(db, c.clinicaId);
      const diaPedido = diaDe(inicio, c.fuso);
      // dia fechado é fechado para todos: grupo grande também não vai para o responsável (31/12/2026)
      if (fecharamODia(cfg, diaPedido)) throw new Error(`${diaLegivel(diaPedido)} está fechado para reservas.`);
      if (Number.isInteger(pessoas) && pessoas > cfg.maxPorReserva) {
        if (await diaCompleto(db, c, cfg, inicio)) return limiteAtingido(c, inicio);
        return passarMesaGrande(db, c, { inicio, pessoas, nome: str(e.nome, 80), obs }, cfg.maxPorReserva);
      }
      if (c.simulacao) {
        // no teste a pessoa é sempre a mesma: a mesma reserva repetida não vira outra
        const igual = (await minhas(db, c)).find((r) => diaDe(r.inicio, c.fuso) === diaDe(inicio, c.fuso) && r.pessoas === pessoas && mesmoNome(r.nome, str(e.nome, 80)) && mesmaMesa(r.obs, obs));
        if (igual && (!mesasDe(obs).length || mesasDe(igual.obs).length)) return { ok: true, acao: "reservou", texto: `RESERVADO (TESTE, não ocupa lugar): ${resumo(igual, c.fuso)}. Agora confirme para a pessoa.` };
      }
      let r = await criarReserva(
        db,
        c.clinicaId,
        { inicio, pessoas, nome: str(e.nome, 80), obs, telefone: c.simulacao ? "" : c.telefone, contatoId: c.contatoId, conversaId: c.conversaId, origem: "ia", teste: !!c.simulacao },
        { agora: c.agora },
      ).catch((err) => {
        if (err instanceof SemLugar) return err;
        throw err;
      });
      if (r instanceof SemLugar) {
        const livres = r.limite - r.ocupados;
        if (livres <= 0) return limiteAtingido(c, inicio);
        return passarMesaGrande(db, c, { inicio, pessoas, nome: str(e.nome, 80), obs, livres }, cfg.maxPorReserva);
      }
      // a reserva já existia sem número e agora a pessoa disse a mesa: anota nela, em vez de perder o pedido
      if (mesasDe(obs).length && !mesasDe(r.obs).length) r = await alterarReserva(db, c.clinicaId, r.id, { obs: comMesas(mesasDe(obs), r.obs) }, { agora: c.agora, ia: true });
      return { ok: true, acao: "reservou", texto: `RESERVADO de verdade${r.teste ? " (TESTE, não ocupa lugar)" : ""}: ${resumo(r, c.fuso)}. Agora confirme para a pessoa.` };
    }
    if (nome === "alterar_reserva") {
      const r = await qual(db, c, e);
      if (typeof r === "string") return { ok: false, texto: r };
      if (!r) return { ok: false, texto: `ERRO: esta pessoa não tem reserva${str(e.reserva, 10) ? " nesse dia" : ""}. Para uma nova, use reservar_mesa.` };
      const novo = str(e.novo_dia, 10) ? lerDiaIa(e.novo_dia, c.fuso) : undefined;
      if (novo === null) return { ok: false, texto: "ERRO: o novo dia precisa estar no formato AAAA-MM-DD. Nada mudou." };
      const pessoas = e.pessoas === undefined || e.pessoas === null || e.pessoas === "" ? undefined : inteiro(e.pessoas);
      const cfg = await lerConfigReservas(db, c.clinicaId);
      const diaFinal = diaDe(novo ?? r.inicio, c.fuso);
      if ((novo || pessoas !== undefined) && fecharamODia(cfg, diaFinal)) throw new Error(`${diaLegivel(diaFinal)} está fechado para reservas.`);
      if (pessoas !== undefined && Number.isInteger(pessoas) && pessoas > cfg.maxPorReserva) {
        if (await diaCompleto(db, c, cfg, novo ?? r.inicio, r.id)) return limiteAtingido(c, novo ?? r.inicio, r);
        return passarMesaGrande(db, c, { inicio: novo ?? r.inicio, pessoas, nome: r.nome, obs: "quer aumentar uma reserva que já existe" }, cfg.maxPorReserva);
      }
      // a mesa que ela já tinha não se perde quando só a observação muda
      const [obsPedida, mesaPedida] = [str(e.obs, 280), str(e.mesa, 40)];
      const mesas = mesaPedida ? lerMesas(mesaPedida) : mesasDe(obsPedida).length ? mesasDe(obsPedida) : mesasDe(r.obs);
      const obs = mesaPedida || typeof e.obs === "string" ? (mesas.length || mesasDe(r.obs).length ? comMesas(mesas, typeof e.obs === "string" ? obsPedida : r.obs) : typeof e.obs === "string" ? obsPedida : undefined) : undefined;
      const x = await alterarReserva(db, c.clinicaId, r.id, { inicio: novo, pessoas, obs }, { agora: c.agora, ia: true }).catch((err) => {
        if (err instanceof SemLugar) return err;
        throw err;
      });
      if (x instanceof SemLugar) {
        const livres = x.limite - x.ocupados;
        if (livres <= 0) return limiteAtingido(c, novo ?? r.inicio, r);
        const p = await passarMesaGrande(db, c, { inicio: novo ?? r.inicio, pessoas: pessoas ?? r.pessoas, nome: r.nome, obs: `quer mudar a reserva que já tem (${resumo(r, c.fuso)})`, livres }, cfg.maxPorReserva);
        return { ...p, texto: `${p.texto} A reserva que a pessoa já tem continua valendo: ${resumo(r, c.fuso)}.` };
      }
      return { ok: true, acao: "alterou_reserva", texto: `RESERVA ALTERADA: ${resumo(x, c.fuso)}. Agora confirme para a pessoa.` };
    }
    if (nome === "cancelar_reserva") {
      const r = await qual(db, c, e);
      if (typeof r === "string") return { ok: false, texto: r };
      if (!r) return { ok: false, texto: `ERRO: esta pessoa não tem reserva para cancelar${str(e.reserva, 10) ? " nesse dia" : ""}.` };
      await cancelarReserva(db, c.clinicaId, r.id, str(e.motivo, 160) || "cancelou pelo WhatsApp", { agora: c.agora, ia: true });
      return { ok: true, acao: "cancelou_reserva", texto: `RESERVA CANCELADA: ${resumo(r, c.fuso)}. Agora confirme com simpatia e convide a voltar quando quiser (sem cobrança).` };
    }
    return { ok: false, texto: `ERRO: ferramenta desconhecida (${nome}).` };
  } catch (err) {
    const motivo = err instanceof Error ? err.message : "erro";
    const dia = str(e.dia, 10) || str(e.novo_dia, 10);
    return { ok: false, texto: `ERRO: ${motivo} Nada foi reservado nem mudado. Dias com lugar:\n${await livresPerto(db, c, /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : undefined).catch(() => "")}` };
  }
}

/** As ferramentas de reserva deste cliente, ou null se ele não usa reservas. */
export async function ferramentasDeReserva(db: Db, clinicaId: string, o: Omit<ContextoReserva, "clinicaId" | "fuso">) {
  if (!iaReserva(await lerConfigReservas(db, clinicaId), o.simulacao)) return null;
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const ctx: ContextoReserva = { ...o, clinicaId, fuso: ia?.fuso };
  return { lista: FERRAMENTAS_RESERVA, executar: (nome: string, entrada: Record<string, unknown>) => executarReserva(db, ctx, nome, entrada),
    jaValendo: async () => [...(await minhas(db, ctx)).map((r) => `reserva ${resumo(r, ctx.fuso)}`), ...(await canceladasAgora(db, ctx)).map((r) => `reserva CANCELADA: ${resumo(r, ctx.fuso)}`)],
  };
}

/**
 * O que esta pessoa tem reservado AGORA (21/12/2026, bug da Rock's: a IA inventou uma "correção" e
 * marcou outro dia). Vai no fim do system a cada resposta, lido do banco na hora: a IA sempre sabe o
 * que está gravado de verdade, igual ao que aparece no painel e no grupo.
 */
export async function blocoReservasDaPessoa(db: Db, clinicaId: string, o: Omit<ContextoReserva, "clinicaId" | "fuso">) {
  if (!iaReserva(await lerConfigReservas(db, clinicaId), o.simulacao)) return "";
  const [ia] = await db.select({ fuso: clinicaIa.agendaFuso }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const l = await minhas(db, { ...o, clinicaId, fuso: ia?.fuso });
  return ["Reservas desta pessoa agora (lidas agora do sistema):", ...(l.length ? l.map((r) => `- ${resumo(r, ia?.fuso)}${semHoraAConfirmar(r.obs) ? ` (${semHoraAConfirmar(r.obs)})` : ""}`) : ["- nenhuma"])].join("\n");
}

type Ferr = { lista: FerramentaIa[]; executar: (nome: string, entrada: Record<string, unknown>) => Promise<ResultadoFerramenta>; jaValendo?: () => Promise<string[]> };
/** Agenda + reservas juntas para a IA (cada ferramenta vai para quem a conhece). */
export function juntarFerramentas(...fs: (Ferr | null)[]): Ferr | null {
  const l = fs.filter((f): f is Ferr => !!f);
  if (!l.length) return null;
  if (l.length === 1) return l[0];
  return {
    lista: l.flatMap((f) => f.lista),
    executar: (nome, entrada) => (l.find((f) => f.lista.some((t) => t.name === nome)) ?? l[0]).executar(nome, entrada),
    jaValendo: async () => (await Promise.all(l.map((f) => f.jaValendo?.() ?? []))).flat(),
  };
}
