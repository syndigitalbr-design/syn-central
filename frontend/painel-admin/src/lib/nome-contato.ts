import { telefone } from "./formato";

/** Como um contato aparece nas listas de Conversas (a tela e o Exportar usam o mesmo nome). */
export const ehGrupo = (t: string) => t.endsWith("@g.us");
// "…@lid": o WhatsApp escondeu o número e mandou só um código interno (não é telefone)
export const numeroVisivel = (t: string) => (t.endsWith("@lid") ? "Número escondido pelo WhatsApp" : telefone(t));
export const nomeDoContato = (c: { nome: string | null; telefone: string; grupoSyn?: string | null }) =>
  c.grupoSyn ?? c.nome ?? (ehGrupo(c.telefone) ? "Grupo do WhatsApp" : numeroVisivel(c.telefone));
