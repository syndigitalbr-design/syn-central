import { ConversaGrupos } from "@/components/grupos/conversa-grupos";

/** Aba Grupos → passo 4: a conversa dos grupos do cliente (ver components/grupos/conversa-grupos.tsx). */
export function ConversaDosGrupos({ clinicaId, grupoId }: { clinicaId: string; grupoId?: string }) {
  return <ConversaGrupos clinicaId={clinicaId} grupoId={grupoId} base={`/clinicas/${clinicaId}/grupos?ver=mensagens`} ancora="#mensagens" vazio="Crie um grupo no passo 1 e a conversa dele aparece aqui." />;
}
