import { desc, eq, sql } from "drizzle-orm";
import { Cabecalho, Sinal } from "@/components/ui";
import { db } from "@/db";
import { admins, auditoria, clinicas } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { dataHora } from "@/lib/formato";

const ACOES: Record<string, string> = {
  "admin.criar": "Criou acesso ao painel",
  "login.senha": "Digitou a senha",
  "login.2fa": "Digitou o código de 2 etapas",
  "senha.trocar": "Trocou a senha",
  "perfil.atualizar": "Alterou o perfil",
  logout: "Saiu do painel",
  "clinica.criar": "Cadastrou clínica",
  "clinica.atualizar": "Alterou dados da clínica",
  "whatsapp.conectar": "Conectou WhatsApp",
  "whatsapp.vincular": "Vinculou canal de WhatsApp",
  "whatsapp.desconectar": "Desconectou WhatsApp",
  "telegram.salvar": "Alterou Telegram",
  "telegram.teste": "Enviou teste no Telegram",
  "ia.salvar": "Alterou configuração da IA",
  "ia.ligar": "Ligou a IA",
  "ia.desligar": "Desligou a IA",
  "regras.salvar": "Alterou regras",
  "lancamento.criar": "Fez um lançamento",
  "lancamento.apagar": "Apagou um lançamento",
};

export default async function Auditoria() {
  await exigirAdmin();
  const linhas = await (await db())
    .select({
      id: auditoria.id,
      acao: auditoria.acao,
      alvo: auditoria.alvo,
      sucesso: auditoria.sucesso,
      criadoEm: auditoria.criadoEm,
      admin: admins.nome,
      clinica: clinicas.nome,
    })
    .from(auditoria)
    .leftJoin(admins, eq(admins.id, auditoria.adminId))
    .leftJoin(clinicas, sql`${clinicas.id}::text = ${auditoria.alvo}`)
    .orderBy(desc(auditoria.criadoEm))
    .limit(300);

  return (
    <>
      <Cabecalho
        titulo="Auditoria"
        descricao="Tudo o que foi feito no painel, por quem e quando. Tentativas que falharam também aparecem."
      />
      <div className="cartao overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[15px]">
          <thead className="border-b-2 border-contorno text-sm text-tinta-suave">
            <tr>
              <th className="px-4 py-3 font-bold">Quando</th>
              <th className="px-4 py-3 font-bold">Quem</th>
              <th className="px-4 py-3 font-bold">O quê</th>
              <th className="px-4 py-3 font-bold">Onde</th>
              <th className="px-4 py-3 font-bold">Resultado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linha">
            {linhas.map((l) => (
              <tr key={l.id} className="item-lista">
                <td className="whitespace-nowrap px-4 py-2.5 text-tinta-suave">{dataHora(l.criadoEm)}</td>
                <td className="px-4 py-2.5">{l.admin ?? "Desconhecido"}</td>
                <td className="px-4 py-2.5">{ACOES[l.acao] ?? l.acao}</td>
                <td className="px-4 py-2.5 text-tinta-suave">{l.clinica ?? (l.alvo?.includes("@") ? l.alvo : "")}</td>
                <td className="px-4 py-2.5">
                  <Sinal estado={l.sucesso ? "ok" : "falha"} rotulo={l.sucesso ? "Feito" : "Falhou"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
