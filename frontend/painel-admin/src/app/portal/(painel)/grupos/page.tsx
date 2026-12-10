import { ConversaGrupos } from "@/components/grupos/conversa-grupos";
import { exigirCliente } from "@/lib/cliente/sessao";

/**
 * Painel do cliente → GRUPOS (10/12/2026): ler a conversa dos grupos de WhatsApp que a SYN criou para a
 * empresa (agenda, alertas, Fale com a IA). Só leitura; cada cliente vê só os grupos dele.
 */
export default async function GruposCliente({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const c = await exigirCliente();
  const { g } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-6xl">
      <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">Grupos</h1>
      <p className="mt-1 text-sm text-tinta-suave">O que foi falado nos grupos de WhatsApp da sua empresa com a SYN: mensagens das pessoas, respostas da IA e avisos.</p>
      <div className="mt-4 lg:h-[36rem]">
        <ConversaGrupos clinicaId={c.clinicaId} grupoId={g} base="/grupos" vazio="A SYN ainda não criou os grupos da sua empresa." />
      </div>
    </div>
  );
}
