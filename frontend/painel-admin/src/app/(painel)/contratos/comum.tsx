import { Lock } from "lucide-react";
import type { StatusContrato } from "@/lib/contratos/contratos";
import { NOMES_STATUS } from "@/lib/contratos/contratos";

/** Cor de cada situação: verde = bom (assinado), vermelho = parado/cancelado, amarelo = andando. */
const COR: Record<StatusContrato, string> = {
  rascunho: "border-linha bg-superficie-2",
  aguardando_cliente: "border-atencao bg-atencao/20",
  preenchido: "border-atencao bg-atencao/30",
  assinado: "border-ok bg-ok/20",
  cancelado: "border-falha bg-falha/15",
};

export function SeloStatus({ s }: { s: StatusContrato }) {
  return <span className={`inline-block rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${COR[s]}`}>{NOMES_STATUS[s]}</span>;
}

/** As etapas do contrato, com a atual destacada. */
export function Etapas({ s }: { s: StatusContrato }) {
  const etapas: [StatusContrato, string][] = [
    ["rascunho", "SYN preenche"],
    ["aguardando_cliente", "Cliente preenche"],
    ["preenchido", "Assinar no gov.br"],
    ["assinado", "Assinado"],
  ];
  const i = etapas.findIndex(([e]) => e === s);
  return (
    <ol className="flex flex-wrap gap-2 text-xs font-bold">
      {etapas.map(([e, nome], j) => (
        <li key={e} className={`rounded-full border-2 px-3 py-1 ${s === "cancelado" ? "border-linha opacity-50" : j < i ? "border-ok bg-ok/20" : j === i ? "border-contorno bg-acao/30" : "border-linha"}`}>
          {j + 1}. {nome}
        </li>
      ))}
    </ol>
  );
}

/** O texto do contrato já em HTML seguro (contratoEmHtml escapa tudo). */
export function TextoContrato({ html }: { html: string }) {
  return <div className="texto-contrato" dangerouslySetInnerHTML={{ __html: html }} />;
}

export const tamanho = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const dataHora = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

export function SemAcesso() {
  return (
    <div className="cartao flex items-center gap-3 p-6">
      <Lock aria-hidden className="size-6 shrink-0" />
      <p>
        Os contratos são restritos. Só o dono e quem ele liberar em <b>Configurações → Acessos → Admin</b> veem esta área (quem é só leitura nunca vê).
      </p>
    </div>
  );
}

