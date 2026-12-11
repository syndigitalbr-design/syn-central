import type { Db } from "@/db";
import { contatosDoDono, historicoDoContato, type Dono } from "./conversas";
import { numeroLegivel } from "./formato";

/**
 * EXPORTAR CONVERSAS (10/12/2026, pedido do Matheus): a transcrição dos contatos escolhidos em
 * Conversas, com dia, hora e nome de quem escreveu, para análise e para criar prompts.
 * Segurança: só sai conversa do próprio dono (contatosDoDono + historicoDoContato filtram).
 */
export const MAX_CONTATOS_EXPORTAR = 100;
const MAX_MENSAGENS_POR_CONTATO = 5000;
const FUSO = "America/Sao_Paulo";

export type FormatoExportar = "txt" | "json";

const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
const dataHora = (d: Date) => d.toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });

export async function exportarConversas(db: Db, dono: Dono, nomeDono: string, ids: string[], formato: FormatoExportar, agora = new Date()) {
  const unicos = [...new Set(ids)].slice(0, MAX_CONTATOS_EXPORTAR);
  const achados = await contatosDoDono(db, dono, unicos);
  // mantém a ordem em que foram escolhidos
  const lista = unicos.map((id) => achados.find((c) => c.id === id)).filter((c) => !!c);
  const contatos = await Promise.all(
    lista.map(async (c) => {
      const grupo = !!c.grupoSyn || c.telefone.endsWith("@g.us");
      const nome = c.grupoSyn ?? c.nome ?? numeroLegivel(c.telefone);
      const msgs = (await historicoDoContato(db, dono, c.id, MAX_MENSAGENS_POR_CONTATO)).filter((m) => m.texto?.trim());
      return {
        nome,
        telefone: grupo ? null : numeroLegivel(c.telefone),
        grupo,
        mensagens: msgs.map((m) => {
          const quem =
            m.origem === "ia"
              ? "IA"
              : m.origem === "humano"
                ? c.grupoSyn
                  ? "SYN"
                  : "Atendente (humano)"
                : grupo
                  ? m.autorNome || (m.autorNumero ? numeroLegivel(m.autorNumero) : "Alguém do grupo")
                  : nome;
          return { em: m.criadaEm, quem, papel: m.origem === "ia" ? "ia" : m.origem === "humano" ? "atendente" : "cliente", texto: m.texto!.trim() };
        }),
      };
    }),
  );
  const total = contatos.reduce((s, c) => s + c.mensagens.length, 0);
  const base = `conversas-${nomeDono.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "syn"}-${agora.toISOString().slice(0, 10)}`;

  if (formato === "json") {
    const corpo = {
      cliente: nomeDono,
      exportadoEm: agora.toISOString(),
      fusoHorario: FUSO,
      contatos: contatos.map((c) => ({
        nome: c.nome,
        telefone: c.telefone,
        grupo: c.grupo,
        totalMensagens: c.mensagens.length,
        mensagens: c.mensagens.map((m) => ({ dataHora: m.em.toISOString(), diaLocal: dataHora(m.em), quem: m.quem, papel: m.papel, texto: m.texto })),
      })),
    };
    return { nomeArquivo: `${base}.json`, tipo: "application/json; charset=utf-8", conteudo: JSON.stringify(corpo, null, 2), contatos: contatos.length, mensagens: total };
  }

  const L: string[] = [];
  const linha = "=".repeat(60);
  L.push(`CONVERSAS EXPORTADAS — ${nomeDono}`);
  L.push(`Exportado em ${dataHora(agora)} (horário de Brasília) · ${contatos.length} ${contatos.length === 1 ? "contato" : "contatos"} · ${total} mensagens`);
  L.push(`Legenda: o nome da pessoa = quem escreveu para a empresa · IA = resposta da IA · Atendente (humano) = alguém da empresa respondendo pelo WhatsApp`);
  contatos.forEach((c, i) => {
    L.push("", linha, `${c.grupo ? "GRUPO" : "CONTATO"} ${i + 1} de ${contatos.length}: ${c.nome}${c.telefone ? ` · ${c.telefone}` : ""}`);
    if (c.mensagens.length) L.push(`${c.mensagens.length} mensagens · de ${dataHora(c.mensagens[0].em)} até ${dataHora(c.mensagens[c.mensagens.length - 1].em)}`);
    else L.push("Sem mensagens de texto.");
    L.push(linha);
    let diaAtual = "";
    for (const m of c.mensagens) {
      const d = dia(m.em);
      if (d !== diaAtual) {
        L.push("", `--- ${d} ---`);
        diaAtual = d;
      }
      L.push(`[${hora(m.em)}] ${m.quem}: ${m.texto.replace(/\n/g, "\n        ")}`);
    }
  });
  L.push("");
  return { nomeArquivo: `${base}.txt`, tipo: "text/plain; charset=utf-8", conteudo: L.join("\n"), contatos: contatos.length, mensagens: total };
}
